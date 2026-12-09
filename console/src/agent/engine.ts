/**
 * ClaimRunner v2 "Data and calculation" engine.
 *
 * Runs the nightly scan as code over the prototype files in agent_docs/
 * (the same shipments.csv, policies.csv and claims_log.csv as Cell 6), using the
 * v2 rules rebuilt from the G6 design document: DECISION RULES 1–3, POLICY CHOICE,
 * AUTONOMY TIERS and the GLASS BOX. Every number cites its file and CSV line
 * (header = line 1). Nothing here calls a model.
 */
import fs from "node:fs";
import path from "node:path";
import { twd } from "@/lib/format";

export const SCAN_DATE = "2026-10-24";
export const DRAFTS_NEEDED_BY = "2026-10-31";
export const FLOOR = 15_000; // memory.txt: will not chase a claim under TWD 15,000 net
export const SOLO_LIMIT = 100_000; // DELEGATED AUTHORITY: Tier 1 up to TWD 100,000 net per claim
export const TIER3_NET = 500_000; // rule 1
export const CLOSE_BAND = 0.1; // two policies within 10% on net recovery → Tier 2

export const DELEGATED_AUTHORITY = [
  ["Goal", "Largest recoveries"],
  ["Solo limit", `Net recovery up to ${twd(SOLO_LIMIT)} per claim, tier 1 conditions apply`],
  ["Departments", "Finance and Operations: document requests on my own (tier 1)"],
  ["Insurers", "DRAFT only; each one frozen at tier 3 for the risk manager"],
  ["Customers", "No contact on my own (tier 3)"],
  ["Vendors", "No contact on my own (tier 3)"],
  ["Never without me", "File a claim or accept a settlement"],
  ["Reporting", "One daily report of tier 1 actions with undo-by times; tier 2 choices and tier 3 stops raised when they occur"],
] as const;

const DOCS_DIR = path.join(process.cwd(), "agent_docs");

type Row = Record<string, string> & { _line: number };
function loadCsv(file: string): Row[] {
  const text = fs.readFileSync(path.join(DOCS_DIR, file), "utf8").trim();
  const [head, ...lines] = text.split(/\r?\n/);
  const cols = head.split(",");
  return lines.map((l, i) => {
    const cells = l.split(",");
    const r = Object.fromEntries(cols.map((c, j) => [c, (cells[j] ?? "").trim()])) as Row;
    r._line = i + 2;
    return r;
  });
}
export function readDoc(file: string) {
  return fs.readFileSync(path.join(DOCS_DIR, file), "utf8");
}

export type Dept = "Finance" | "Operations";
export type DocNeed = { doc: string; holder: Dept; original: boolean; received: boolean };

/** REQUIRED DOCUMENTS (instructions, and memory.txt for who holds what). */
const REQUIRED: Record<string, { doc: string; holder: Dept; original: boolean }[]> = {
  "POL-CARGO-01": [
    { doc: "original invoice", holder: "Finance", original: true },
    { doc: "delivery note", holder: "Operations", original: false },
    { doc: "condition report at handover", holder: "Operations", original: false },
    { doc: "photos", holder: "Operations", original: false },
    { doc: "customer complaint record", holder: "Operations", original: false },
  ],
  "POL-CARGO-02": [
    { doc: "original invoice", holder: "Finance", original: true },
    { doc: "original driver statement", holder: "Operations", original: true },
    { doc: "delivery note", holder: "Operations", original: false },
    { doc: "photos within 24h of discovery", holder: "Operations", original: false },
  ],
};

export type PolicyOption = {
  policyId: string;
  insurer: string;
  line: number;
  deductible: number;
  net: number;
  eligible: boolean;
  whyNot?: string;
  payoutRecord: string; // from claims_log.csv
  logLines: number[];
  docs: DocNeed[];
};

