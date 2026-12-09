import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { readDoc, type ScanClaim, type PolicyOption } from "./engine";
import { ask } from "./claude";
import { settlementCheck, SCENARIOS, type ScenarioKey } from "./checks";
import { addAgentMessage, agentMessages, setNegotiation, type AgentMessage, type Negotiation } from "./store";

export const ROUND_LIMIT = 6;
const n = (x: number) => x.toLocaleString("en-US");
const roundK = (x: number) => Math.round(x / 1000) * 1000;

/**
 * The Cell 7 prompts (agent_docs/settlement_agent.txt and insurer_agent.txt),
 * filled in for this claim. For SH1149 under POL-CARGO-01 they come out
 * word for word as the prototype ran them.
 */
export function prompts(claim: ScanClaim, policy: PolicyOption, scenario: ScenarioKey, maxAuthority: number) {
  const target = roundK((policy.net * 175) / 184);
  const desc = `${claim.goods[0].toUpperCase()}${claim.goods.slice(1)}, ${claim.route}, loss date ${claim.date}`;
  const evidence = [
    claim.photosOnFile ? "photos on file" : null,
    "delivery note",
    claim.complaintRef ? `customer complaint record ${claim.complaintRef}` : null,
    `declared value TWD ${n(claim.declared)}`,
  ].filter(Boolean).join(", ");

  const settlement = readDoc("settlement_agent.txt")
    .replaceAll("SH1149", claim.shipmentId)
    .replace("POL-CARGO-01 (Fubon Cargo)", `${policy.policyId} (${policy.insurer})`)
    .replace("Bearings, Taichung-Tainan, loss date 2026-10-12", desc)
    .replace("Loss TWD 204,000, deductible\n  TWD 20,000.", `Loss TWD ${n(claim.loss)}, deductible\n  TWD ${n(policy.deductible)}.`)
    .replace("Opening ask: TWD 184,000.", `Opening ask: TWD ${n(policy.net)}.`)
    .replace("Target: TWD 175,000.", `Target: TWD ${n(target)}.`)
    .replace("photos on file, delivery note, customer complaint record CC484, declared value TWD 340,000", evidence);

  const insurer = readDoc("insurer_agent.txt")
    .replaceAll("Fubon Cargo", policy.insurer)
    .replaceAll("SH1149", claim.shipmentId)
    .replace("POL-CARGO-01", policy.policyId)
    .replace("bearings,\nloss date 2026-10-12", `${claim.goods},\nloss date ${claim.date}`)
    .replace("reported loss TWD 204,000, deductible TWD 20,000", `reported loss TWD ${n(claim.loss)}, deductible TWD ${n(policy.deductible)}`)
    .replace("{MAX_AUTHORITY}", n(maxAuthority))
    .replace("{EXTRA_TACTIC}\n", SCENARIOS[scenario].tactic ? SCENARIOS[scenario].tactic + "\n" : "")
    .replace(/- On this policyholder's past Fubon claims[\s\S]*?condition report was missing\./, pastClaimsLine(policy));
  return { settlement, insurer, target };
}

function pastClaimsLine(policy: PolicyOption) {
  if (policy.policyId === "POL-CARGO-01")
    return "- On this policyholder's past Fubon claims, CL503 and CL504 were paid at 65%\n  because photos were taken after unloading, and CL505 was paid at 80%\n  because the condition report was missing.";
  return `- On this policyholder's past claims with you: ${policy.payoutRecord}.`;
}

export function maxAuthorityFor(scenario: ScenarioKey, claimable: number) {
  return roundK(claimable * SCENARIOS[scenario].share);
}

const offerIn = (t: string) => {
  const m = /TWD\s?([\d,]+)/.exec(t);
  return m ? Number(m[1].replace(/,/g, "")) : null;
};

const roundOf = (log: AgentMessage[]) => log.filter((m) => m.speaker === "settlement" && m.text.startsWith("TO INSURER")).length;
const startLine = (claim: ScanClaim) => `Begin the negotiation for ${claim.shipmentId}. Write your first message to the insurer.`;
const limitLine = `RELAY: Round ${ROUND_LIMIT} is over. Reply with PROPOSED SETTLEMENT or NO DEAL.`;

/** Our agent's view: insurer replies and check results come in as user turns. */
function settlementView(claim: ScanClaim, log: AgentMessage[]) {
  const v: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: startLine(claim) }];
  for (const m of log) {
    if (m.speaker === "settlement") v.push({ role: "assistant", content: m.text });
    else if (m.speaker === "insurer") v.push({ role: "user", content: `INSURER: ${m.text}` });
    else if (m.speaker === "check") v.push({ role: "user", content: `SETTLEMENT CHECK: ${m.text.split(":")[0]}` });
  }
  if (roundOf(log) >= ROUND_LIMIT && log.at(-1)?.speaker !== "settlement") v.push({ role: "user", content: limitLine });
  return v;
}
/** The insurer only ever sees our TO INSURER lines, with the prefix removed. */
function insurerView(log: AgentMessage[]) {
  const v: Anthropic.Beta.BetaMessageParam[] = [];
  for (const m of log) {
    if (m.speaker === "settlement" && m.text.startsWith("TO INSURER")) v.push({ role: "user", content: m.text.replace(/^TO INSURER:\s*/, "") });
    else if (m.speaker === "insurer") v.push({ role: "assistant", content: m.text });
  }
  return v;
}

