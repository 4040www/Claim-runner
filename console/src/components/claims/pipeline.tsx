import Link from "next/link";
import clsx from "clsx";
import type { ClaimListItem } from "@/db/queries";
import type { ClaimStage } from "@/db/schema";
import { daysBetween, STATUS_COLOR, TODAY, twd } from "@/lib/format";
import { EyeIcon } from "@/components/icons";

const COLUMNS: { stage: ClaimStage; label: string; hint: string }[] = [
  { stage: "detected", label: "Detected", hint: "Nightly scan found the loss" },
  { stage: "documents", label: "Documents", hint: "Chasing papers from carriers and customers" },
  { stage: "awaiting_filing", label: "Sign filing", hint: "Package ready; risk manager signs to file" },
  { stage: "filed", label: "Filed", hint: "With the insurer, waiting for a reply" },
  { stage: "negotiating", label: "Negotiating", hint: "Settlement Agent is in rounds with the insurer" },
  { stage: "awaiting_signature", label: "Sign settlement", hint: "Offer reached; risk manager signs to accept" },
  { stage: "settled", label: "Payout pending", hint: "Agreed; waiting for the money to land" },
];
const PHASES = [
  { label: "Pending · before filing", span: 3, color: STATUS_COLOR.pending },
  { label: "In progress · with the insurer", span: 4, color: STATUS_COLOR.in_progress },
];
const SHOW = 6;

/** Every open claim as a card in the column of the step it has reached. */
export function PipelineBoard({ claims }: { claims: ClaimListItem[] }) {
  return (
    <div className="overflow-x-auto pb-2">
      <div className="grid min-w-[84rem] grid-cols-7 gap-3">
        {PHASES.map((p) => (
          <div key={p.label} className="flex items-center gap-2 border-b-2 pb-2" style={{ gridColumn: `span ${p.span}`, borderColor: p.color }}>
            <span className="label text-[0.64rem] text-ink">{p.label}</span>
          </div>
        ))}

        {COLUMNS.map((col, i) => {
          const rows = claims.filter((c) => c.stage === col.stage);
          const net = rows.reduce((s, c) => s + c.netClaimable, 0);
          return (
            <section key={col.stage} aria-label={`${col.label}: ${rows.length} claims`} className="flex min-w-0 flex-col rounded-[6px] bg-paper-sunk/70 p-2">
              <header className="relative px-1.5 pt-1 pb-3" title={col.hint}>
                <div className="flex items-center gap-2">
                  <span className="num flex size-5 shrink-0 items-center justify-center rounded-full border border-rule-strong font-mono text-[0.62rem]">{i + 1}</span>
                  <span className="truncate text-[0.88rem] font-semibold">{col.label}</span>
                  <span className="num ml-auto font-sans text-lg font-bold [font-stretch:80%]">{rows.length}</span>
                </div>
                <div className="num mt-1 pl-7 font-mono text-[0.68rem] text-ink-2">{rows.length ? twd(net, { compact: true }) : "—"}</div>
              </header>
              <ul className="grid gap-2">
                {rows.slice(0, SHOW).map((c) => (
                  <li key={c.id}>
                    <PipelineCard c={c} />
                  </li>
                ))}
              </ul>
              {rows.length > SHOW && (
                <Link href={`/claims?stage=${col.stage}`} className="label mt-2 rounded-[4px] px-2 py-2 text-center text-[0.62rem] hover:bg-sheet hover:text-ink">
                  +{rows.length - SHOW} more
                </Link>
              )}
              {!rows.length && <p className="px-2 py-6 text-center text-[0.78rem] text-ink-3">Nothing here</p>}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function PipelineCard({ c }: { c: ClaimListItem }) {
  const age = Math.max(0, daysBetween(c.detectedDate, TODAY));
  return (
    <Link
      href={`/claims/${c.id}`}
      title={c.nextAction ?? c.summary}
      className={clsx(
        "block rounded-[5px] border bg-sheet px-2.5 py-2 text-[0.8rem] shadow-[0_1px_0_rgb(0_0_0/0.04)] transition-colors hover:border-rule-strong",
        c.pendingApproval ? "border-orange" : "border-rule",
      )}
    >
      <div className="flex items-center gap-1.5">
        <span aria-hidden className="size-2 shrink-0 rounded-[2px]" style={{ background: c.insurerColor }} />
        <span className="truncate font-mono text-[0.74rem] font-medium">{c.id}</span>
        {c.tracked && <EyeIcon size={13} className="ml-auto shrink-0 text-green" aria-label="Tracked on the Desk" />}
      </div>
      <div className="mt-1 truncate text-ink-2">{c.customer}</div>
      <div className="mt-1.5 flex items-center justify-between gap-2">
        <span className="num font-mono text-[0.74rem]">{twd(c.netClaimable, { compact: true })}</span>
        <span className={clsx("num font-mono text-[0.68rem]", age > 45 ? "font-semibold text-orange" : "text-ink-3")}>{age ? `${age} d` : "new"}</span>
      </div>
      {(c.pendingApproval || c.takeover || !c.usedClaimRunner) && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {c.pendingApproval && <span className="rounded-[3px] bg-orange-soft px-1.5 py-px text-[0.66rem] font-medium">Needs signature</span>}
          {c.takeover && <span className="rounded-[3px] bg-green-soft px-1.5 py-px text-[0.66rem] font-medium">Risk manager</span>}
          {!c.usedClaimRunner && <span className="rounded-[3px] bg-paper-sunk px-1.5 py-px text-[0.66rem] text-ink-2">Manual</span>}
        </div>
      )}
    </Link>
  );
}
