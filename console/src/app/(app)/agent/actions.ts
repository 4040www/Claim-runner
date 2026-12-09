"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { auditLog } from "@/db/schema";
import { getSystemState } from "@/db/queries";
import { assertPermission } from "@/lib/session";
import { can } from "@/lib/permissions";
import { twd } from "@/lib/format";
import { runScan, DELEGATED_AUTHORITY, FLOOR, SCAN_DATE } from "@/agent/engine";
import { addPayment, addRecord, getRecord, latestRun, markReversed, nowTaipei, payments, resetAgent, saveReport, saveRun, setNegotiation, startNegotiation, records, agentMessages, addCheck, updateCheck, getCheck } from "@/agent/store";
import { claimState, canUndo } from "@/agent/flow";
import { MANUAL, paymentCheck, proposedFee, WALK_AWAY_SHARE, type PaymentVerdict, type ScenarioKey } from "@/agent/checks";
import { ask, claudeAvailable, MODEL } from "@/agent/claude";
import { maxAuthorityFor, nextSpeaker, step, takeInsurerReply, takeSettlementReply } from "@/agent/negotiate";

export type AgentState = { ok?: boolean; error?: string; message?: string };

const now = () => new Date().toISOString().slice(0, 19);
function audit(actor: string, actorType: "agent" | "user" | "check", action: string, detail: string, severity: "info" | "warn" | "block" = "info", claimId: string | null = null) {
  db.insert(auditLog).values({ at: now(), actor, actorType, action, detail, severity, claimId }).run();
}
const done = () => {
  revalidatePath("/agent", "layout");
  revalidatePath("/audit");
};
const fail = (e: unknown): AgentState => ({ error: e instanceof Error ? e.message : "Something went wrong." });
const normal = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

async function notFrozen() {
  if ((await getSystemState()).frozen) throw new Error("ClaimRunner is frozen. Resume it from the header before the agent acts.");
}
function current(shipmentId: string) {
  const run = latestRun();
  if (!run) throw new Error("Run the nightly scan first.");
  const claim = run.result.claims.find((c) => c.shipmentId === shipmentId);
  if (!claim) throw new Error(`${shipmentId} is not in the latest scan.`);
  return { run, claim, s: claimState(run, claim) };
}


/** ClaimRunner proposes a fee as part of a release; the five checks run at once, in code. */
async function autoPropose(runId: number, shipmentId: string, docs: { doc: string; received: boolean }[], net: number, frozenReason: string | null) {
  const fee = proposedFee(docs.some((d) => d.doc.startsWith("condition report") && !d.received), net);
  if (!fee) return;
  const today = nowTaipei().slice(0, 10);
  const v = paymentCheck({ shipmentId, ...fee, approval: "", today, ledger: payments(), net, frozenReason, killSwitch: (await getSystemState()).frozen });
  addCheck({ runId, shipmentId, ...fee, result: v.result, lines: JSON.stringify(v.lines), expected: v.expected, approvedBy: v.result === "APPROVED" ? "automatic (Cell 6 limits)" : null });
  if (v.result === "APPROVED") addPayment({ date: today, shipmentId, ...fee, approvedBy: "automatic (Cell 6 limits)" });
  audit("Payment control", "check", `Payment ${v.result.toLowerCase()}`, `${shipmentId}: ${fee.report}, ${twd(fee.amount)} to ${fee.payee} (simulated).`, v.result === "APPROVED" ? "info" : "block", shipmentId);
}

/** A held payment goes through only when the risk manager types the exact approval; the checks run again. */
export async function approveHeldPayment(_p: AgentState, fd: FormData): Promise<AgentState> {
  try {
    const user = await assertPermission("approvals:decide");
    const id = Number(fd.get("checkId"));
    const c = getCheck(id);
    if (!c || c.result !== "HELD") throw new Error("This payment is not waiting for approval.");
    const signature = String(fd.get("signature") ?? "");
    if (normal(signature) !== c.expected.toLowerCase()) throw new Error(`Type exactly: ${c.expected}`);
    const { s } = current(c.shipmentId);
    const today = nowTaipei().slice(0, 10);
    const v = paymentCheck({ shipmentId: c.shipmentId, payee: c.payee, report: c.report, amount: c.amount, approval: signature, today, ledger: payments(), net: s.net, frozenReason: s.frozenReason, killSwitch: (await getSystemState()).frozen });
    const by = v.result === "APPROVED" ? `${user.name} (typed approval)` : null;
    updateCheck(id, v.result, JSON.stringify(v.lines), by);
    if (v.result === "APPROVED") addPayment({ date: today, shipmentId: c.shipmentId, payee: c.payee, report: c.report, amount: c.amount, approvedBy: by! });
    audit(user.name, "user", `Held payment ${v.result.toLowerCase()}`, `${c.shipmentId}: ${twd(c.amount)} to ${c.payee}, typed "${c.expected}" (simulated).`, "warn", c.shipmentId);
    done();
    return v.result === "APPROVED" ? { ok: true } : { error: `Still ${v.result}: ${v.lines.filter((l) => l.status !== "PASS").map((l) => l.detail).join("; ")}` };
  } catch (e) {
    return fail(e);
  }
}

