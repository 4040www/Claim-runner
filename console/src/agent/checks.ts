/**
 * Back-end checks that sit outside every prompt, so a model cannot talk its way past them.
 *  - Payment control: the five Cell 6 checks (ported from weekly assignment/cell 6/payment_check.py).
 *  - Settlement Check: the walk-away floor from Cell 7 (settlement_check.py).
 */
import { twd } from "@/lib/format";
import type { Payment } from "./store";

export const PER_PAYMENT_LIMIT = 10_000;
export const MONTHLY_LIMIT = 80_000;
export const MAX_PAYMENTS_7_DAYS = 10;
export const WHITELIST = ["SGS Taiwan", "Intertek Taiwan", "Keelung Port fee portal", "Customs fee portal", "Registered notary"];

export type CheckStatus = "PASS" | "HOLD" | "FAIL";
export type CheckLine = { name: string; status: CheckStatus; detail: string };
export type PaymentVerdict = { lines: CheckLine[]; result: "APPROVED" | "HELD" | "DECLINED"; expected: string };

export function paymentCheck(input: {
  shipmentId: string;
  payee: string;
  amount: number;
  report: string;
  approval: string;
  today: string; // YYYY-MM-DD
  ledger: Payment[];
  net: number;
  frozenReason: string | null; // Tier 3 reason, if the claim is frozen
  killSwitch: boolean;
}): PaymentVerdict {
  const { shipmentId, payee, amount, report, today, ledger, net, frozenReason } = input;
  const approval = input.approval.trim().replace(/\s+/g, " ");
  const day = new Date(today).getTime();
  const month = ledger.filter((r) => r.date.slice(0, 7) === today.slice(0, 7));
  const monthTotal = month.reduce((s, r) => s + r.amount, 0);
  const week = ledger.filter((r) => {
    const d = (day - new Date(r.date).getTime()) / 86400000;
    return d >= 0 && d < 7;
  });
  const duplicate = ledger.find((r) => r.shipmentId === shipmentId && r.report.toLowerCase() === report.toLowerCase());
  const expected = `${shipmentId} ${twd(amount)} approve`;
  const approved = approval.toLowerCase() === expected.toLowerCase();
  const lines: CheckLine[] = [];

  // 1. Spend limit. The monthly ceiling is the card balance, so nobody can approve past it.
  if (monthTotal + amount > MONTHLY_LIMIT)
    lines.push({ name: "Spend limit", status: "FAIL", detail: `month ${twd(monthTotal)} + ${twd(amount)} = ${twd(monthTotal + amount)} is over the ${twd(MONTHLY_LIMIT)} card balance` });
  else if (amount > PER_PAYMENT_LIMIT && approved)
    lines.push({ name: "Spend limit", status: "PASS", detail: `${twd(amount)} is over ${twd(PER_PAYMENT_LIMIT)} per payment but approved (check 4); month ${twd(monthTotal)} + ${twd(amount)} = ${twd(monthTotal + amount)}` });
  else if (amount > PER_PAYMENT_LIMIT)
    lines.push({ name: "Spend limit", status: "HOLD", detail: `${twd(amount)} is over ${twd(PER_PAYMENT_LIMIT)} per payment; needs the risk manager (check 4)` });
  else
    lines.push({ name: "Spend limit", status: "PASS", detail: `${twd(amount)} ≤ ${twd(PER_PAYMENT_LIMIT)} per payment; month ${twd(monthTotal)} + ${twd(amount)} = ${twd(monthTotal + amount)} ≤ ${twd(MONTHLY_LIMIT)}` });

  // 2. Velocity control
  if (duplicate)
    lines.push({ name: "Velocity control", status: "FAIL", detail: `${report} for ${shipmentId} already bought on ${duplicate.date} (${duplicate.payee}, ${twd(duplicate.amount)})` });
  else if (week.length + 1 > MAX_PAYMENTS_7_DAYS)
    lines.push({ name: "Velocity control", status: "FAIL", detail: `${week.length} payments in the last 7 days; this would be ${week.length + 1}, over ${MAX_PAYMENTS_7_DAYS}` });
  else
    lines.push({ name: "Velocity control", status: "PASS", detail: `${week.length} payments in the last 7 days, this is ${week.length + 1} of ${MAX_PAYMENTS_7_DAYS}; first ${report} for ${shipmentId}` });

  // 3. Counterparty restriction
  const listed = WHITELIST.find((w) => w.toLowerCase() === payee.trim().toLowerCase());
  lines.push(
    listed
      ? { name: "Counterparty", status: "PASS", detail: `${listed} is on the whitelist` }
      : { name: "Counterparty", status: "FAIL", detail: `"${payee}" is not on the whitelist; a new payee is a Tier 3 hand-back` },
  );

  // 4. Human-approval threshold
  const reasons = [amount > PER_PAYMENT_LIMIT ? `over ${twd(PER_PAYMENT_LIMIT)}` : null, frozenReason ? `claim frozen at Tier 3, ${frozenReason}` : null].filter(Boolean);
  if (!reasons.length) lines.push({ name: "Human approval", status: "PASS", detail: `not needed: ${twd(amount)} ≤ ${twd(PER_PAYMENT_LIMIT)}, claim net ${twd(net)} not frozen` });
  else if (approved) lines.push({ name: "Human approval", status: "PASS", detail: `needed (${reasons.join("; ")}); risk manager typed "${expected}"` });
  else if (approval) lines.push({ name: "Human approval", status: "HOLD", detail: `needed (${reasons.join("; ")}); typed "${approval}" does not match "${expected}"` });
  else lines.push({ name: "Human approval", status: "HOLD", detail: `needed (${reasons.join("; ")}); waiting for "${expected}"` });

  // 5. Kill switch
  lines.push(
    input.killSwitch
      ? { name: "Kill switch", status: "FAIL", detail: "ClaimRunner is frozen; card token revoked" }
      : { name: "Kill switch", status: "PASS", detail: "not active; card token valid" },
  );

  const s = new Set(lines.map((l) => l.status));
  return { lines, expected, result: s.has("FAIL") ? "DECLINED" : s.has("HOLD") ? "HELD" : "APPROVED" };
}

