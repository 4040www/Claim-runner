import type { ClaimOutcome, ClaimStage, ClaimStatus } from "@/db/schema";

export const TODAY = "2026-12-08";

/** Money is always "TWD 20,000". Never a dollar sign. */
export function twd(n: number | null | undefined, opts: { compact?: boolean } = {}) {
  if (n == null) return "—";
  if (opts.compact) {
    const a = Math.abs(n);
    if (a >= 1_000_000) return `TWD ${(n / 1_000_000).toFixed(a >= 10_000_000 ? 0 : 2).replace(/\.?0+$/, "")}M`;
    if (a >= 10_000) return `TWD ${Math.round(n / 1000).toLocaleString("en-US")}k`;
  }
  return "TWD " + Math.round(n).toLocaleString("en-US");
}
export const plain = (n: number) => Math.round(n).toLocaleString("en-US");
export const pct = (r: number | null | undefined, digits = 0) => (r == null ? "—" : `${(r * 100).toFixed(digits)}%`);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function date(s: string | null | undefined) {
  if (!s) return "—";
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}
export function dateTime(s: string) {
  return `${date(s)}, ${s.slice(11, 16)}`;
}
export function monthLabel(m: string, short = false) {
  const [y, mm] = m.split("-").map(Number);
  return short ? `${MONTHS[mm - 1]} ’${String(y).slice(2)}` : `${MONTHS[mm - 1]} ${y}`;
}
export function daysBetween(a: string, b: string) {
  return Math.round((new Date(b.slice(0, 10)).getTime() - new Date(a.slice(0, 10)).getTime()) / 86400000);
}
export function ago(s: string) {
  const days = daysBetween(s, TODAY);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 31) return `${days} days ago`;
  return date(s);
}

export const STATUS_LABEL: Record<ClaimStatus, string> = {
  pending: "Pending",
  in_progress: "In progress",
  completed: "Completed",
};
export const STATUS_COLOR: Record<ClaimStatus, string> = {
  pending: "var(--status-pending)",
  in_progress: "var(--status-progress)",
  completed: "var(--status-done)",
};
export const STAGE_LABEL: Record<ClaimStage, string> = {
  detected: "Loss detected",
  documents: "Collecting documents",
  awaiting_filing: "Waiting for filing signature",
  filed: "Filed with insurer",
  negotiating: "Negotiating",
  awaiting_signature: "Waiting for settlement signature",
  settled: "Settled, payout pending",
  paid: "Paid and reconciled",
  closed: "Closed",
};
export const OUTCOME_LABEL: Record<ClaimOutcome, string> = {
  paid_full: "Paid in full",
  paid_short: "Paid short",
  no_deal: "No deal",
  denied: "Denied",
  withdrawn: "Withdrawn",
};
export const OUTCOME_COLOR: Record<ClaimOutcome, string> = {
  paid_full: "var(--green)",
  paid_short: "var(--olive)",
  no_deal: "var(--red)",
  denied: "var(--red)",
  withdrawn: "var(--ink-3)",
};
export const STAGES: ClaimStage[] = ["detected", "documents", "awaiting_filing", "filed", "negotiating", "awaiting_signature", "settled", "paid"];
export const LOSS_TYPE_LABEL: Record<string, string> = { cargo: "Cargo", fleet: "Fleet", warehouse: "Warehouse" };
