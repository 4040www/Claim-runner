import "server-only";
import { SOLO_LIMIT, TIER3_NET, type PolicyOption, type ScanClaim, type Tier } from "./engine";
import { active, agentMessages, negotiationFor, nowTaipei, records, type ActionRecord, type Run } from "./store";
import { twd } from "@/lib/format";

export type Step = "figure" | "clear" | "policy" | "release" | "docs" | "file" | "negotiate" | "sign" | "payout" | "done" | "skipped";

export type ClaimState = ReturnType<typeof claimState>;

/** Where one claim stands in the latest run: the scan result plus every ACTION RECORD since. */
export function claimState(run: Run, claim: ScanClaim) {
  const recs = records(run.id, claim.shipmentId);
  const figure = active(recs, "figure_choice");
  const policyRec = active(recs, "policy_choice");
  const clear = active(recs, "tier3_clear");
  const release = active(recs, "release");
  const docs = active(recs, "docs_received");
  const filing = active(recs, "filing");
  const settlement = active(recs, "settlement");
  const payout = active(recs, "payout");
  const negotiation = negotiationFor(run.id, claim.shipmentId);

  // Rule 2: once the risk manager names the row to use, the claim is recomputed from that row.
  let loss = claim.loss;
  let options: PolicyOption[] = claim.options;
  let tier: Tier = claim.tier;
  let rule = claim.rule;
  let tierReason = claim.tierReason;
  if (claim.rule === 2 && figure) {
    const line = Number(figure.detail);
    loss = claim.lossFigures.find((f) => f.line === line)?.loss ?? loss;
    options = claim.options.map((o) => ({ ...o, net: loss - o.deductible }));
    rule = null;
  }
  const eligible = options.filter((o) => o.eligible).sort((a, b) => b.net - a.net);
  const close = eligible.length > 1 && (eligible[0].net - eligible[1].net) / eligible[0].net <= 0.1;
  const policy = (policyRec && options.find((o) => o.policyId === policyRec.detail)) || eligible[0] || null;
  const net = policy?.net ?? 0;
  if (claim.rule === 2 && figure) {
    tier = net > TIER3_NET ? 3 : close || net > SOLO_LIMIT ? 2 : 1;
    rule = net > TIER3_NET ? 1 : null;
    tierReason = `risk manager chose shipments.csv line ${figure.detail}; net ${twd(net)}${tier === 2 ? (close ? ", two policies within 10%" : ` is over the ${twd(SOLO_LIMIT)} solo limit`) : ""}`;
  }

  const frozenReason =
    rule === 2 ? `records disagree (rule 2)` : rule === 1 && !clear ? `net ${twd(net)} is over ${twd(TIER3_NET)} (rule 1)` : null;

  let step: Step;
  if (claim.skipped) step = "skipped";
  else if (claim.rule === 2 && !figure) step = "figure";
  else if (rule === 1 && !clear) step = "clear";
  else if (close && !policyRec) step = "policy";
  else if (!release) step = "release";
  else if (!docs) step = "docs";
  else if (!filing) step = "file";
  else if (!settlement) step = negotiation?.status === "proposed" ? "sign" : "negotiate";
  else if (!payout) step = "payout";
  else step = "done";

  const messages = negotiation ? agentMessages(negotiation.id) : [];
  return {
    claim,
    recs,
    loss,
    options,
    eligible,
    close,
    policy,
    net,
    tier,
    rule,
    tierReason,
    frozenReason,
    figure,
    policyRec,
    clear,
    release,
    docs,
    filing,
    settlement,
    payout,
    negotiation,
    messages,
    step,
  };
}

export const STEP_LABEL: Record<Step, string> = {
  figure: "Needs risk manager: which record is right",
  clear: "Needs risk manager: typed approval",
  policy: "Needs your choice: policy",
  release: "Ready: release document requests",
  docs: "Waiting for documents",
  file: "Needs risk manager: sign filing",
  negotiate: "Filed: negotiate the payout",
  sign: "Needs risk manager: sign settlement",
  payout: "Waiting for payout",
  done: "Verified",
  skipped: "Skipped (below floor)",
};

/** v3 scan closing: DONE / NEEDS YOUR CHOICE / NEEDS RISK MANAGER. */
export function bucket(s: ClaimState): "done" | "choice" | "rm" | "waiting" | "skipped" {
  if (s.step === "skipped") return "skipped";
  if (["figure", "clear", "file", "sign"].includes(s.step)) return "rm";
  if (s.step === "policy" || (s.step === "release" && s.tier === 2)) return "choice";
  if (s.step === "release") return "choice";
  if (s.step === "done") return "done";
  return "waiting";
}

/** A record can be undone inside its 24 h window, if nothing later on the claim depends on it. */
export function canUndo(r: ActionRecord, claimRecs: ActionRecord[]) {
  if (r.reversedAt || !r.undoBy || r.kind === "reversal") return false;
  if (r.undoBy < nowTaipei()) return false;
  const later = claimRecs.filter((x) => x.id > r.id && !x.reversedAt && x.kind !== "reversal");
  return later.length === 0;
}