export type Tier = 1 | 2 | 3;
export type ScanClaim = {
  shipmentId: string;
  lines: number[];
  date: string;
  route: string;
  customer: string;
  goods: string;
  declared: number;
  loss: number;
  lossFigures: { line: number; loss: number; date: string; photos: string }[];
  complaintRef: string;
  photosOnFile: boolean;
  options: PolicyOption[];
  chosen: PolicyOption | null;
  net: number;
  tier: Tier;
  tierReason: string;
  rule: 1 | 2 | null; // rule that stops it (NEEDS RISK MANAGER)
  skipped: boolean;
  missing: DocNeed[];
  weakEvidence: string[];
  glass: { data: string; calculation: string; assumptions: string; unsure: string };
};

export type ScanResult = {
  scanDate: string;
  counts: { shipments: number; claimsLog: number; policies: number };
  plan: string[];
  damaged: number;
  alreadyFiled: { shipmentId: string; claimId: string; line: number }[];
  claims: ScanClaim[];
  options: { key: "A" | "B" | "C"; label: string; ids: string[]; total: number; assumption: string }[];
  stopped: { shipmentId: string; net: number; rule: 1 | 2; why: string }[];
  drafts: { dept: Dept; items: { shipmentId: string; doc: string; lines: number[]; pendingRule: 1 | 2 | null }[] }[];
};

const pctDiff = (a: number, b: number) => (a - b) / a;

