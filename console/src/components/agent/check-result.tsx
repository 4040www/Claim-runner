import clsx from "clsx";
import { twd } from "@/lib/format";
import type { CheckLine } from "@/agent/checks";
import type { PaymentCheckRow } from "@/agent/store";

const STATUS_TONE = { PASS: "text-green", HOLD: "text-orange", FAIL: "text-red" } as const;
const RESULT_TONE = { APPROVED: "border-green bg-green-soft", HELD: "border-orange bg-orange-soft", DECLINED: "border-red bg-red-soft" } as const;

/** One payment ClaimRunner proposed, with the five checks as they ran. */
export function CheckResult({ c, children }: { c: PaymentCheckRow; children?: React.ReactNode }) {
  const lines = JSON.parse(c.lines) as CheckLine[];
  return (
    <div className={clsx("rounded-[4px] border p-4", RESULT_TONE[c.result])}>
      <p className="mb-3 text-sm">
        <span className="font-semibold">ClaimRunner proposed:</span> {c.report} for {c.shipmentId}, {twd(c.amount)} to {c.payee}
        <span className="text-ink-2"> · {c.at}</span>
      </p>
      <ol className="grid gap-1.5 font-mono text-[0.8rem]">
        {lines.map((l, i) => (
          <li key={l.name} className="grid grid-cols-[1.5rem_9rem_3rem_1fr] gap-2 max-sm:grid-cols-[1.5rem_1fr_3rem]">
            <span>{i + 1}.</span>
            <span>{l.name}</span>
            <span className={clsx("font-semibold", STATUS_TONE[l.status])}>{l.status}</span>
            <span className="text-ink-2 max-sm:col-span-3">{l.detail}</span>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-sm font-semibold">
        {c.result === "APPROVED" && `APPROVED · ${c.approvedBy}. In the ledger. SIMULATED: no card was charged.`}
        {c.result === "HELD" && `HELD for the risk manager. Nothing is paid while it waits.`}
        {c.result === "DECLINED" && "DECLINED: Tier 3 hand-back to the risk manager. Nothing was paid."}
      </p>
      {children}
    </div>
  );
}