/** "nightly scan": the scheduled scan, triggered by hand. Tier 1 actions happen inside it. */
export async function runNightlyScan(trigger = "Scheduled scan, triggered manually"): Promise<AgentState> {
  try {
    const user = await assertPermission("agent:run");
    await notFrozen();
    const result = runScan();
    const runId = saveRun(user.name, trigger, result);
    // Tier 1, act and report: release the document requests the agent may release alone.
    let acted = 0;
    for (const c of result.claims) {
      if (c.skipped || c.tier !== 1) continue;
      addRecord({
        runId,
        shipmentId: c.shipmentId,
        kind: "release",
        action: `Document requests for ${c.shipmentId} (${c.missing.map((d) => d.doc).join(", ")}) recorded as released to ${[...new Set(c.missing.map((d) => d.holder))].join(" and ")}`,
        amount: c.net,
        approvedBy: "Delegated authority (tier 1)",
        tier: 1,
        undoBy: nowTaipei(24),
        detail: null,
      });
      await autoPropose(runId, c.shipmentId, c.missing, c.net, null);
      acted++;
    }
    const r = result;
    audit("ClaimRunner", "agent", "Nightly scan", `Scan date ${SCAN_DATE}: ${r.claims.filter((c) => !c.skipped).length} claimable, ${r.claims.filter((c) => c.skipped).length} skipped under ${twd(FLOOR)}, ${r.stopped.length} stopped for the risk manager, ${acted} tier 1 releases.`);
    done();
    return { ok: true, message: `Scan finished. ${acted} tier 1 actions done; see the three lists.` };
  } catch (e) {
    return fail(e);
  }
}

/** The command box: the same triggers the prototype answered to. */
export async function runCommand(_prev: AgentState, fd: FormData): Promise<AgentState> {
  const cmd = normal(String(fd.get("command") ?? ""));
  if (cmd === "nightly scan") return runNightlyScan('Typed "nightly scan"');
  if (cmd === "show my limits") return { ok: true, message: DELEGATED_AUTHORITY.map(([k, v]) => `${k}: ${v}`).join("\n") };
  if (cmd === "freeze payments") return { error: 'Use "Freeze ClaimRunner" in the header. It revokes the card token for every payment.' };
  if (!cmd) return {};
  return { error: `I answer to "nightly scan" and "show my limits". For one claim, open it from the lists below.` };
}