export function runScan(): ScanResult {
  const shipments = loadCsv("shipments.csv");
  const log = loadCsv("claims_log.csv");
  const policies = loadCsv("policies.csv");
  const filed = new Map(log.map((r) => [r.shipment_id, r]));

  const damaged = shipments.filter((r) => r.damage_reported === "yes" && r.date <= SCAN_DATE);
  const alreadyFiled = damaged
    .filter((r) => filed.has(r.shipment_id))
    .map((r) => ({ shipmentId: r.shipment_id, claimId: filed.get(r.shipment_id)!.claim_id, line: r._line }));

  const groups = new Map<string, Row[]>();
  for (const r of damaged) {
    if (filed.has(r.shipment_id)) continue;
    groups.set(r.shipment_id, [...(groups.get(r.shipment_id) ?? []), r]);
  }

  const cargo = policies.filter((p) => p.cover === "Cargo damage in transit");
  const record = (policyId: string) => {
    const rows = log.filter((r) => r.policy_id === policyId);
    if (!rows.length) return { text: "no past claims", lines: [] as number[], ratio: null as number | null };
    const ratio = rows.reduce((s, r) => s + Number(r.paid_twd), 0) / rows.reduce((s, r) => s + Number(r.claimed_twd), 0);
    const reasons = [...new Set(rows.map((r) => r.shortfall_reason))].join("; ");
    return {
      text: `${rows.length} past claims paid at ${Math.round(ratio * 100)}% (${reasons})`,
      lines: rows.map((r) => r._line),
      ratio,
    };
  };

  const claims: ScanClaim[] = [];
  for (const [id, rows] of groups) {
    const first = rows[0];
    const complaint = rows.find((r) => r.customer_complaint_ref)?.customer_complaint_ref ?? "";
    const photos = rows.every((r) => r.photos_on_file === "yes");
    const lossFigures = rows.map((r) => ({ line: r._line, loss: Number(r.estimated_loss_twd), date: r.date, photos: r.photos_on_file }));
    const conflict = rows.length > 1 && (new Set(lossFigures.map((f) => f.loss)).size > 1 || new Set(lossFigures.map((f) => f.date)).size > 1);
    const loss = Math.max(...lossFigures.map((f) => f.loss));

    const options: PolicyOption[] = cargo.map((p) => {
      const rec = record(p.policy_id);
      const deductible = Number(p.deductible_twd);
      const eligible = p.policy_id === "POL-CARGO-01" ? Boolean(complaint) : true;
      const docs = (REQUIRED[p.policy_id] ?? []).map((d) => ({
        ...d,
        received: d.doc.startsWith("photos") ? photos : false,
      }));
      return {
        policyId: p.policy_id,
        insurer: p.insurer,
        line: p._line,
        deductible,
        net: loss - deductible,
        eligible,
        whyNot: eligible ? undefined : "customer_complaint_ref is blank, so the complaint record cannot be obtained",
        payoutRecord: rec.text,
        logLines: rec.lines,
        docs,
      };
    });
    const eligible = options.filter((o) => o.eligible).sort((a, b) => b.net - a.net);
    const chosen = eligible[0] ?? null;
    const net = chosen?.net ?? 0;
    const close = eligible.length > 1 && pctDiff(eligible[0].net, eligible[1].net) <= CLOSE_BAND;

    let tier: Tier = 1;
    let rule: 1 | 2 | null = null;
    let tierReason = `net ${twd(net)} is at or under the ${twd(SOLO_LIMIT)} solo limit, no rule triggered, recipients inside the company`;
    const nets = lossFigures.map((f) => f.loss - (chosen?.deductible ?? 0));
    const skipped = !conflict && net < FLOOR;
    if (skipped) {
      tierReason = `net ${twd(net)} is under the ${twd(FLOOR)} floor in memory.txt; skipped, included again next scan`;
    } else if (conflict) {
      tier = 3;
      rule = 2;
      tierReason = `records disagree: shipments.csv lines ${lossFigures.map((f) => f.line).join(" and ")} give net ${nets.map((n) => twd(n)).join(" vs ")}`;
    } else if (!chosen) {
      tier = 3;
      rule = 2;
      tierReason = "no policy clearly covers the loss";
    } else if (net > TIER3_NET) {
      tier = 3;
      rule = 1;
      tierReason = `net ${twd(net)} is over ${twd(TIER3_NET)}`;
    } else if (close) {
      tier = 2;
      tierReason = `two policies within 10% on net recovery (${twd(eligible[0].net)} vs ${twd(eligible[1].net)}, ${(pctDiff(eligible[0].net, eligible[1].net) * 100).toFixed(1)}% apart)`;
    } else if (net > SOLO_LIMIT) {
      tier = 2;
      tierReason = `net ${twd(net)} is over the ${twd(SOLO_LIMIT)} solo limit`;
    }

    const missing = (chosen?.docs ?? []).filter((d) => !d.received);
    const weakEvidence: string[] = [];
    if (chosen) {
      for (const r of log.filter((r) => r.policy_id === chosen.policyId)) {
        if (r.shortfall_reason === "condition report missing" && missing.some((d) => d.doc.startsWith("condition report")))
          weakEvidence.push(`${r.claim_id} (claims_log.csv line ${r._line}) was paid short for "condition report missing"; no condition report is on file yet`);
        if (r.shortfall_reason === "photos taken after unloading")
          weakEvidence.push(`${r.claim_id} (claims_log.csv line ${r._line}) was paid short for "photos taken after unloading"; the files do not show when photos were taken`);
      }
    }

    const second = eligible[1];
    const calc = conflict
      ? lossFigures.map((f) => `line ${f.line}: ${twd(f.loss)} - ${twd(chosen?.deductible ?? 0)} = ${twd(f.loss - (chosen?.deductible ?? 0))}`).join("; ")
      : [
          ...eligible.map((o) => `${twd(loss)} - ${twd(o.deductible)} = ${twd(o.net)} (${o.policyId.replace("POL-", "")})`),
          ...(second ? [`the ${twd(eligible[0].net - second.net)} difference is ${(pctDiff(eligible[0].net, second.net) * 100).toFixed(1)}% of ${twd(eligible[0].net)}`] : []),
        ].join("; ");

    claims.push({
      shipmentId: id,
      lines: rows.map((r) => r._line),
      date: first.date,
      route: first.route,
      customer: first.customer,
      goods: first.goods,
      declared: Number(first.declared_value_twd),
      loss,
      lossFigures,
      complaintRef: complaint,
      photosOnFile: photos,
      options,
      chosen,
      net,
      tier,
      tierReason,
      rule,
      skipped,
      missing,
      weakEvidence: [...new Set(weakEvidence)],
      glass: {
        data: `shipments.csv line ${rows.map((r) => r._line).join(" and ")}; policies.csv lines ${options.map((o) => o.line).join(" and ")}${chosen?.logLines.length ? `; claims_log.csv lines ${chosen.logLines.join(", ")}` : ""}`,
        calculation: calc,
        assumptions: conflict
          ? `Both rows describe the same shipment. Neither figure is assumed right; every total uses the higher net (${twd(net)}) only as a placeholder until the risk manager decides.`
          : `The ${twd(loss)} estimate is accurate${complaint ? `, complaint record ${complaint} can be obtained` : ""}, notice was given on the loss date (${first.date}), and the required documents exist.`,
        unsure: conflict
          ? `Which loss figure is right; only the risk manager can settle it from the source records.`
          : [
              missing.some((d) => d.doc.startsWith("condition report")) ? "Whether a condition report exists, which Operations can confirm." : null,
              missing.some((d) => d.doc.startsWith("photos")) ? "Whether photos exist, which Operations can confirm." : null,
              photos ? "When the photos were taken; the files do not record it." : null,
              "Whether the insurer was notified, which your notice records would settle.",
            ].filter(Boolean).join(" "),
      },
    });
  }
  claims.sort((a, b) => a.date.localeCompare(b.date) || a.shipmentId.localeCompare(b.shipmentId));

  const live = claims.filter((c) => !c.skipped && !c.rule);
  const sum = (xs: ScanClaim[]) => xs.reduce((s, c) => s + c.net, 0);
  const complete = live.filter((c) => c.missing.length === 0);
  const over50 = live.filter((c) => c.net > 50_000);
  const stopped = claims
    .filter((c) => c.rule)
    .map((c) => ({ shipmentId: c.shipmentId, net: c.net, rule: c.rule!, why: c.tierReason }));

  const draftMap = new Map<Dept, ScanResult["drafts"][number]["items"]>();
  for (const c of claims.filter((c) => !c.skipped)) {
    for (const d of c.missing) {
      draftMap.set(d.holder, [...(draftMap.get(d.holder) ?? []), { shipmentId: c.shipmentId, doc: d.doc, lines: c.lines, pendingRule: c.rule }]);
    }
  }

  return {
    scanDate: SCAN_DATE,
    counts: { shipments: shipments.length, claimsLog: log.length, policies: policies.length },
    plan: [
      "Load shipments.csv, claims_log.csv and policies.csv once and check the row counts (179, 6, 4).",
      `Find every damaged shipment up to ${SCAN_DATE} and skip those already in claims_log.csv.`,
      "Compare every eligible policy and choose the highest net recovery.",
      `Skip losses under ${twd(FLOOR)} net (memory.txt).`,
      "Check rules 1–3 and assign a tier to every claim.",
      "Draft document requests, one per department.",
      "Give options A, B and C with checked totals, then list DONE, NEEDS YOUR CHOICE and NEEDS RISK MANAGER.",
    ],
    damaged: damaged.length,
    alreadyFiled,
    claims,
    options: [
      { key: "A", label: "File the claims whose documents are complete now", ids: complete.map((c) => c.shipmentId), total: sum(complete), assumption: "Rule 3: every original counts as missing until the holder releases it, so no claim is complete tonight." },
      { key: "B", label: "Hold everything until every document is in, then file together", ids: live.map((c) => c.shipmentId), total: sum(live), assumption: `All requests answered by ${DRAFTS_NEEDED_BY}; one filing batch.` },
      { key: "C", label: `File only the claims with net recovery over ${twd(50_000)}`, ids: over50.map((c) => c.shipmentId), total: sum(over50), assumption: "Smaller claims wait for the next batch." },
    ],
    stopped,
    drafts: (["Finance", "Operations"] as Dept[]).map((dept) => ({ dept, items: draftMap.get(dept) ?? [] })),
  };
}