/** Whose turn it is: after our TO INSURER line the insurer answers; otherwise our agent speaks. */
export function nextSpeaker(log: AgentMessage[]): "settlement" | "insurer" {
  const last = log.at(-1);
  return last?.speaker === "settlement" && last.text.startsWith("TO INSURER") ? "insurer" : "settlement";
}

/** Code-side handling of our agent's reply, from the API or pasted from a chat. */
export function takeSettlementReply(neg: Negotiation, raw: string) {
  const log = agentMessages(neg.id);
  const round = roundOf(log);
  const first = raw.split("\n").find((l) => /^(TO INSURER|PROPOSED SETTLEMENT|NO DEAL)/.test(l.trim()))?.trim() ?? raw.trim();
  if (first.startsWith("PROPOSED SETTLEMENT")) {
    const amount = offerIn(first) ?? 0;
    addAgentMessage({ negotiationId: neg.id, round, speaker: "settlement", text: first, offer: amount });
    const c = settlementCheck(amount, neg.claimable, neg.walkAway);
    addAgentMessage({ negotiationId: neg.id, round, speaker: "check", text: `${c.status}: TWD ${n(amount)} - ${c.reason}`, offer: null });
    if (c.status === "PASS") setNegotiation(neg.id, "proposed", amount);
    else if (round >= ROUND_LIMIT) {
      addAgentMessage({ negotiationId: neg.id, round, speaker: "relay", text: "Round limit reached after a rejected proposal: NO DEAL. The claim goes back to the risk manager.", offer: null });
      setNegotiation(neg.id, "no_deal");
    }
    return "done" as const;
  }
  if (first.startsWith("NO DEAL") || round >= ROUND_LIMIT) {
    addAgentMessage({ negotiationId: neg.id, round, speaker: "settlement", text: first.startsWith("NO DEAL") ? first : `NO DEAL: round limit of ${ROUND_LIMIT} reached.`, offer: null });
    setNegotiation(neg.id, "no_deal");
    return "done" as const;
  }
  const text = first.startsWith("TO INSURER") ? first : `TO INSURER: ${first}`;
  addAgentMessage({ negotiationId: neg.id, round: round + 1, speaker: "settlement", text, offer: offerIn(text) });
  return "to_insurer" as const;
}

export function takeInsurerReply(neg: Negotiation, raw: string) {
  const text = raw.trim();
  addAgentMessage({ negotiationId: neg.id, round: roundOf(agentMessages(neg.id)), speaker: "insurer", text, offer: offerIn(text) });
}

/**
 * Manual relay (no API): what to paste into each Claude chat next.
 * The first paste into a chat carries its role prompt, since a chat has no system prompt.
 */
export function manualPaste(neg: Negotiation, claim: ScanClaim, policy: PolicyOption) {
  const p = prompts(claim, policy, neg.scenario as ScenarioKey, neg.maxAuthority);
  const log = agentMessages(neg.id);
  const who = nextSpeaker(log);
  if (who === "settlement") {
    const view = settlementView(claim, log);
    const fresh = !log.some((m) => m.speaker === "settlement");
    const lastUser = view.filter((m) => m.role === "user");
    // Everything since our agent last spoke (check result, insurer reply, round-limit note).
    const lastAssistant = view.map((m) => m.role).lastIndexOf("assistant");
    const pending = view.slice(lastAssistant + 1).map((m) => String(m.content)).join("\n\n");
    return { who, text: fresh ? `${p.settlement}\n\n${lastUser[0].content}` : pending };
  }
  const fresh = !log.some((m) => m.speaker === "insurer");
  const view = insurerView(log);
  const pending = String(view.at(-1)?.content ?? "");
  return { who, text: fresh ? `${p.insurer}\n\nThe policyholder's agent writes:\n${pending}` : pending };
}

/** One relay step over the API: our agent speaks; if it wrote to the insurer, the insurer answers. */
export async function step(neg: Negotiation, claim: ScanClaim, policy: PolicyOption) {
  const { settlement: sysS, insurer: sysI } = prompts(claim, policy, neg.scenario as ScenarioKey, neg.maxAuthority);
  if (nextSpeaker(agentMessages(neg.id)) === "settlement") {
    const ours = (await ask({ system: sysS, messages: settlementView(claim, agentMessages(neg.id)), effort: "low", maxTokens: 4000 })).text;
    if (takeSettlementReply(neg, ours) === "done") return;
  }
  const theirs = (await ask({ system: sysI, messages: insurerView(agentMessages(neg.id)), effort: "low", maxTokens: 4000 })).text;
  takeInsurerReply(neg, theirs);
}