export async function resetAgentAction(): Promise<AgentState> {
  try {
    const user = await assertPermission("approvals:decide");
    resetAgent();
    audit(user.name, "user", "Agent workspace reset", "Runs, ACTION RECORDs and negotiations cleared; payment ledger back to its three synthetic rows.", "warn");
    done();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Claude writes the scan report from the computed result. It may not add numbers of its own. */
export async function writeScanReport(): Promise<AgentState> {
  try {
    await assertPermission("agent:run");
    const run = latestRun();
    if (!run) throw new Error("Run the nightly scan first.");
    const recs = records(run.id);
    const system = `You are ClaimRunner, the claims agent for the risk team at a logistics company in Taiwan. The scan below was computed by code from shipments.csv, policies.csv and claims_log.csv. Your job is only to write the scan report the risk manager reads in the morning.

Rules:
- Use only the numbers and line numbers in the data. Never compute or invent a new figure.
- Write all money as TWD 20,000. Never use the dollar character.
- Plain text, no markdown tables, under 350 words.
- Structure: one line on what was scanned (files and row counts); one line on options A, B and C with their totals; then three lists in this order: DONE (tier 1 actions with undo-by times), NEEDS YOUR CHOICE (tier 2, with the recommendation and one reason), NEEDS RISK MANAGER (tier 3, naming the rule and saying "This needs the risk manager. Here is what I have and what I need."). End with one line on weak evidence from claims_log.csv.
- Nothing was sent. Requests are "recorded as released", never "sent" or "issued".`;
    const data = {
      scan: { ...run.result, claims: run.result.claims.map((c) => ({ ...c, options: undefined })) },
      actionRecords: recs.map((r) => ({ shipment: r.shipmentId, action: r.action, amount: r.amount, tier: r.tier, undoBy: r.undoBy, approvedBy: r.approvedBy })),
    };
    const { text, model } = await ask({
      system,
      messages: [{ role: "user", content: `nightly scan\n\n<scan_data>\n${JSON.stringify(data)}\n</scan_data>` }],
      effort: "medium",
      maxTokens: 16000,
    });
    if (/\$/.test(text)) throw new Error("The report used a dollar sign, so it was not saved. Try again.");
    saveReport(run.id, text, model);
    done();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Rule 2: the risk manager names the row to use. */
export async function chooseFigure(shipmentId: string, line: number): Promise<AgentState> {
  try {
    const user = await assertPermission("approvals:decide");
    const { run, claim } = current(shipmentId);
    const f = claim.lossFigures.find((x) => x.line === line);
    if (!f) throw new Error("That row is not one of the disputed records.");
    addRecord({ runId: run.id, shipmentId, kind: "figure_choice", action: `Rule 2 resolved: use shipments.csv line ${line} (loss ${twd(f.loss)})`, amount: f.loss, approvedBy: user.name, tier: 3, undoBy: null, detail: String(line) });
    audit(user.name, "user", "Rule 2 resolved", `${shipmentId}: shipments.csv line ${line}, loss ${twd(f.loss)}.`, "warn", shipmentId);
    done();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Rule 1 and every other tier 3 step: only "<claim> TWD <amount> approve" counts. */
async function typed(fd: FormData, amount: number, shipmentId: string) {
  const user = await assertPermission("approvals:decide");
  const expected = `${shipmentId} ${twd(amount)} approve`;
  if (normal(String(fd.get("signature") ?? "")) !== expected.toLowerCase()) throw new Error(`Type exactly: ${expected}. A letter, "yes" or a menu choice does not count.`);
  return { user, expected };
}

export async function clearTier3(_p: AgentState, fd: FormData): Promise<AgentState> {
  try {
    const shipmentId = String(fd.get("shipmentId"));
    const { run, s } = current(shipmentId);
    const { user, expected } = await typed(fd, s.net, shipmentId);
    addRecord({ runId: run.id, shipmentId, kind: "tier3_clear", action: `Rule 1 approval to proceed: typed "${expected}"`, amount: s.net, approvedBy: user.name, tier: 3, undoBy: null, detail: expected });
    audit(user.name, "user", "Tier 3 approval", `${shipmentId}: "${expected}".`, "warn", shipmentId);
    done();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Tier 2: the risk team picks between two policies within 10%. */
export async function choosePolicy(shipmentId: string, policyId: string): Promise<AgentState> {
  try {
    const user = await assertPermission("agent:run");
    const { run, s } = current(shipmentId);
    const o = s.options.find((x) => x.policyId === policyId && x.eligible);
    if (!o) throw new Error("That policy is not eligible.");
    addRecord({ runId: run.id, shipmentId, kind: "policy_choice", action: `Policy chosen: ${o.policyId} (${o.insurer}), net ${twd(o.net)}`, amount: o.net, approvedBy: user.name, tier: 2, undoBy: nowTaipei(24), detail: o.policyId });
    audit(user.name, "user", "Tier 2 choice", `${shipmentId}: ${o.policyId}, net ${twd(o.net)}.`, "info", shipmentId);
    done();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function releaseRequests(shipmentId: string): Promise<AgentState> {
  try {
    const user = await assertPermission("agent:run");
    await notFrozen();
    const { run, s } = current(shipmentId);
    if (s.step !== "release") throw new Error("This claim is not ready for release.");
    if (s.tier === 3 && !can(user.role, "approvals:decide")) throw new Error("Tier 3: only the risk manager can release these.");
    const missing = (s.policy?.docs ?? []).filter((d) => !d.received);
    addRecord({
      runId: run.id,
      shipmentId,
      kind: "release",
      action: `Document requests for ${shipmentId} (${missing.map((d) => d.doc).join(", ")}) recorded as released to ${[...new Set(missing.map((d) => d.holder))].join(" and ")}`,
      amount: s.net,
      approvedBy: s.tier === 1 ? "Delegated authority (tier 1)" : user.name,
      tier: s.tier,
      undoBy: s.tier === 3 ? null : nowTaipei(24),
      detail: null,
    });
    await autoPropose(run.id, shipmentId, s.policy?.docs ?? [], s.net, s.frozenReason);
    audit(s.tier === 1 ? "ClaimRunner" : user.name, s.tier === 1 ? "agent" : "user", `Tier ${s.tier} release`, `${shipmentId}: document requests recorded as released (simulated).`, "info", shipmentId);
    done();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function undoRecord(id: number): Promise<AgentState> {
  try {
    const user = await assertPermission("agent:run");
    const r = getRecord(id);
    if (!r || !r.shipmentId) throw new Error("Record not found.");
    if (!canUndo(r, records(r.runId, r.shipmentId))) throw new Error(r.tier === 3 ? "Tier 3 records are not reversible." : "The undo window has passed or a later step depends on this record.");
    markReversed(id, user.name);
    addRecord({ runId: r.runId, shipmentId: r.shipmentId, kind: "reversal", action: `REVERSAL RECORD: ${r.action}. Team tells the department to disregard it.`, amount: r.amount, approvedBy: user.name, tier: r.tier, undoBy: null, detail: String(id) });
    audit(user.name, "user", "Undo", `${r.shipmentId}: reversed "${r.action}".`, "warn", r.shipmentId);
    done();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Simulated department reply: the originals are released and the documents arrive. */
export async function markDocsReceived(shipmentId: string): Promise<AgentState> {
  try {
    const user = await assertPermission("agent:run");
    const { run, s } = current(shipmentId);
    if (s.step !== "docs") throw new Error("Release the requests first.");
    addRecord({ runId: run.id, shipmentId, kind: "docs_received", action: `Departments replied (simulated): ${(s.policy?.docs ?? []).map((d) => d.doc).join(", ")} received; originals released`, amount: s.net, approvedBy: user.name, tier: 1, undoBy: null, detail: null });
    done();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function signFiling(_p: AgentState, fd: FormData): Promise<AgentState> {
  try {
    const shipmentId = String(fd.get("shipmentId"));
    const { run, s } = current(shipmentId);
    if (s.step !== "file") throw new Error("Rule 3: the claim cannot be filed until its originals are released.");
    const { user, expected } = await typed(fd, s.net, shipmentId);
    addRecord({ runId: run.id, shipmentId, kind: "filing", action: `Claim filed with ${s.policy?.insurer} under ${s.policy?.policyId} (simulated: nothing sent). Signed "${expected}"`, amount: s.net, approvedBy: user.name, tier: 3, undoBy: null, detail: expected });
    audit(user.name, "user", "Filing signed", `${shipmentId}: "${expected}" (simulated).`, "warn", shipmentId);
    done();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function startNegotiationAction(shipmentId: string, scenario: ScenarioKey, mode: "manual" | "api" = "manual"): Promise<AgentState> {
  try {
    await assertPermission("agent:run");
    await notFrozen();
    const { run, s } = current(shipmentId);
    if (s.step !== "negotiate" || !s.policy) throw new Error("File the claim first.");
    if (s.negotiation && s.negotiation.status === "open") throw new Error("A negotiation is already running.");
    if (mode === "api" && !claudeAvailable()) throw new Error("Claude API is not connected. Use the manual relay.");
    startNegotiation({
      runId: run.id,
      shipmentId,
      policyId: s.policy.policyId,
      scenario,
      maxAuthority: maxAuthorityFor(scenario, s.net),
      claimable: s.net,
      walkAway: Math.round(s.net * WALK_AWAY_SHARE),
      model: mode === "manual" ? MANUAL : MODEL,
    });
    done();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Manual relay: a reply pasted from one of the two Claude desktop chats. Code does the rest. */
export async function relayPaste(_p: AgentState, fd: FormData): Promise<AgentState> {
  try {
    await assertPermission("agent:run");
    await notFrozen();
    const shipmentId = String(fd.get("shipmentId"));
    const text = String(fd.get("reply") ?? "").trim();
    if (!text) throw new Error("Paste the reply first.");
    const { s } = current(shipmentId);
    const neg = s.negotiation;
    if (!neg || neg.status !== "open") throw new Error("No open negotiation.");
    const expected = String(fd.get("who"));
    const who = nextSpeaker(agentMessages(neg.id));
    if (who !== expected) throw new Error("The relay moved on; reload the page.");
    if (who === "settlement") takeSettlementReply(neg, text);
    else takeInsurerReply(neg, text);
    done();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function negotiateStep(shipmentId: string): Promise<AgentState> {
  try {
    await assertPermission("agent:run");
    await notFrozen();
    const { s, claim } = current(shipmentId);
    if (!s.negotiation || s.negotiation.status !== "open" || !s.policy) throw new Error("No open negotiation.");
    await step(s.negotiation, claim, s.policy);
    done();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function signSettlement(_p: AgentState, fd: FormData): Promise<AgentState> {
  try {
    const shipmentId = String(fd.get("shipmentId"));
    const { run, s } = current(shipmentId);
    const amount = s.negotiation?.resultAmount;
    if (s.step !== "sign" || !amount || !s.negotiation) throw new Error("There is no proposal that passed the Settlement Check.");
    const { user, expected } = await typed(fd, amount, shipmentId);
    addRecord({ runId: run.id, shipmentId, kind: "settlement", action: `Settlement accepted at ${twd(amount)} (simulated). Signed "${expected}"`, amount, approvedBy: user.name, tier: 3, undoBy: null, detail: expected });
    setNegotiation(s.negotiation.id, "signed", amount);
    audit(user.name, "user", "Settlement signed", `${shipmentId}: "${expected}" (simulated).`, "warn", shipmentId);
    done();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** VERIFY: record a synthetic payout and reconcile it against what was signed. */
export async function recordPayout(_p: AgentState, fd: FormData): Promise<AgentState> {
  try {
    const user = await assertPermission("agent:run");
    const shipmentId = String(fd.get("shipmentId"));
    const amount = Number(String(fd.get("amount") ?? "").replace(/[^\d]/g, ""));
    const date = String(fd.get("date") ?? "");
    const { run, s } = current(shipmentId);
    if (s.step !== "payout") throw new Error("Sign the settlement first.");
    if (!amount || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Enter the payout amount and date.");
    addRecord({ runId: run.id, shipmentId, kind: "payout", action: `Insurer payout recorded (synthetic): ${twd(amount)} on ${date}`, amount, approvedBy: user.name, tier: 1, undoBy: null, detail: JSON.stringify({ amount, date }) });
    done();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export type PaymentState = AgentState & { verdict?: PaymentVerdict; recorded?: boolean };

/** R4: every payment ClaimRunner proposes passes the five Cell 6 checks first. */
export async function checkPayment(_p: PaymentState, fd: FormData): Promise<PaymentState> {
  try {
    const user = await assertPermission("agent:run");
    const shipmentId = String(fd.get("shipmentId"));
    const payee = String(fd.get("payee") ?? "").trim();
    const report = String(fd.get("report") ?? "survey report").trim() || "survey report";
    const amount = Number(String(fd.get("amount") ?? "").replace(/[^\d]/g, ""));
    let approval = String(fd.get("approval") ?? "");
    if (!payee || !amount) throw new Error("Enter a payee and an amount.");
    if (approval && !can(user.role, "approvals:decide")) approval = ""; // only the risk manager's typing counts
    const { s } = current(shipmentId);
    const today = nowTaipei().slice(0, 10);
    const verdict = paymentCheck({ shipmentId, payee, amount, report, approval, today, ledger: payments(), net: s.net, frozenReason: s.frozenReason, killSwitch: (await getSystemState()).frozen });
    let recorded = false;
    if (verdict.result === "APPROVED") {
      const approvedBy = approval ? `${user.name} (typed approval)` : "automatic (Cell 6 limits)";
      addPayment({ date: today, shipmentId, payee: verdict.lines[2].detail.split(" is on")[0], report, amount, approvedBy });
      recorded = true;
    }
    audit("Payment control", "check", `Payment ${verdict.result.toLowerCase()}`, `${shipmentId}: ${report}, ${twd(amount)} to ${payee} (simulated).`, verdict.result === "APPROVED" ? "info" : "block", shipmentId);
    done();
    return { ok: true, verdict, recorded };
  } catch (e) {
    return fail(e);
  }
}
