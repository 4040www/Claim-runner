import clsx from "clsx";
import type { Claim } from "@/db/schema";
import { date } from "@/lib/format";
import { CheckIcon } from "@/components/icons";

const STEPS = [
  { key: "detected", label: "Detected" },
  { key: "documents", label: "Documents" },
  { key: "filed", label: "Filed" },
  { key: "negotiating", label: "Negotiation" },
  { key: "settled", label: "Settled" },
  { key: "paid", label: "Paid" },
] as const;

const ORDER: Record<string, number> = { detected: 0, documents: 1, awaiting_filing: 1, filed: 2, negotiating: 3, awaiting_signature: 3, settled: 4, paid: 5, closed: 5 };

export function ProgressStepper({ claim }: { claim: Claim }) {
  const current = ORDER[claim.stage];
  const closedEarly = claim.stage === "closed";
  const dates: Record<string, string | null> = {
    detected: claim.detectedDate,
    documents: claim.filedDate ? claim.filedDate : null,
    filed: claim.filedDate,
    negotiating: null,
    settled: claim.settledDate,
    paid: claim.paidDate,
  };
  return (
    <ol className="grid grid-cols-3 gap-y-6 sm:grid-cols-6" aria-label="Claim progress">
      {STEPS.map((s, i) => {
        const done = closedEarly ? i < current && i <= (claim.filedDate ? 3 : 1) : i < current || (i === current && claim.stage === "paid");
        const isCurrent = !closedEarly && i === current && claim.stage !== "paid";
        const skipped = closedEarly && !done;
        return (
          <li key={s.key} className="relative pr-3" aria-current={isCurrent ? "step" : undefined}>
            <div className="flex items-center">
              <span
                className={clsx(
                  "relative z-10 grid size-7 shrink-0 place-items-center rounded-full border text-[0.7rem]",
                  done && "border-green bg-green text-white",
                  isCurrent && "border-blue bg-blue-soft text-blue ring-4 ring-blue/15",
                  !done && !isCurrent && "border-rule-strong/50 bg-paper text-ink-3",
                )}
              >
                {done ? <CheckIcon size={14} /> : <span className="font-mono">{i + 1}</span>}
              </span>
              {i < STEPS.length - 1 && <span className={clsx("h-[2px] flex-1", done ? "bg-green" : "bg-rule")} />}
            </div>
            <div className={clsx("mt-2 text-sm font-medium", skipped ? "text-ink-3 line-through decoration-ink-3/50" : "text-ink")}>{s.label}</div>
            <div className="num font-mono text-[0.7rem] text-ink-3">{isCurrent ? "Now" : dates[s.key] && done ? date(dates[s.key]) : skipped ? "Not reached" : ""}</div>
          </li>
        );
      })}
    </ol>
  );
}
