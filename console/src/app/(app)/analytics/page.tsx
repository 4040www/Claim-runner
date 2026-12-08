import Link from "next/link";
import clsx from "clsx";
import { allClaims, allCosts, allInsurers, allInvoices, guardrailCounts } from "@/db/queries";
import { requirePermission } from "@/lib/session";
import { PageHeader, SectionRule, Sheet, Stat } from "@/components/ui";
import { ChartCard } from "@/components/charts";
import { monthLabel, pct, twd } from "@/lib/format";
import type { Claim } from "@/db/schema";

export const metadata = { title: "Analytics" };

const RANGES = [
  { key: "all", label: "All (Jul 2024 →)", from: "2024-07" },
  { key: "24m", label: "Last 24 months", from: "2025-01" },
  { key: "12m", label: "Last 12 months", from: "2026-01" },
  { key: "2025", label: "2025", from: "2025-01", to: "2025-12" },
  { key: "2026", label: "2026", from: "2026-01", to: "2026-12" },
];

function monthsBetween(from: string, to: string) {
  const out: string[] = [];
  let [y, m] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    if (++m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}
const quarter = (d: string) => `${d.slice(0, 4)} Q${Math.ceil(Number(d.slice(5, 7)) / 3)}`;
const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};
const ratio = (xs: Claim[]) => {
  const net = xs.reduce((s, c) => s + c.netClaimable, 0);
  return net ? xs.reduce((s, c) => s + (c.paidAmount ?? 0), 0) / net : null;
};

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  await requirePermission("analytics:view");
  const { range = "all" } = await searchParams;
  const r = RANGES.find((x) => x.key === range) ?? RANGES[0];
  const months = monthsBetween(r.from, r.to ?? "2026-12");
  const inRange = (d: string | null) => !!d && d.slice(0, 7) >= months[0] && d.slice(0, 7) <= months.at(-1)!;

  const claims = allClaims();
  const costs = allCosts().filter((c) => inRange(c.month + "-01"));
  const invoices = allInvoices().filter((i) => inRange(i.month + "-01"));
  const insurers = allInsurers();
  const guard = guardrailCounts();

  const decided = claims.filter((c) => c.status === "completed" && c.outcome !== "withdrawn" && inRange(c.settledDate ?? c.paidDate));
  const cr = decided.filter((c) => c.usedClaimRunner);
  const manual = decided.filter((c) => !c.usedClaimRunner);
  const landed = claims.filter((c) => inRange(c.paidDate) && c.paidAmount);
  const recovered = landed.reduce((s, c) => s + (c.paidAmount ?? 0), 0);
  const aboveBaseline = invoices.reduce((s, i) => s + i.aboveBaseline, 0);
  const fees = invoices.reduce((s, i) => s + i.total, 0);
  const opCost = costs.reduce((s, c) => s + c.modelCost + c.staffCost + c.toolsCost + c.paymentFees, 0);
  const worked = costs.reduce((s, c) => s + c.claimsWorked, 0);
  const dCR = median(cr.filter((c) => c.daysToSettle).map((c) => c.daysToSettle!));
  const dMan = median(manual.filter((c) => c.daysToSettle).map((c) => c.daysToSettle!));

  const volume = months.map((m) => ({
    month: monthLabel(m, true),
    cr: claims.filter((c) => c.lossDate.startsWith(m) && c.usedClaimRunner).length,
    manual: claims.filter((c) => c.lossDate.startsWith(m) && !c.usedClaimRunner).length,
  }));
  const recoveredSeries = months.map((m) => ({
    month: monthLabel(m, true),
    cr: claims.filter((c) => c.paidDate?.startsWith(m) && c.usedClaimRunner).reduce((s, c) => s + (c.paidAmount ?? 0), 0),
    manual: claims.filter((c) => c.paidDate?.startsWith(m) && !c.usedClaimRunner).reduce((s, c) => s + (c.paidAmount ?? 0), 0),
  }));
  const quarters = [...new Set(months.map((m) => quarter(m + "-01")))];
  const ratioSeries = quarters.map((q) => {
    const qs = decided.filter((c) => quarter(c.settledDate ?? c.paidDate!) === q);
    return { q, cr: ratio(qs.filter((c) => c.usedClaimRunner)), manual: ratio(qs.filter((c) => !c.usedClaimRunner)) };
  });
  const daysSeries = quarters.map((q) => {
    const qs = decided.filter((c) => c.daysToSettle && quarter(c.paidDate ?? c.settledDate!) === q);
    return { q, cr: median(qs.filter((c) => c.usedClaimRunner).map((c) => c.daysToSettle!)), manual: median(qs.filter((c) => !c.usedClaimRunner).map((c) => c.daysToSettle!)) };
  });
  const econ = months
    .filter((m) => m >= "2025-03")
    .map((m) => {
      const inv = invoices.find((i) => i.month === m);
      const c = costs.find((x) => x.month === m);
      return { month: monthLabel(m, true), revenue: inv?.total ?? 0, cost: c ? c.modelCost + c.staffCost + c.toolsCost + c.paymentFees : 0, extra: inv?.aboveBaseline ?? 0 };
    });
  const costMix = costs.map((c) => ({ month: monthLabel(c.month, true), staff: c.staffCost, model: c.modelCost, tools: c.toolsCost + c.paymentFees }));
  const perClaim = costs.map((c) => ({ month: monthLabel(c.month, true), perClaim: c.claimsWorked ? (c.modelCost + c.staffCost + c.toolsCost + c.paymentFees) / c.claimsWorked : null }));

  const insurerRows = insurers.map((i) => {
    const xs = decided.filter((c) => c.insurerId === i.id);
    return {
      ...i,
      n: xs.length,
      cr: ratio(xs.filter((c) => c.usedClaimRunner)),
      manual: ratio(xs.filter((c) => !c.usedClaimRunner)),
      days: median(xs.filter((c) => c.daysToSettle).map((c) => c.daysToSettle!)),
      denied: xs.filter((c) => c.outcome === "denied" || c.outcome === "no_deal").length,
    };
  });

  return (
    <>
      <PageHeader
        title="Analytics"
        color="var(--purple)"
        meta={<span className="label">Recovery · cost · performance</span>}
        lede="Is ClaimRunner earning its keep? Payout against the company's 70% history, what the extra recovery costs, and where the time goes. ClaimRunner started on 1 March 2025; everything before that is the manual baseline."
      />

      <nav aria-label="Date range" className="mb-8 flex flex-wrap items-center gap-2">
        <span className="label mr-2">Range</span>
        {RANGES.map((x) => (
          <Link
            key={x.key}
            href={x.key === "all" ? "/analytics" : `/analytics?range=${x.key}`}
            aria-current={x.key === r.key ? "true" : undefined}
            className={clsx("h-9 rounded-[4px] border px-3 text-sm leading-9", x.key === r.key ? "border-rule-strong bg-sheet font-semibold" : "border-rule text-ink-2 hover:text-ink")}
          >
            {x.label}
          </Link>
        ))}
      </nav>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Recovered (payouts landed)" value={twd(recovered, { compact: true })} sub={`${landed.length} payouts`} />
        <Stat label="Payout ratio" value={pct(ratio(cr))} sub={<>ClaimRunner · manual <b className="num text-ink">{pct(ratio(manual))}</b></>} />
        <Stat label="Extra above 70% baseline" value={twd(aboveBaseline, { compact: true })} sub={<>Billed share <b className="num text-ink">{twd(invoices.reduce((s, i) => s + i.outcomeShare, 0), { compact: true })}</b></>} />
        <Stat label="Median days to settle" value={dCR ?? "—"} sub={<>ClaimRunner · manual <b className="num text-ink">{dMan ?? "—"}</b></>} />
      </div>

      <SectionRule title="Recovery" className="mt-12" />
      <div className="grid gap-5 xl:grid-cols-2">
        <ChartCard title="Payout ratio by quarter" note="Paid ÷ net claimable on decided claims (denied and no-deal count as zero)." data={ratioSeries} xKey="q" kind="line" fmt="pct" reference={{ value: 0.7, label: "BASELINE 70%" }} series={[{ key: "cr", label: "ClaimRunner", color: "var(--series-1)" }, { key: "manual", label: "Manual", color: "var(--series-2)" }]} />
        <ChartCard title="Recovered per month" note="Payouts landed in the company's bank account." data={recoveredSeries} xKey="month" kind="bar" series={[{ key: "cr", label: "ClaimRunner", color: "var(--series-1)", stack: "a" }, { key: "manual", label: "Manual", color: "var(--series-2)", stack: "a" }]} />
        <ChartCard title="Claims per month" note="By loss date. Typhoon season (Jul–Oct) peaks; Lunar New Year dips." data={volume} xKey="month" kind="bar" fmt="count" series={[{ key: "cr", label: "ClaimRunner", color: "var(--series-1)", stack: "a" }, { key: "manual", label: "Manual", color: "var(--series-2)", stack: "a" }]} />
        <ChartCard title="Median days from filing to payout" note="By quarter the payout landed." data={daysSeries} xKey="q" kind="line" fmt="days" series={[{ key: "cr", label: "ClaimRunner", color: "var(--series-1)" }, { key: "manual", label: "Manual", color: "var(--series-2)" }]} />
      </div>

      <SectionRule title="Cost and economics" className="mt-12" />
      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="ClaimRunner revenue (invoices)" value={twd(fees, { compact: true })} sub={`${invoices.length} monthly bills`} />
        <Stat label="Operating cost" value={twd(opCost, { compact: true })} sub="Model, staff, tools, payment fees" />
        <Stat label="Margin" value={pct(fees ? (fees - opCost) / fees : null)} sub={twd(fees - opCost)} />
        <Stat label="Cost per claim worked" value={twd(worked ? opCost / worked : 0)} sub={`${worked} claims worked`} />
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <ChartCard title="Monthly bill against operating cost" note="What the customer pays ClaimRunner (Cell 8 model) and what it costs to run. Survey fees pass through at cost and are left out." data={econ} xKey="month" kind="bar" series={[{ key: "revenue", label: "Bill", color: "var(--series-1)" }, { key: "cost", label: "Operating cost", color: "var(--series-3)" }]} />
        <ChartCard title="Customer's extra recovery against the bill" note="Payout above the 70% baseline compared with the whole monthly bill." data={econ} xKey="month" kind="bar" series={[{ key: "extra", label: "Extra recovery", color: "var(--series-4)" }, { key: "revenue", label: "Bill", color: "var(--series-1)" }]} />
        <ChartCard title="Operating cost mix" note="Staff hand-back time dominates; model calls stay under 3%." data={costMix} xKey="month" kind="bar" series={[{ key: "staff", label: "Staff time", color: "var(--series-2)", stack: "a" }, { key: "model", label: "Model calls", color: "var(--series-5)", stack: "a" }, { key: "tools", label: "Tools and fees", color: "var(--series-4)", stack: "a" }]} />
        <ChartCard title="Operating cost per claim worked" data={perClaim} xKey="month" kind="line" series={[{ key: "perClaim", label: "Cost per claim", color: "var(--series-3)" }]} />
      </div>

      <div className="mt-12 grid gap-10 xl:grid-cols-[1.4fr_1fr]">
        <section>
          <SectionRule title="Insurers" action={<Link href="/insurers" className="label hover:text-ink">Scorecards →</Link>} />
          <Sheet className="overflow-x-auto">
            <table className="w-full min-w-[34rem] text-sm">
              <thead>
                <tr className="border-b border-rule">
                  {["Insurer", "Decided", "ClaimRunner", "Manual", "Median days", "Denied / no deal"].map((h, i) => (
                    <th key={h} className={clsx("label px-4 py-3 text-[0.62rem] font-normal", i ? "text-right" : "text-left")}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {insurerRows.map((i) => (
                  <tr key={i.id} className="border-b border-rule last:border-0">
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-2">
                        <span className="size-2.5 rounded-[2px]" style={{ background: i.color }} />
                        {i.name}
                      </span>
                    </td>
                    <td className="num px-4 py-3 text-right">{i.n}</td>
                    <td className="num px-4 py-3 text-right font-semibold">{pct(i.cr)}</td>
                    <td className="num px-4 py-3 text-right text-ink-2">{pct(i.manual)}</td>
                    <td className="num px-4 py-3 text-right">{i.days ?? "—"}</td>
                    <td className="num px-4 py-3 text-right">{i.denied}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Sheet>
        </section>
        <section>
          <SectionRule title="Guardrails fired (all time)" action={<Link href="/audit" className="label hover:text-ink">Audit →</Link>} />
          <Sheet className="divide-y divide-rule">
            {guard
              .sort((a, b) => b.n - a.n)
              .map((g) => (
                <div key={g.action + g.severity} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                  <span className="flex items-center gap-2">
                    <span className={clsx("size-2 rounded-full", g.severity === "block" ? "bg-red" : g.severity === "warn" ? "bg-orange" : "bg-green")} />
                    {g.action}
                  </span>
                  <span className="num font-mono">{g.n}</span>
                </div>
              ))}
          </Sheet>
        </section>
      </div>
    </>
  );
}
