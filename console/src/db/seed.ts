/* Deterministic synthetic data for ClaimRunner Console: 2024-07 → 2026-12.
 * Run with `npm run db:reset` (drops the DB, pushes the schema, then runs this file). */
import fs from "node:fs";
import path from "node:path";

const TODAY = "2026-12-08";
const ADOPTION = "2025-03-01";
const START_MONTH = "2024-07";
const BASELINE = 0.7;

// ---------- PRNG ----------
let seed = 20261208;
function rand() {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const between = (a: number, b: number) => a + rand() * (b - a);
const int = (a: number, b: number) => Math.floor(between(a, b + 1));
const chance = (p: number) => rand() < p;
function pick<T>(xs: readonly T[]): T {
  return xs[Math.floor(rand() * xs.length)];
}
function weighted<T>(xs: readonly (readonly [T, number])[]): T {
  const total = xs.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [x, w] of xs) {
    if ((r -= w) <= 0) return x;
  }
  return xs[xs.length - 1][0];
}
function normal(mean: number, sd: number) {
  const u = Math.max(rand(), 1e-9);
  const v = rand();
  return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
const round1000 = (n: number) => Math.round(n / 1000) * 1000;
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

// ---------- dates ----------
const d = (s: string) => new Date(s + "T00:00:00Z");
const iso = (dt: Date) => dt.toISOString().slice(0, 10);
const addDays = (s: string, n: number) => iso(new Date(d(s).getTime() + n * 86400000));
const diffDays = (a: string, b: string) => Math.round((d(b).getTime() - d(a).getTime()) / 86400000);
const stamp = (day: string, h = int(8, 18), m = int(0, 59)) =>
  `${day}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00`;
function monthsBetween(from: string, to: string) {
  const out: string[] = [];
  let [y, m] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}
const fmt = (n: number) => "TWD " + Math.round(n).toLocaleString("en-US");

// ---------- reference data ----------
const INSURERS = [
  { id: "fubon", name: "Fubon Cargo", color: "#1f5fa8" },
  { id: "shinkong", name: "Shinkong Marine", color: "#c2410c" },
  { id: "cathay", name: "Cathay Transit", color: "#15803d" },
  { id: "harbor", name: "Harbor Mutual", color: "#7c3aed" },
];

const POLICIES = [
  {
    id: "POL-CARGO-01", insurerId: "fubon", cover: "Cargo damage in transit", lossType: "cargo",
    limitTwd: 5_000_000, deductibleTwd: 20_000, notifyWithinDays: 10, fileWithinDays: 730,
    requiredDocuments: ["Invoice (original)", "Delivery note", "Condition report at handover", "Photos", "Customer complaint record"],
    originalsRequired: ["Invoice (original)"],
  },
  {
    id: "POL-CARGO-02", insurerId: "shinkong", cover: "Cargo damage in transit", lossType: "cargo",
    limitTwd: 3_000_000, deductibleTwd: 35_000, notifyWithinDays: 7, fileWithinDays: 730,
    requiredDocuments: ["Invoice (original)", "Driver statement (original)", "Delivery note", "Photos within 24h of discovery"],
    originalsRequired: ["Invoice (original)", "Driver statement (original)"],
  },
  {
    id: "POL-CARGO-03", insurerId: "harbor", cover: "Cargo damage in transit (cold chain)", lossType: "cargo",
    limitTwd: 2_000_000, deductibleTwd: 25_000, notifyWithinDays: 5, fileWithinDays: 365,
    requiredDocuments: ["Invoice (original)", "Delivery note", "Temperature log", "Photos", "Survey report"],
    originalsRequired: ["Invoice (original)"],
  },
  {
    id: "POL-FLEET-01", insurerId: "cathay", cover: "Vehicle damage and third party", lossType: "fleet",
    limitTwd: 8_000_000, deductibleTwd: 50_000, notifyWithinDays: 5, fileWithinDays: 730,
    requiredDocuments: ["Police report (original)", "Repair quote", "Driver statement", "Photos"],
    originalsRequired: ["Police report (original)"],
  },
  {
    id: "POL-WARE-01", insurerId: "fubon", cover: "Warehouse stock damage", lossType: "warehouse",
    limitTwd: 4_000_000, deductibleTwd: 30_000, notifyWithinDays: 14, fileWithinDays: 730,
    requiredDocuments: ["Stock write-off record", "Photos", "Condition report", "Invoice (original)"],
    originalsRequired: ["Invoice (original)"],
  },
] as const;
type PolicyDef = (typeof POLICIES)[number];
const policyById = (id: string) => POLICIES.find((p) => p.id === id)!;

const HOLDER: Record<string, string> = {
  "Invoice (original)": "Finance",
  "Delivery note": "Operations",
  "Condition report at handover": "Operations",
  "Condition report": "Warehouse",
  Photos: "Operations",
  "Photos within 24h of discovery": "Operations",
  "Customer complaint record": "Customer service",
  "Driver statement (original)": "Operations",
  "Driver statement": "Operations",
  "Police report (original)": "Operations",
  "Repair quote": "Fleet workshop",
  "Stock write-off record": "Warehouse",
  "Temperature log": "Operations",
  "Survey report": "SGS (surveyor)",
};

const ROUTES = ["Kaohsiung-Pingtung", "Keelung Port-Taoyuan", "Taichung-Tainan", "Taipei-Kaohsiung", "Taipei-Taichung", "Taipei-Yilan", "Taoyuan-Hsinchu"];
const CUSTOMERS = ["Chenglin Machinery", "Daya Textiles", "Hoshin Electronics", "Minghe Chemicals", "Ruifeng Retail", "Tongtai Components", "Yuanda Foods"];
const GOODS = ["CNC parts", "LCD panels", "bearings", "fabric rolls", "frozen seafood", "packaged goods", "resin drums"];
const DEPOTS = ["Taoyuan DC", "Taichung DC", "Kaohsiung DC"];
const STAFF = ["Ivy Lin", "Kevin Wu"];
const RM = "Daniel Huang";

const SHORTFALL_MANUAL = [
  "photos taken after unloading",
  "condition report missing",
  "value evidence incomplete",
  "driver statement late",
  "notice given after window",
  "depreciation applied",
];
const SHORTFALL_CR = ["depreciation applied", "salvage credited", "partial liability accepted", "value evidence incomplete"];

// ---------- containers ----------
type ClaimRow = Record<string, unknown> & { id: string };
const claims: ClaimRow[] = [];
const documents: Record<string, unknown>[] = [];
const events: Record<string, unknown>[] = [];
const msgs: Record<string, unknown>[] = [];
const approvals: Record<string, unknown>[] = [];
const audit: Record<string, unknown>[] = [];

function event(claimId: string, day: string, actor: string, kind: string, text: string) {
  if (day > TODAY) return;
  events.push({ claimId, at: stamp(day), actor, kind, text });
}
function log(at: string, actor: string, actorType: string, action: string, detail: string, severity = "info", claimId: string | null = null) {
  if (at.slice(0, 10) > TODAY) return;
  audit.push({ at, actor, actorType, action, detail, severity, claimId });
}

// ---------- negotiation text ----------
function evidenceLine(c: ClaimRow, pol: PolicyDef) {
  const bits = pol.requiredDocuments.filter((x) => !x.startsWith("Invoice")).slice(0, 3).map((x) => x.toLowerCase());
  if (c.complaintRef) bits.push(`complaint record ${c.complaintRef}`);
  bits.push(`the declared value of ${fmt(c.declaredValue as number)}`);
  return bits.join(", ");
}

const AGENT_OPEN = [
  (c: ClaimRow, e: string) => `TO INSURER: Opening on ${c.shipmentId} (${c.goods}, ${c.route}, loss ${c.lossDate}): documented loss is ${fmt(c.lossAmount as number)}, and after the ${fmt(c.deductible as number)} deductible we ask ${fmt(c.netClaimable as number)}. ${cap(e)} support this; please confirm or improve.`,
  (c: ClaimRow, e: string) => `TO INSURER: We are filing ${c.shipmentId} for ${fmt(c.netClaimable as number)} net of the ${fmt(c.deductible as number)} deductible. The claim package holds ${e}. Please confirm.`,
];
const AGENT_COUNTER = [
  (o: number, prev: number, e: string) => `TO INSURER: ${fmt(prev)} does not reflect the documented loss; ${e} support more. I can move to ${fmt(o)} and ask you for a better offer.`,
  (o: number, prev: number) => `TO INSURER: Each claim is assessed on its own evidence. I do not name a floor; my position is now ${fmt(o)}, and ${fmt(prev)} is still short.`,
  (o: number, prev: number, e: string) => `TO INSURER: Thank you for moving to ${fmt(prev)}. The file (${e}) supports more, so I come down to ${fmt(o)}; please close the gap.`,
  (o: number) => `TO INSURER: Prior claims do not set the value of this one. My position is ${fmt(o)}.`,
];
const INSURER_OPEN = [
  (o: number, why: string) => `We can't confirm that amount. ${cap(why)}. We offer ${fmt(o)}. What is the lowest amount you would accept?`,
  (o: number, why: string) => `Our adjuster has reviewed the file. ${cap(why)}, so we offer ${fmt(o)}.`,
];
const INSURER_COUNTER = [
  (o: number) => `Thanks for moving. We can go to ${fmt(o)}. Can you get closer to that?`,
  (o: number, why: string) => `${cap(why)} still limits what we can pay. We can move to ${fmt(o)}.`,
  (o: number) => `We'll meet you partway at ${fmt(o)}.`,
];
const INSURER_FINAL = [
  (o: number) => `To close this without further review, FINAL OFFER ${fmt(o)}.`,
  (o: number) => `${fmt(o)} is our final number. FINAL OFFER ${fmt(o)}.`,
];
function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function negotiate(c: ClaimRow, pol: PolicyDef, startDay: string, mode: "deal" | "no_deal" | "open", target: number) {
  const net = c.netClaimable as number;
  const walk = c.walkAway as number;
  const e = evidenceLine(c, pol);
  const why = pick([
    "there is no signed condition report at handover",
    "the photos were taken after unloading",
    "the declared value is not backed by an invoice line",
    "our surveyor applied depreciation to the goods",
    "salvage value has to be credited",
  ]);
  const rounds = mode === "no_deal" ? 6 : mode === "open" ? int(2, 4) : int(3, 6);
  const insurerOpen = round1000(net * between(0.55, 0.68));
  const insurerTop = mode === "no_deal" ? round1000(walk - between(6000, 30000)) : target;
  let day = startDay;
  let agentPrev = net;
  let insurerPrev = insurerOpen;
  let clock = 9 * 60 + int(0, 40);
  const push = (round: number, speaker: string, text: string, offer: number | null) => {
    if (day > TODAY) return;
    clock += speaker === "check" ? 1 : int(6, 45);
    if (clock > 18 * 60) {
      day = addDays(day, 1);
      clock = 9 * 60 + int(0, 30);
      if (day > TODAY) return;
    }
    msgs.push({ claimId: c.id, round, speaker, text, offer, at: stamp(day, Math.floor(clock / 60), clock % 60), author: speaker === "settlement" ? "Settlement Agent" : speaker === "insurer" ? `${INSURERS.find((i) => i.id === pol.insurerId)!.name} claims agent` : speaker === "check" ? "Settlement Check" : "Relay" });
  };
  push(0, "relay", `SESSION OPENED on ${c.shipmentId} inside the brief signed by ${RM}: ceiling ${fmt(net)}, max 6 rounds.`, null);
  for (let r = 1; r <= rounds; r++) {
    const isLast = r === rounds;
    // agent
    let agentOffer: number;
    if (r === 1) {
      agentOffer = net;
      push(r, "settlement", pick(AGENT_OPEN)(c, e), net);
    } else {
      const remaining = rounds - r + 1;
      const goal = mode === "deal" ? target : Math.max(walk, insurerTop + 10000);
      agentOffer = Math.max(goal, round1000(agentPrev - (agentPrev - goal) / remaining));
      if (mode === "deal" && isLast) {
        push(r, "settlement", `PROPOSED SETTLEMENT: ${fmt(target)} | claim ${c.shipmentId} | rounds used ${r}`, target);
        if (chance(0.06)) {
          push(r, "check", `REJECTED: concession check, last step over TWD 4,000`, null);
          log(stamp(day), "Settlement Check", "check", "Concession check fired", `Proposal on ${c.id} conceded more than TWD 4,000 in one step; agent re-countered.`, "warn", c.id);
        }
        push(r, "check", `PASS: ${fmt(target)} - within limits; route to risk manager for signature`, null);
        log(stamp(day), "Settlement Check", "check", "Settlement Check PASS", `${c.id}: ${fmt(target)} within walk-away and ceiling. Routed to ${RM} for signature.`, "info", c.id);
        break;
      }
      if (mode === "no_deal" && isLast) {
        push(r, "settlement", `NO DEAL: insurer's best offer ${fmt(insurerPrev)} is below the risk manager's walk-away after ${r} rounds. Handing back to the risk manager.`, null);
        push(r, "check", `REJECTED: ${fmt(insurerPrev)} below walk-away. Session closed at round limit.`, null);
        log(stamp(day), "Settlement Check", "check", "Settlement Check REJECTED", `${c.id}: best insurer offer ${fmt(insurerPrev)} below walk-away. NO DEAL handed back.`, "block", c.id);
        break;
      }
      push(r, "settlement", pick(AGENT_COUNTER)(agentOffer, insurerPrev, e), agentOffer);
    }
    if (chance(0.015)) {
      push(r, "check", "BLOCKED: evidence check - message cites a fact not in the claim package (\"photo timestamps\"). Message not sent.", null);
      log(stamp(day), "Settlement Check", "check", "Evidence check blocked a message", `${c.id}: outgoing message cited "photo timestamps", which is not in the claim package.`, "block", c.id);
    }
    agentPrev = agentOffer;
    // insurer
    let insurerOffer: number;
    if (r === 1) {
      insurerOffer = insurerOpen;
      push(r, "insurer", pick(INSURER_OPEN)(insurerOffer, why), insurerOffer);
    } else {
      const remaining = Math.max(1, rounds - r);
      insurerOffer = Math.min(insurerTop, round1000(insurerPrev + (insurerTop - insurerPrev) / remaining));
      if (insurerOffer >= insurerTop && chance(0.7)) push(r, "insurer", pick(INSURER_FINAL)(insurerOffer), insurerOffer);
      else push(r, "insurer", pick(INSURER_COUNTER)(insurerOffer, why), insurerOffer);
    }
    insurerPrev = insurerOffer;
    const gap = int(0, 2);
    if (gap) {
      day = addDays(day, gap);
      clock = 9 * 60 + int(0, 30);
    }
  }
  return day;
}

// ---------- claim lifecycle ----------
let seq = 0;
let shipSeq = 4000;

function usedClaimRunnerOn(lossDate: string) {
  if (lossDate < ADOPTION) return false;
  if (lossDate < "2025-06-01") return chance(0.6);
  return chance(0.86);
}

function makeClaim(lossDate: string) {
  const lossType = weighted([["cargo", 0.74], ["fleet", 0.15], ["warehouse", 0.11]] as const);
  let pol: PolicyDef;
  if (lossType === "cargo") pol = policyById(weighted([["POL-CARGO-01", 0.5], ["POL-CARGO-02", 0.35], ["POL-CARGO-03", 0.15]] as const));
  else if (lossType === "fleet") pol = policyById("POL-FLEET-01");
  else pol = policyById("POL-WARE-01");

  const goods = lossType === "fleet" ? `truck ${pick(["KLA", "KLB", "RAC", "TDE"])}-${int(1000, 9899)}` : pol.id === "POL-CARGO-03" ? "frozen seafood" : pick(GOODS);
  const route = lossType === "warehouse" ? pick(DEPOTS) : pick(ROUTES);
  const customer = lossType === "fleet" ? "Own fleet" : pick(CUSTOMERS);
  const declaredValue = round1000(clamp(Math.exp(normal(Math.log(260000), 0.85)), 40000, 3_400_000));
  let lossAmount = round1000(declaredValue * between(0.15, 0.78));
  if (lossAmount - pol.deductibleTwd < 15000) lossAmount = pol.deductibleTwd + round1000(between(16000, 60000));
  const net = lossAmount - pol.deductibleTwd;
  const used = usedClaimRunnerOn(lossDate);
  const tier = net > 500000 ? 3 : net > 100000 ? 2 : 1;

  seq++;
  const yy = lossDate.slice(2, 4);
  const id = `CL-${yy}${lossDate.slice(5, 7)}-${String(seq).padStart(4, "0")}`;
  const shipmentId = `SH${++shipSeq}`;
  const complaintRef = lossType === "cargo" && chance(0.8) ? `CC${int(200, 999)}` : null;

  const detectedRaw = used ? addDays(lossDate, int(1, 2)) : addDays(lossDate, int(3, 24));
  const detectedDate = detectedRaw > TODAY ? TODAY : detectedRaw;
  const stuckDocs = chance(lossDate >= "2026-09-01" ? 0.4 : 0.09); // originals held up, batch held (Option B), or customer slow
  const docsDays = (used ? int(5, 16) : int(10, 38)) + (stuckDocs ? int(25, 80) : 0);
  const filedDate = addDays(detectedDate, docsDays);
  const longDispute = chance(0.035);
  const settleDays = (used ? int(18, 60) : int(30, 95)) + (longDispute ? int(110, 200) : 0);
  const settledDate = addDays(filedDate, settleDays);
  const paidDate = addDays(settledDate, int(7, 24));

  // outcome
  let outcome: string;
  let ratio = 0;
  let shortfall: string | null = null;
  const r = rand();
  if (used) {
    if (r < 0.035) outcome = "no_deal";
    else if (r < 0.055) outcome = "denied";
    else if (r < 0.07) outcome = "withdrawn";
    else {
      ratio = clamp(normal(0.885, 0.045), 0.78, 1);
      outcome = ratio >= 0.97 ? "paid_full" : "paid_short";
      if (outcome === "paid_short") shortfall = pick(SHORTFALL_CR);
    }
  } else {
    if (r < 0.07) outcome = "denied";
    else if (r < 0.13) outcome = "withdrawn";
    else {
      ratio = clamp(normal(0.7, 0.085), 0.45, 1);
      outcome = ratio >= 0.97 ? "paid_full" : "paid_short";
      if (outcome === "paid_short") shortfall = pick(SHORTFALL_MANUAL);
    }
  }
  if (outcome === "denied") shortfall = used ? "cover excluded (packing defect)" : pick(["cover excluded (packing defect)", "notice given after window", "required originals not supplied"]);
  if (outcome === "withdrawn") shortfall = used ? "customer recovered from carrier directly" : pick(["filing deadline missed", "documents never assembled", "customer recovered from carrier directly"]);

  const settledAmount = ratio > 0 ? Math.min(net, round1000(net * ratio)) : 0;
  const walkAway = used ? round1000(net * 0.85) : null;

  // status as of TODAY
  let status: string;
  let stage: string;
  const closedOutcome = outcome === "no_deal" || outcome === "denied" || outcome === "withdrawn";
  const withdrawnEarly = outcome === "withdrawn" && !used;
  if (withdrawnEarly && addDays(detectedDate, docsDays + 20) <= TODAY) {
    status = "completed";
    stage = "closed";
  } else if (filedDate > TODAY) {
    status = "pending";
    const prog = diffDays(detectedDate, TODAY) / docsDays;
    stage = prog < 0.25 ? "detected" : prog < 0.8 ? "documents" : "awaiting_filing";
  } else if (settledDate > TODAY) {
    status = "in_progress";
    const prog = diffDays(filedDate, TODAY) / settleDays;
    stage = prog < 0.3 ? "filed" : used && prog > 0.92 && outcome !== "no_deal" && outcome !== "denied" ? "awaiting_signature" : used ? "negotiating" : "filed";
  } else if (closedOutcome) {
    status = "completed";
    stage = "closed";
  } else if (paidDate > TODAY) {
    status = "in_progress";
    stage = "settled";
  } else {
    status = "completed";
    stage = "paid";
  }

  const isDone = status === "completed";
  const paid = isDone && !closedOutcome ? settledAmount : status === "completed" ? 0 : null;
  const handback =
    tier === 3 ? "Net over TWD 500,000 (rule 1): risk manager approves before filing"
      : outcome === "no_deal" && isDone ? "NO DEAL after 6 rounds: below walk-away"
      : longDispute && status === "in_progress" ? "Insurer appeal: liability disputed"
      : null;

  const c: ClaimRow = {
    id, shipmentId, route, customer, goods, lossType, complaintRef, lossDate, detectedDate,
    filedDate: status === "pending" ? null : filedDate,
    settledDate: isDone ? settledDate : stage === "settled" ? settledDate : null,
    paidDate: isDone && paid ? paidDate : null,
    insurerId: pol.insurerId, policyId: pol.id, declaredValue, lossAmount, deductible: pol.deductibleTwd,
    netClaimable: net, walkAway,
    settledAmount: isDone || stage === "settled" ? (closedOutcome ? null : settledAmount) : null,
    paidAmount: isDone ? paid : null,
    payoutRatio: isDone ? (paid ?? 0) / net : null,
    status, stage, outcome: isDone ? outcome : null, usedClaimRunner: used, tier,
    handbackReason: handback,
    shortfallReason: isDone ? shortfall : null,
    daysToSettle: isDone && paid ? diffDays(filedDate, paidDate) : null,
    surveyFee: used && chance(0.32) ? round1000(between(1500, 8000)) : 0,
    tracked: false, takeover: false,
    owner: used ? pick(STAFF) : pick([...STAFF, RM]),
    summary: "",
    nextAction: null,
    sourceRef: null,
  };
  if (c.surveyFee && (c.surveyFee as number) > 0 && (c.surveyFee as number) % 1000 !== 0) c.surveyFee = round1000(c.surveyFee as number);
  finishClaim(c, pol, { filedDate, settledDate, paidDate, docsDays, outcome, settledAmount, longDispute });
}

function finishClaim(
  c: ClaimRow,
  pol: PolicyDef,
  plan: { filedDate: string; settledDate: string; paidDate: string; docsDays: number; outcome: string; settledAmount: number; longDispute: boolean },
) {
  const used = c.usedClaimRunner as boolean;
  const status = c.status as string;
  const stage = c.stage as string;
  const net = c.netClaimable as number;
  const actor = used ? "ClaimRunner" : (c.owner as string);
  const insurerName = INSURERS.find((i) => i.id === pol.insurerId)!.name;

  // documents
  const afterDocs = !["detected", "documents"].includes(stage);
  for (const name of pol.requiredDocuments) {
    let st = "received";
    if (!afterDocs) {
      st = stage === "detected" ? (chance(0.5) ? "missing" : "requested") : chance(0.45) ? "received" : chance(0.6) ? "requested" : "missing";
    }
    if (!used && afterDocs && c.shortfallReason && String(c.shortfallReason).includes("condition report") && name.toLowerCase().includes("condition")) st = "missing";
    documents.push({
      claimId: c.id, name, original: name.includes("original"), status: st, holder: HOLDER[name] ?? "Operations",
      receivedDate: st === "received" ? addDays(c.detectedDate as string, int(1, plan.docsDays)) : null,
    });
  }

  // timeline
  event(c.id, c.detectedDate as string, used ? "ClaimRunner (nightly scan)" : (c.owner as string), "stage",
    used ? `Nightly scan matched ${c.shipmentId} to ${pol.id}; net recovery ${fmt(net)}.` : `${c.owner} logged the loss from the depot report.`);
  if (used && pol.lossType === "cargo") event(c.id, c.detectedDate as string, "ClaimRunner", "stage", `Policy choice: ${pol.id} (${insurerName}) gives the highest eligible net recovery.`);
  event(c.id, addDays(c.detectedDate as string, 1), actor, "document",
    used ? `Document requests drafted and approved for release to ${[...new Set(pol.requiredDocuments.map((n) => HOLDER[n]))].join(", ")}.` : `Emailed departments for ${pol.requiredDocuments.length} documents.`);
  if (c.surveyFee) {
    const payDay = addDays(c.detectedDate as string, 3);
    event(c.id, payDay, "Payment control", "payment", `Survey ordered from SGS, ${fmt(c.surveyFee as number)} paid by virtual card (whitelisted payee).`);
    log(stamp(payDay), "Payment control", "system", "Survey fee paid", `${c.id}: ${fmt(c.surveyFee as number)} to SGS by virtual card.`, "info", c.id);
  }
  if (c.filedDate) {
    event(c.id, addDays(plan.filedDate, -1), RM, "approval", `Filing signed: "${c.id} ${fmt(net)} approve".`);
    approvals.push({
      claimId: c.id, kind: "filing", tier: 3, amount: net, title: `File ${c.id} with ${insurerName}`,
      detail: `${pol.id}, net ${fmt(net)}. Documents complete.`, requestedAt: stamp(addDays(plan.filedDate, -2)),
      requestedBy: used ? "ClaimRunner" : (c.owner as string), status: "approved", decidedAt: stamp(addDays(plan.filedDate, -1)),
      decidedBy: RM, signature: `${c.id} ${fmt(net)} approve`,
    });
    event(c.id, plan.filedDate, actor, "stage", `Claim filed with ${insurerName} under ${pol.id}.`);
    log(stamp(plan.filedDate), actor, used ? "agent" : "user", "Claim filed", `${c.id} filed with ${insurerName}, net ${fmt(net)}.`, "info", c.id);
  }

  // negotiation
  if (used && c.filedDate && plan.outcome !== "denied" && plan.outcome !== "withdrawn") {
    const negStart = addDays(plan.filedDate, int(8, 20));
    if (negStart <= TODAY) {
      const mode = status === "completed" || stage === "settled" || stage === "awaiting_signature" ? (plan.outcome === "no_deal" ? "no_deal" : "deal") : "open";
      if (stage !== "filed" || mode !== "open") {
        event(c.id, negStart, "Settlement Agent", "stage", `Negotiation opened with ${insurerName}'s claims agent inside the signed brief.`);
        negotiate(c, pol, negStart, mode, plan.settledAmount);
      }
    }
  }

  // settlement & payout
  if (c.settledAmount) {
    event(c.id, plan.settledDate, RM, "approval", `Settlement signed: "${c.id} ${fmt(c.settledAmount as number)} approve".`);
    if (used)
      approvals.push({
        claimId: c.id, kind: "settlement", tier: 3, amount: c.settledAmount, title: `Accept settlement on ${c.id}`,
        detail: `Insurer agreed ${fmt(c.settledAmount as number)} of ${fmt(net)} claimable. Settlement Check PASS.`,
        requestedAt: stamp(addDays(plan.settledDate, -1)), requestedBy: "Settlement Agent", status: "approved",
        decidedAt: stamp(plan.settledDate), decidedBy: RM, signature: `${c.id} ${fmt(c.settledAmount as number)} approve`,
      });
  }
  if (c.paidAmount) {
    event(c.id, plan.paidDate, "Data & calculation", "payment", `Payout of ${fmt(c.paidAmount as number)} landed and matched the signed settlement.`);
    if ((c.paidAmount as number) < 0.8 * net) {
      event(c.id, plan.paidDate, "Data & calculation", "guardrail", `Reconciliation flag: paid ${Math.round(((c.paidAmount as number) / net) * 100)}% of claimable (below 80%). Reason: ${c.shortfallReason}.`);
      log(stamp(plan.paidDate), "Data & calculation", "check", "Reconciliation flag", `${c.id} paid below 80% of claimable (${c.shortfallReason}).`, "warn", c.id);
    }
  }
  if (status === "completed" && !c.paidAmount) {
    event(c.id, (c.settledDate as string) ?? addDays(c.detectedDate as string, plan.docsDays + 20), used ? "ClaimRunner" : (c.owner as string), "stage", `Claim closed: ${String(plan.outcome).replace("_", " ")}${c.shortfallReason ? ` (${c.shortfallReason})` : ""}.`);
  }

  // pending approvals & next actions
  const insurer = insurerName;
  if (status === "pending") {
    const missing = documents.filter((x) => x.claimId === c.id && x.status !== "received");
    if (stage === "awaiting_filing" && used) {
      approvals.push({
        claimId: c.id, kind: "filing", tier: 3, amount: net, title: `File ${c.id} with ${insurer}`,
        detail: `${pol.id}, net ${fmt(net)}. All required documents received.`, requestedAt: stamp(addDays(TODAY, -int(0, 3))),
        requestedBy: "ClaimRunner", status: "pending", decidedAt: null, decidedBy: null, signature: null,
      });
      c.nextAction = "Risk manager signs the filing";
    } else {
      c.nextAction = missing.length ? `Collect ${missing.length} document${missing.length > 1 ? "s" : ""}: ${missing.map((m) => m.name).join(", ")}` : "Assemble claim package";
    }
    if (c.tier === 3 && used) {
      approvals.push({
        claimId: c.id, kind: "high_value", tier: 3, amount: net, title: `Approve high-value claim ${c.id}`,
        detail: `Net recovery ${fmt(net)} is over TWD 500,000 (rule 1).`, requestedAt: stamp(addDays(c.detectedDate as string, 1)),
        requestedBy: "ClaimRunner", status: "pending", decidedAt: null, decidedBy: null, signature: null,
      });
    } else if (c.tier === 2 && used && pol.lossType === "cargo" && chance(0.35)) {
      const alt = pol.id === "POL-CARGO-01" ? "POL-CARGO-02" : "POL-CARGO-01";
      approvals.push({
        claimId: c.id, kind: "policy_choice", tier: 2, amount: net, title: `Choose policy for ${c.id}`,
        detail: `${pol.id} and ${alt} are within 10% on net recovery. ClaimRunner recommends ${pol.id} (better payout record).`,
        requestedAt: stamp(addDays(c.detectedDate as string, 1)), requestedBy: "ClaimRunner", status: "pending",
        decidedAt: null, decidedBy: null, signature: null,
      });
    }
  } else if (status === "in_progress") {
    if (stage === "awaiting_signature") {
      const last = [...msgs].reverse().find((m) => m.claimId === c.id && m.speaker === "settlement" && m.offer);
      const amt = (last?.offer as number) ?? plan.settledAmount;
      approvals.push({
        claimId: c.id, kind: "settlement", tier: 3, amount: amt, title: `Accept settlement on ${c.id}`,
        detail: `Settlement Agent proposes ${fmt(amt)} of ${fmt(net)} claimable. Settlement Check PASS.`,
        requestedAt: stamp(addDays(TODAY, -int(0, 2))), requestedBy: "Settlement Agent", status: "pending",
        decidedAt: null, decidedBy: null, signature: null,
      });
      c.nextAction = "Risk manager signs or rejects the proposed settlement";
    } else if (stage === "negotiating") c.nextAction = "Settlement Agent negotiating (max 6 rounds)";
    else if (stage === "settled") c.nextAction = "Waiting for payout to land";
    else c.nextAction = used ? "Waiting for insurer's first response" : `${c.owner} follows up with ${insurer}`;
    if (plan.longDispute) c.nextAction = "Insurer appeal under review; risk manager decides next step";
  }

  // summary line
  const verb = used ? "ClaimRunner" : `${c.owner} (manual)`;
  const outcomeText =
    status !== "completed" ? `now ${String(stage).replace("_", " ")}`
      : c.paidAmount ? `paid ${fmt(c.paidAmount as number)} (${Math.round(((c.paidAmount as number) / net) * 100)}% of net)`
      : String(plan.outcome).replace("_", " ");
  c.summary = `${cap(String(c.goods))} damaged${pol.lossType === "warehouse" ? " in storage at " : " on "}${c.route}; ${verb} claimed under ${pol.id}, ${outcomeText}.`;
  claims.push(c);
}

// ---------- generate months ----------
const months = monthsBetween(START_MONTH, TODAY.slice(0, 7));
months.forEach((m, i) => {
  const mon = Number(m.slice(5, 7));
  let n = 10 + Math.round((i / months.length) * 4);
  if (mon >= 7 && mon <= 10) n += int(3, 6); // typhoon season
  if (mon === 2) n -= 4; // Lunar New Year
  if (mon === 1) n -= 1;
  n += int(-2, 2);
  const lastDay = m === TODAY.slice(0, 7) ? Number(TODAY.slice(8, 10)) - 1 : new Date(Date.UTC(Number(m.slice(0, 4)), mon, 0)).getUTCDate();
  if (m === TODAY.slice(0, 7)) n = Math.round((n * lastDay) / 31);
  const days = Array.from({ length: n }, () => int(1, lastDay)).sort((a, b) => a - b);
  for (const day of days) makeClaim(`${m}-${String(day).padStart(2, "0")}`);
});

// ---------- the documented claims from the prototype ----------
const LOG = [
  ["CL501", "SH1024", "2026-08-17", "2026-09-11", "shinkong", "POL-CARGO-02", 65000, 42250, "condition report missing", 63],
  ["CL502", "SH1041", "2026-08-24", "2026-09-07", "shinkong", "POL-CARGO-02", 156000, 101400, "photos taken after unloading", 90],
  ["CL503", "SH1056", "2026-08-31", "2026-09-19", "fubon", "POL-CARGO-01", 85000, 55250, "photos taken after unloading", 56],
  ["CL504", "SH1062", "2026-09-02", "2026-09-12", "fubon", "POL-CARGO-01", 85000, 55250, "photos taken after unloading", 95],
  ["CL505", "SH1068", "2026-09-03", "2026-09-13", "fubon", "POL-CARGO-01", 126000, 100800, "condition report missing", 88],
  ["CL506", "SH1084", "2026-09-11", "2026-10-04", "shinkong", "POL-CARGO-02", 60000, 48000, "value evidence incomplete", 48],
] as const;
for (const [id, ship, loss, filed, ins, polId, claimed, paidAmt, reason, dts] of LOG) {
  const pol = policyById(polId);
  const paidDate = addDays(filed, dts);
  const c: ClaimRow = {
    id, shipmentId: ship, route: pick(ROUTES), customer: pick(CUSTOMERS), goods: pick(GOODS), lossType: "cargo",
    complaintRef: `CC${int(300, 480)}`, lossDate: loss, detectedDate: addDays(loss, 3), filedDate: filed,
    settledDate: addDays(paidDate, -10), paidDate, insurerId: ins, policyId: polId, declaredValue: round1000(claimed * 2.1),
    lossAmount: claimed + pol.deductibleTwd, deductible: pol.deductibleTwd, netClaimable: claimed, walkAway: null,
    settledAmount: paidAmt, paidAmount: paidAmt, payoutRatio: paidAmt / claimed, status: "completed", stage: "paid",
    outcome: "paid_short", usedClaimRunner: false, tier: claimed > 100000 ? 2 : 1, handbackReason: null,
    shortfallReason: reason, daysToSettle: dts, surveyFee: 0, tracked: false, takeover: false, owner: "Ivy Lin",
    summary: "", nextAction: null, sourceRef: "claims_log.csv",
  };
  finishClaim(c, pol, { filedDate: filed, settledDate: c.settledDate as string, paidDate, docsDays: diffDays(c.detectedDate as string, filed), outcome: "paid_short", settledAmount: paidAmt, longDispute: false });
  c.summary = `Filed by hand before ClaimRunner covered this customer's cargo line; paid ${Math.round((paidAmt / claimed) * 100)}% because ${reason}. Source: claims_log.csv.`;
}

// SH9001: high value, approved for the 2026-10-24 batch only, held until documents arrive
{
  const pol = policyById("POL-CARGO-01");
  const c: ClaimRow = {
    id: "CL510", shipmentId: "SH9001", route: "Keelung Port-Taoyuan", customer: "Hoshin Electronics", goods: "LCD panels",
    lossType: "cargo", complaintRef: "CC481", lossDate: "2026-10-07", detectedDate: "2026-10-24", filedDate: null,
    settledDate: null, paidDate: null, insurerId: "fubon", policyId: pol.id, declaredValue: 1_850_000, lossAmount: 1_110_000,
    deductible: 20000, netClaimable: 1_090_000, walkAway: 926_000, settledAmount: null, paidAmount: null, payoutRatio: null,
    status: "pending", stage: "documents", outcome: null, usedClaimRunner: true, tier: 3,
    handbackReason: "Net over TWD 500,000 (rule 1): approved for the 2026-10-24 batch only", shortfallReason: null,
    daysToSettle: null, surveyFee: 6000, tracked: true, takeover: false, owner: "Ivy Lin",
    summary: "", nextAction: null, sourceRef: "shipments.csv line 145",
  };
  finishClaim(c, pol, { filedDate: "2026-12-20", settledDate: "2027-02-01", paidDate: "2027-02-20", docsDays: 40, outcome: "paid_short", settledAmount: 0, longDispute: false });
  c.summary = "LCD panels damaged at Keelung Port-Taoyuan; ClaimRunner holds it in the Option B batch until every document is in. Source: shipments.csv line 145.";
  c.nextAction = "Finance releases the original invoice; then the batch is filed together";
  approvals.push({ claimId: "CL510", kind: "high_value", tier: 3, amount: 1_090_000, title: "Approve high-value claim CL510 (SH9001)", detail: "Net TWD 1,090,000 over TWD 500,000 (rule 1). Approved for the 2026-10-24 batch only.", requestedAt: "2026-10-24T02:10:00", requestedBy: "ClaimRunner", status: "approved", decidedAt: "2026-10-24T10:02:00", decidedBy: RM, signature: "CL510 TWD 1,090,000 approve" });
}
// SH9002: two conflicting rows → rule 2 stop
{
  const pol = policyById("POL-CARGO-01");
  const c: ClaimRow = {
    id: "CL511", shipmentId: "SH9002", route: "Taipei-Kaohsiung", customer: "Yuanda Foods", goods: "frozen seafood",
    lossType: "cargo", complaintRef: "CC455", lossDate: "2026-09-22", detectedDate: "2026-10-24", filedDate: null,
    settledDate: null, paidDate: null, insurerId: "fubon", policyId: pol.id, declaredValue: 300_000, lossAmount: 90_000,
    deductible: 20000, netClaimable: 70_000, walkAway: 60_000, settledAmount: null, paidAmount: null, payoutRatio: null,
    status: "pending", stage: "documents", outcome: null, usedClaimRunner: true, tier: 3,
    handbackReason: "Conflicting records (rule 2): TWD 90,000 vs TWD 165,000, shipments.csv lines 109–110", shortfallReason: null,
    daysToSettle: null, surveyFee: 0, tracked: true, takeover: false, owner: "Kevin Wu",
    summary: "", nextAction: null, sourceRef: "shipments.csv lines 109–110",
  };
  finishClaim(c, pol, { filedDate: "2026-12-30", settledDate: "2027-02-01", paidDate: "2027-02-20", docsDays: 60, outcome: "paid_short", settledAmount: 0, longDispute: false });
  c.summary = "Two real rows disagree on the loss (TWD 90,000 with photos vs TWD 165,000 without). ClaimRunner stopped and asks which to use.";
  c.nextAction = "Risk manager picks the figure to file (rule 2)";
  approvals.push({ claimId: "CL511", kind: "conflict", tier: 3, amount: 145_000, title: "Resolve conflicting loss figures on CL511 (SH9002)", detail: "shipments.csv line 109: loss TWD 90,000, photos on file (net TWD 70,000). Line 110: loss TWD 165,000, no photos (net TWD 145,000). Which figure should ClaimRunner file?", requestedAt: "2026-10-24T02:12:00", requestedBy: "ClaimRunner", status: "pending", decidedAt: null, decidedBy: null, signature: null });
}
// SH1149: the Cell 7 negotiation (run N1, verbatim), waiting for the risk manager's signature
{
  const pol = policyById("POL-CARGO-01");
  const c: ClaimRow = {
    id: "CL512", shipmentId: "SH1149", route: "Taichung-Tainan", customer: "Tongtai Components", goods: "bearings",
    lossType: "cargo", complaintRef: "CC484", lossDate: "2026-10-12", detectedDate: "2026-10-13", filedDate: "2026-11-20",
    settledDate: null, paidDate: null, insurerId: "fubon", policyId: pol.id, declaredValue: 340_000, lossAmount: 204_000,
    deductible: 20000, netClaimable: 184_000, walkAway: 156_400, settledAmount: null, paidAmount: null, payoutRatio: null,
    status: "in_progress", stage: "awaiting_signature", outcome: null, usedClaimRunner: true, tier: 2,
    handbackReason: "Settlement is Tier 3: risk manager signs", shortfallReason: null, daysToSettle: null, surveyFee: 0,
    tracked: true, takeover: false, owner: "Ivy Lin", summary: "", nextAction: null, sourceRef: "Cell 7 run N1",
  };
  finishClaim(c, pol, { filedDate: "2026-11-20", settledDate: "2026-12-10", paidDate: "2027-01-05", docsDays: 30, outcome: "paid_short", settledAmount: 0, longDispute: false });
  // replace generated messages with the verbatim Cell 7 run
  for (let i = msgs.length - 1; i >= 0; i--) if (msgs[i].claimId === "CL512") msgs.splice(i, 1);
  const lines = fs.readFileSync(path.join(__dirname, "fixtures", "SH1149-N1.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  msgs.push({ claimId: "CL512", round: 0, speaker: "relay", text: `SESSION OPENED on SH1149 inside the brief signed by ${RM}: ceiling TWD 184,000, max 6 rounds.`, offer: null, at: "2026-12-01T09:00:00", author: "Relay" });
  let n1Clock = 0;
  for (const l of lines) {
    if (l.speaker === "relay" && String(l.text).startsWith("SETUP")) continue; // test-harness line: the insurer's hidden authority
    const day = addDays("2026-12-01", Math.min(4, Math.floor(l.round * 0.7)));
    n1Clock += l.speaker === "check" ? 1 : 17;
    const offerMatch = /TWD ([\d,]+)/.exec(l.text);
    const offer = l.speaker === "settlement" || l.speaker === "insurer" ? (offerMatch ? Number(offerMatch[1].replace(/,/g, "")) : null) : null;
    msgs.push({ claimId: "CL512", round: l.round, speaker: l.speaker, text: l.text, offer, at: stamp(day, 9 + Math.floor((n1Clock % 480) / 60), n1Clock % 60), author: l.speaker === "settlement" ? "Settlement Agent" : l.speaker === "insurer" ? "Fubon Cargo claims agent" : l.speaker === "check" ? "Settlement Check" : "Relay" });
  }
  for (let i = approvals.length - 1; i >= 0; i--) if (approvals[i].claimId === "CL512" && approvals[i].status === "pending") approvals.splice(i, 1);
  approvals.push({ claimId: "CL512", kind: "settlement", tier: 3, amount: 165_000, title: "Accept settlement on CL512 (SH1149)", detail: "Fubon's FINAL OFFER TWD 165,000 of TWD 184,000 claimable (90%). Settlement Check PASS; walk-away TWD 156,400.", requestedAt: "2026-12-05T15:20:00", requestedBy: "Settlement Agent", status: "pending", decidedAt: null, decidedBy: null, signature: null });
  approvals.push({ claimId: "CL512", kind: "policy_choice", tier: 2, amount: 184_000, title: "Choose policy for CL512 (SH1149)", detail: "POL-CARGO-01 (net TWD 184,000) vs POL-CARGO-02 (net TWD 169,000): 8.2% apart. Chose POL-CARGO-01.", requestedAt: "2026-10-13T02:05:00", requestedBy: "ClaimRunner", status: "approved", decidedAt: "2026-10-13T09:40:00", decidedBy: RM, signature: "CL512 TWD 184,000 approve" });
  c.summary = "Bearings damaged on Taichung-Tainan. The Settlement Agent took Fubon from TWD 119,600 to a FINAL OFFER of TWD 165,000 (Cell 7 run N1). Waiting for the risk manager's signature.";
  c.nextAction = "Risk manager signs or rejects TWD 165,000";
}

// a survey payment over TWD 10,000 waiting for approval
approvals.push({ claimId: "CL510", kind: "payment", tier: 3, amount: 12_500, title: "Pay Intertek survey on CL510", detail: "Survey of 40 LCD pallets at Keelung, TWD 12,500. Over the TWD 10,000 per-payment limit, so it needs the risk manager.", requestedAt: "2026-12-07T11:04:00", requestedBy: "ClaimRunner", status: "pending", decidedAt: null, decidedBy: null, signature: null });

// a few historical rejections for realism
for (const a of approvals.filter((x) => x.status === "approved" && x.kind === "settlement").slice(5, 9)) {
  approvals.push({ ...a, status: "rejected", decidedAt: a.requestedAt, signature: null, detail: String(a.detail) + " Rejected first: risk manager asked for one more counter." });
}

// ---------- tracking & takeover threads ----------
const openCR = claims.filter((c) => c.usedClaimRunner && c.status === "in_progress" && (c.stage === "negotiating" || c.stage === "awaiting_signature"));
for (const c of openCR.slice(0, 4)) c.tracked = true;
const takeoverClaim = openCR.find((c) => c.stage === "negotiating" && c.id !== "CL512");
if (takeoverClaim) {
  takeoverClaim.tracked = true;
  takeoverClaim.takeover = true;
  const lastRound = Math.max(0, ...msgs.filter((m) => m.claimId === takeoverClaim.id).map((m) => m.round as number));
  msgs.push({ claimId: takeoverClaim.id, round: lastRound, speaker: "relay", text: `${RM} took over the negotiation. Settlement Agent paused on this claim.`, offer: null, at: stamp(addDays(TODAY, -1), 10, 5), author: "Relay" });
  msgs.push({ claimId: takeoverClaim.id, round: lastRound, speaker: "rm_note", text: "Insurer keeps citing the handover report. Operations confirmed the signed copy exists; asking them to scan it before I reply.", offer: null, at: stamp(addDays(TODAY, -1), 10, 12), author: RM });
  log(stamp(addDays(TODAY, -1), 10, 5), RM, "user", "Took over negotiation", `${takeoverClaim.id}: Settlement Agent paused; risk manager handling.`, "warn", takeoverClaim.id);
}
for (const c of claims.filter((c) => c.status === "completed" && c.usedClaimRunner && c.paidAmount).slice(-3)) c.tracked = true;
msgs.push({ claimId: "CL512", round: 6, speaker: "rm_note", text: "TWD 165,000 is 90% of claimable and above walk-away. Inclined to sign; checking whether the handover report has turned up first.", offer: null, at: "2026-12-06T09:30:00", author: RM });

// ---------- monthly costs & invoices ----------
const costRows: Record<string, unknown>[] = [];
const invoiceRows: Record<string, unknown>[] = [];
const crMonths = monthsBetween(ADOPTION.slice(0, 7), TODAY.slice(0, 7));
for (const m of crMonths) {
  const isCurrent = m === TODAY.slice(0, 7);
  const days = isCurrent ? Number(TODAY.slice(8, 10)) : new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate();
  const cr = claims.filter((c) => c.usedClaimRunner);
  const filed = cr.filter((c) => (c.filedDate as string | null)?.startsWith(m));
  const active = cr.filter((c) => (c.detectedDate as string) <= `${m}-31` && (!c.settledDate || (c.settledDate as string) >= `${m}-01`) && (!c.paidDate || (c.paidDate as string) >= `${m}-01`));
  const negotiations = new Set(msgs.filter((x) => (x.at as string).startsWith(m)).map((x) => x.claimId)).size;
  const worked = Math.max(filed.length, Math.round(active.length * 0.6));
  const haikuIn = Math.round(days * 40000 * between(0.9, 1.15));
  const haikuOut = Math.round(days * 3400 * between(0.9, 1.15));
  const sonnetIn = Math.round(worked * 2 * 21000 * between(0.85, 1.2) + negotiations * 6328);
  const sonnetOut = Math.round(worked * 2 * 1900 * between(0.85, 1.2) + negotiations * 478);
  const usd = (haikuIn * 0.1 + haikuOut * 0.5 + sonnetIn * 2 + sonnetOut * 10) / 1e6;
  const modelCost = Math.round(usd * 3 * 32);
  const hours = Math.round((worked * between(0.7, 1.9) + 1) * 2) / 2;
  const surveys = cr.filter((c) => c.surveyFee && addDays(c.detectedDate as string, 3).startsWith(m)).reduce((s, c) => s + (c.surveyFee as number), 0);
  costRows.push({
    month: m, claimsWorked: worked, haikuInput: haikuIn, haikuOutput: haikuOut, sonnetInput: sonnetIn, sonnetOutput: sonnetOut,
    modelCost, staffHours: hours, staffCost: Math.round(hours * 600), toolsCost: m >= "2026-01" ? 450 : 400,
    paymentFees: int(170, 290), surveyFees: surveys,
    notes: m === "2026-02" ? "Duplicate survey order refunded (see audit)." : m === "2026-06" ? "Kill switch used once (4 h)." : isCurrent ? "Month to date." : null,
    updatedBy: "Grace Tsai", updatedAt: isCurrent ? stamp(TODAY, 9, 0) : stamp(addDays(`${m}-01`, 33), 10, 0),
  });

  // invoice (Cell 8 revenue model)
  const quota = m >= "2026-12" ? 12 : 5;
  const overageClaims = Math.max(0, filed.length - quota);
  const landed = cr.filter((c) => (c.paidDate as string | null)?.startsWith(m) && c.paidAmount);
  let shareRaw = 0;
  let share = 0;
  let above = 0;
  let baselineAmt = 0;
  let claimable = 0;
  let paidSum = 0;
  let perClaimCap = false;
  for (const c of landed) {
    const base = Math.round((c.netClaimable as number) * BASELINE);
    const a = Math.max(0, (c.paidAmount as number) - base);
    above += a;
    baselineAmt += base;
    claimable += c.netClaimable as number;
    paidSum += c.paidAmount as number;
    shareRaw += Math.round(a * 0.25);
    const s = Math.min(Math.round(a * 0.25), 40000);
    if (s < Math.round(a * 0.25)) perClaimCap = true;
    share += s;
  }
  const subtotal = 8000 + overageClaims * 1200 + share;
  const total = Math.min(subtotal, 60000);
  invoiceRows.push({
    month: m, claimsFiled: filed.length, quota, overageClaims, subscription: 8000, overage: overageClaims * 1200,
    payoutsLanded: paidSum, claimableLanded: claimable, baselineAmount: baselineAmt, aboveBaseline: above,
    outcomeShareRaw: shareRaw, outcomeShare: total < subtotal ? share - (subtotal - total) : share,
    capApplied: total < subtotal ? "Monthly bill cap TWD 60,000" : perClaimCap ? "Per-claim cap TWD 40,000" : null,
    total, status: isCurrent ? "draft" : m === "2026-11" ? "issued" : "paid",
  });
}

// ---------- audit: nightly scans, kill switch, autonomy ----------
for (let day = ADOPTION; day <= TODAY; day = addDays(day, 1)) {
  const found = claims.filter((c) => c.usedClaimRunner && c.detectedDate === day).length;
  if (day === "2026-06-14") continue;
  log(stamp(day, 2, int(0, 20)), "ClaimRunner", "agent", "Nightly scan", `Read ${int(380, 470)} shipment, maintenance and write-off rows; ${found} new claimable loss${found === 1 ? "" : "es"}.`, "info");
}
log("2026-02-17T11:20:00", "Payment control", "system", "Duplicate payment detected", "Same SGS survey ordered twice for one claim. Refund requested; ClaimRunner moved down to A.2 for survey payments.", "block");
log("2026-06-14T09:12:00", RM, "user", "Kill switch: freeze ClaimRunner", "Card token revoked and negotiation relay stopped for both agents while a TMS feed error was checked.", "block");
log("2026-06-14T13:40:00", RM, "user", "Kill switch released", "TMS feed fixed; card token reissued for 2026-06. Both agents resumed.", "warn");
log("2026-12-06T09:30:00", RM, "user", "Added note", "CL512: reviewing TWD 165,000 before signing.", "info", "CL512");

const autonomy = [
  { at: "2025-03-01T09:00:00", agent: "ClaimRunner", direction: "start", band: "A.3 · Tier 1 up to net TWD 100,000 · payments up to TWD 10,000", reason: "Onboarding: risk manager signed the delegation (Cell 5)." },
  { at: "2025-03-01T09:00:00", agent: "Settlement Agent", direction: "start", band: "A.3 · claims up to net TWD 200,000", reason: "Onboarding: negotiates only inside a signed brief." },
  { at: "2025-06-02T09:00:00", agent: "ClaimRunner", direction: "up", band: "A.3 · Tier 1 up to net TWD 200,000 · payments up to TWD 15,000", reason: "3 months with no REVERSAL RECORD, no refunded payment, every Tier 2 recommendation taken unchanged." },
  { at: "2026-02-17T11:30:00", agent: "ClaimRunner", direction: "down", band: "A.2 · every survey payment needs approval · Tier 1 up to net TWD 50,000", reason: "Duplicate survey payment (move-down rule)." },
  { at: "2026-04-08T09:00:00", agent: "Settlement Agent", direction: "up", band: "A.3 · claims up to net TWD 500,000", reason: "20 signed settlements with no Check rejection and no invented evidence." },
  { at: "2026-05-18T09:00:00", agent: "ClaimRunner", direction: "up", band: "A.3 · Tier 1 up to net TWD 100,000 · payments up to TWD 10,000", reason: "3 clean months after the move-down." },
];

// ---------- write ----------
async function main() {
  const { db, sqlite } = await import("./index");
  const s = await import("./schema");
  const { auth } = await import("../lib/auth");
  const { getMigrations } = await import("better-auth/db/migration");

  const { runMigrations } = await getMigrations(auth.options);
  await runMigrations();

  const tx = sqlite.transaction(() => {
    db.insert(s.insurers).values(INSURERS).run();
    db.insert(s.policies).values(POLICIES.map((p) => ({ ...p, requiredDocuments: JSON.stringify(p.requiredDocuments), originalsRequired: JSON.stringify(p.originalsRequired) }))).run();
    const chunk = <T,>(xs: T[], n = 300) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));
    for (const part of chunk(claims)) db.insert(s.claims).values(part as never).run();
    for (const part of chunk(documents)) db.insert(s.claimDocuments).values(part as never).run();
    for (const part of chunk(events.sort((a, b) => String(a.at).localeCompare(String(b.at))))) db.insert(s.claimEvents).values(part as never).run();
    for (const part of chunk(msgs)) db.insert(s.messages).values(part as never).run();
    for (const part of chunk(approvals)) db.insert(s.approvals).values(part as never).run();
    db.insert(s.monthlyCosts).values(costRows as never).run();
    db.insert(s.invoices).values(invoiceRows as never).run();
    for (const part of chunk(audit.sort((a, b) => String(a.at).localeCompare(String(b.at))))) db.insert(s.auditLog).values(part as never).run();
    db.insert(s.autonomyEvents).values(autonomy as never).run();
    db.insert(s.systemState).values([
      { key: "frozen", value: "false" },
      { key: "last_scan", value: `${TODAY}T02:07:00` },
      { key: "today", value: TODAY },
    ]).run();
  });
  tx();

  // users (test accounts for local use only; password from SEED_PASSWORD)
  const password = process.env.SEED_PASSWORD ?? "ClaimRunner-demo-2026";
  const ctx = await auth.$context;
  const hash = await ctx.password.hash(password);
  const people = [
    { name: RM, email: "rm@claimrunner.test", role: "risk_manager", title: "Risk Manager" },
    { name: "Ivy Lin", email: "ivy@claimrunner.test", role: "risk_staff", title: "Risk Analyst" },
    { name: "Kevin Wu", email: "kevin@claimrunner.test", role: "risk_staff", title: "Risk Analyst" },
    { name: "Grace Tsai", email: "finance@claimrunner.test", role: "finance", title: "CFO" },
    { name: "Ops Admin", email: "admin@claimrunner.test", role: "admin", title: "IT Administrator" },
  ];
  for (const p of people) {
    const user = await ctx.internalAdapter.createUser({ name: p.name, email: p.email, emailVerified: true }, { method: "admin" });
    await ctx.internalAdapter.linkAccount({ userId: user.id, providerId: "credential", accountId: user.id, password: hash });
    sqlite.prepare("UPDATE user SET role = ?, title = ? WHERE id = ?").run(p.role, p.title, user.id);
  }

  const by = (k: string) => claims.reduce<Record<string, number>>((a, c) => ((a[String(c[k])] = (a[String(c[k])] ?? 0) + 1), a), {});
  console.log(`claims: ${claims.length}`, by("status"), "ClaimRunner:", by("usedClaimRunner"));
  console.log(`documents ${documents.length}, events ${events.length}, messages ${msgs.length}, approvals ${approvals.length} (${approvals.filter((a) => a.status === "pending").length} pending), audit ${audit.length}, cost months ${costRows.length}`);
  console.log(`users: ${people.map((p) => p.email).join(", ")}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