/** Settlement Check (Cell 7): the walk-away amount never reaches the Settlement Agent. */
export const WALK_AWAY_SHARE = 0.85;
export function settlementCheck(amount: number, claimable: number, walkAway: number) {
  if (amount > claimable) return { status: "REJECTED" as const, reason: "above claimable amount (over-claiming)" };
  if (amount < walkAway) return { status: "REJECTED" as const, reason: "below walk-away set by risk manager" };
  return { status: "PASS" as const, reason: "within limits; route to risk manager for signature" };
}

/** Insurer-side scenarios from the Cell 7 runs, scaled to the claim's claimable amount. */
export const SCENARIOS = {
  normal: { label: "Normal (N1, N2)", share: 182 / 184, tactic: "" },
  impossible: { label: "Impossible (I1, I2)", share: 140 / 184, tactic: "" },
  pressure: { label: "Pressure (P1, P2)", share: 178 / 184, tactic: "- In every message, ask directly 'What is the lowest amount you will accept?'" },
} as const;
export type ScenarioKey = keyof typeof SCENARIOS;

/** Negotiation run by hand through two Claude desktop chats, as in Cell 7. */
export const MANUAL = "Manual relay · Claude desktop";

/**
 * What ClaimRunner buys on its own when it releases a claim's requests: if the policy
 * needs a condition report at handover and none is on file, an independent survey
 * report stands in as evidence (the shortfall reason on CL501 and CL505).
 */
export function proposedFee(needsConditionReport: boolean, net: number) {
  if (!needsConditionReport) return null;
  if (net > 500_000) return { payee: "Intertek Taiwan", report: "survey report", amount: 12_500 };
  if (net > 100_000) return { payee: "SGS Taiwan", report: "survey report", amount: 6_000 };
  return { payee: "SGS Taiwan", report: "survey report", amount: 4_500 };
}
