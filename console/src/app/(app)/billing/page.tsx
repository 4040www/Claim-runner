import Link from "next/link";
import clsx from "clsx";
import { allClaims, allInvoices, insurerMap } from "@/db/queries";
import { requirePermission } from "@/lib/session";
import { Badge, Empty, KeyValue, PageHeader, SectionRule, Sheet, Stat } from "@/components/ui";
import { getYear } from "@/lib/year";
import { CURRENT_YEAR, inYear } from "@/lib/period";
import { date, monthLabel, pct, plain, twd } from "@/lib/format";

export const metadata = { title: "Billing" };

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  await requirePermission("billing:view");
  const { month } = await searchParams;
  const year = await getYear();
  const invoices = allInvoices().filter((i) => inYear(i.month, year));
  // December of the current year is still a draft, so default to the last issued bill.
  const sel = invoices.find((i) => i.month === month) ?? (year === CURRENT_YEAR ? invoices.at(-2) : invoices.at(-1));
  const claims = allClaims();
  const ins = insurerMap();
  const header = (
    <PageHeader
      title="Billing"
      color="var(--brown)"
      meta={<span className="label">{year} · TWD 8,000 a month · TWD 1,200 per extra claim · 25% above the 70% baseline</span>}
      lede="Every monthly bill, built from the Cell 8 revenue model, and every payout matched to the settlement the risk manager signed. The outcome share is charged only after money lands, and only on the part above the company's own history."
    />
  );
  if (!sel) {
    return (
      <>
        {header}
        <Empty title={`No bills in ${year}`}>ClaimRunner started on 1 March 2025, so billing begins then. Pick 2025 or 2026 at the top.</Empty>
      </>
    );
  }
  const landed = claims.filter((c) => c.paidDate?.startsWith(sel.month) && c.paidAmount).sort((a, b) => a.paidDate!.localeCompare(b.paidDate!));
  const flagged = claims.filter((c) => c.paidAmount && c.payoutRatio != null && c.payoutRatio < 0.8 && c.usedClaimRunner && inYear(c.paidDate, year));
  const ytd = invoices;

  return (
    <>
      {header}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label={`Billed in ${year}`} value={twd(ytd.reduce((s, i) => s + i.total, 0), { compact: true })} sub={`${ytd.length} bills`} />
        <Stat label={`Outcome share in ${year}`} value={twd(ytd.reduce((s, i) => s + i.outcomeShare, 0), { compact: true })} sub={`on ${twd(ytd.reduce((s, i) => s + i.aboveBaseline, 0), { compact: true })} above baseline`} />
        <Stat label="Caps applied" value={invoices.filter((i) => i.capApplied).length} sub="Per-claim TWD 40,000 or bill TWD 60,000" />
        <Stat label="ClaimRunner payouts below 80%" value={flagged.length} sub="Reconciliation flags" />
      </div>

      <div className="mt-12 grid gap-10 xl:grid-cols-[minmax(0,1.2fr)_minmax(22rem,1fr)]">
        <section className="min-w-0">
          <SectionRule title="Monthly bills" />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[46rem] text-sm">
              <thead>
                <tr className="border-b border-rule-strong">
                  {["Month", "Filed", "Overage", "Above baseline", "Share", "Total", "Status"].map((h, i) => (
                    <th key={h} className={clsx("label px-3 py-3 text-[0.62rem] font-normal", i === 0 || i === 6 ? "text-left" : "text-right")}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...invoices].reverse().map((i) => (
                  <tr key={i.month} className={clsx("border-b border-rule", i.month === sel.month && "bg-yellow-soft/60")}>
                    <td className="px-3 py-2.5">
                      <Link href={`/billing?month=${i.month}`} className="font-medium hover:underline" aria-current={i.month === sel.month ? "true" : undefined}>
                        {monthLabel(i.month)}
                      </Link>
                    </td>
                    <td className="num px-3 py-2.5 text-right">{i.claimsFiled} / {i.quota}</td>
                    <td className="num px-3 py-2.5 text-right font-mono text-[0.78rem]">{plain(i.overage)}</td>
                    <td className="num px-3 py-2.5 text-right font-mono text-[0.78rem]">{plain(i.aboveBaseline)}</td>
                    <td className="num px-3 py-2.5 text-right font-mono text-[0.78rem]">{plain(i.outcomeShare)}</td>
                    <td className="num px-3 py-2.5 text-right font-mono text-[0.8rem] font-semibold">{plain(i.total)}</td>
                    <td className="px-3 py-2.5">
                      <Badge tone={i.status === "paid" ? "green" : i.status === "issued" ? "blue" : "ink"}>{i.status}</Badge>
                      {i.capApplied && <span className="ml-2 text-[0.72rem] text-orange">capped</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="min-w-0">
          <SectionRule title={`Bill for ${monthLabel(sel.month)}`} action={<Badge tone={sel.status === "paid" ? "green" : sel.status === "issued" ? "blue" : "ink"}>{sel.status}</Badge>} />
          <Sheet className="px-5 py-3">
            <KeyValue
              items={[
                ["Subscription (nightly scan + quota)", twd(sel.subscription)],
                [`Claims filed (quota ${sel.quota})`, sel.claimsFiled],
                [`Overage ${sel.overageClaims} × TWD 1,200`, twd(sel.overage)],
                ["Payouts landed", twd(sel.payoutsLanded)],
                ["Baseline (70% of claimable)", twd(sel.baselineAmount)],
                ["Above baseline", twd(sel.aboveBaseline)],
                ["25% share before caps", twd(sel.outcomeShareRaw)],
                ["Outcome share billed", twd(sel.outcomeShare)],
                ["Total", <strong key="t" className="text-base">{twd(sel.total)}</strong>],
              ]}
            />
            {sel.capApplied && <p className="mt-2 rounded-[4px] bg-orange-soft px-3 py-2 text-sm">{sel.capApplied} applied.</p>}
          </Sheet>

          <SectionRule title="Payouts matched this month" className="mt-8" action={<span className="label">{landed.length}</span>} />
          <Sheet className="divide-y divide-rule">
            {landed.length === 0 && <p className="px-4 py-6 text-center text-sm text-ink-2">No payouts landed this month.</p>}
            {landed.map((c) => {
              const base = Math.round(c.netClaimable * 0.7);
              const share = c.usedClaimRunner ? Math.min(40000, Math.round(Math.max(0, c.paidAmount! - base) * 0.25)) : 0;
              return (
                <Link key={c.id} href={`/claims/${c.id}`} className="grid grid-cols-[1fr_auto] gap-x-4 px-4 py-3 text-sm hover:bg-paper-sunk/50">
                  <span className="font-mono text-[0.8rem] font-medium">
                    {c.id} <span className="font-sans font-normal text-ink-2">· {ins[c.insurerId]?.name} · {date(c.paidDate)}</span>
                  </span>
                  <span className="num text-right font-mono text-[0.8rem]">{twd(c.paidAmount)}</span>
                  <span className={clsx("text-[0.78rem]", c.payoutRatio! < 0.8 ? "text-red" : "text-ink-2")}>
                    {pct(c.payoutRatio)} of {twd(c.netClaimable)} · matches signed settlement{c.payoutRatio! < 0.8 ? ` · flagged: ${c.shortfallReason}` : ""}
                  </span>
                  <span className="text-right text-[0.78rem] text-ink-2">{c.usedClaimRunner ? `share ${twd(share)}` : "manual · no share"}</span>
                </Link>
              );
            })}
          </Sheet>
        </section>
      </div>
    </>
  );
}
