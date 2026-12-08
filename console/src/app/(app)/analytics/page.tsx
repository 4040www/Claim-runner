import Link from "next/link";
import clsx from "clsx";
import { allClaims, allCosts, allInsurers, allInvoices, guardrailCounts } from "@/db/queries";
import { requirePermission } from "@/lib/session";
import { PageHeader, SectionRule, Sheet } from "@/components/ui";
import { ChartCard, type Series } from "@/components/charts";
import { pct, twd } from "@/lib/format";
import { hasData, inQuarter, inYear, QUARTERS, YEAR_COLOR, YEAR_SPAN, YEARS } from "@/lib/period";
import type { Claim, MonthlyCost } from "@/db/schema";

export const metadata = { title: "Analytics" };

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};
const ratio = (xs: Claim[]) => {
  const net = xs.reduce((s, c) => s + c.netClaimable, 0);
  return net ? xs.reduce((s, c) => s + (c.paidAmount ?? 0), 0) / net : null;
};
const op = (xs: MonthlyCost[]) => xs.reduce((s, c) => s + c.modelCost + c.staffCost + c.toolsCost + c.paymentFees, 0);
const decidedAt = (c: Claim) => c.settledDate ?? c.paidDate;

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ years?: string }> }) {
  await requirePermission("analytics:view");
  const sp = await searchParams;
  const picked = (sp.years ?? YEARS.join(","))
    .split(",")
    .map(Number)
    .filter((y) => (YEARS as readonly number[]).includes(y));
  const years: number[] = picked.length ? YEARS.filter((y) => picked.includes(y)) : [...YEARS];

  const claims = allClaims();
  const costs = allCosts();
  const invoices = allInvoices();
  const insurers = allInsurers();
  const guard = guardrailCounts();
  const decided = claims.filter((c) => c.status === "completed" && c.outcome !== "withdrawn");

  const summary = years.map((y) => {
    const reported = claims.filter((c) => inYear(c.lossDate, y));
    const dec = decided.filter((c) => inYear(decidedAt(c), y));
    const cost = costs.filter((c) => inYear(c.month, y));
    const inv = invoices.filter((i) => inYear(i.month, y));
    const revenue = inv.reduce((s, i) => s + i.total, 0);
    const opCost = op(cost);
    const worked = cost.reduce((s, c) => s + c.claimsWorked, 0);
    return {
      y,
      reported: reported.length,
      crShare: reported.length ? reported.filter((c) => c.usedClaimRunner).length / reported.length : null,
      recovered: claims.filter((c) => inYear(c.paidDate, y)).reduce((s, c) => s + (c.paidAmount ?? 0), 0),
      ratio: ratio(dec),
      crRatio: ratio(dec.filter((c) => c.usedClaimRunner)),
      manualRatio: ratio(dec.filter((c) => !c.usedClaimRunner)),
      days: median(dec.filter((c) => c.daysToSettle).map((c) => c.daysToSettle!)),
      revenue: inv.length ? revenue : null,
      opCost: cost.length ? opCost : null,
      margin: inv.length && revenue ? (revenue - opCost) / revenue : null,
      perClaim: worked ? opCost / worked : null,
    };
  });

  /** One row per quarter, one column per year, so the years sit side by side. */
  const byQuarter = (f: (y: number, q: number) => number | null) =>
    QUARTERS.map((q) => Object.fromEntries([["q", `Q${q}`], ...years.map((y) => [String(y), hasData(y, q) ? f(y, q) : null])]));
  const series: Series[] = years.map((y) => ({ key: String(y), label: String(y), color: YEAR_COLOR[y] }));

  const reportedQ = byQuarter((y, q) => claims.filter((c) => inQuarter(c.lossDate, y, q)).length);
  const recoveredQ = byQuarter((y, q) => claims.filter((c) => inQuarter(c.paidDate, y, q)).reduce((s, c) => s + (c.paidAmount ?? 0), 0));
  const ratioQ = byQuarter((y, q) => ratio(decided.filter((c) => inQuarter(decidedAt(c), y, q))));
  const daysQ = byQuarter((y, q) => median(decided.filter((c) => c.daysToSettle && inQuarter(decidedAt(c), y, q)).map((c) => c.daysToSettle!)));
  const costQ = byQuarter((y, q) => {
    const xs = costs.filter((c) => inQuarter(c.month + "-01", y, q));
    return xs.length ? op(xs) : null;
  });
  const revenueQ = byQuarter((y, q) => {
    const xs = invoices.filter((i) => inQuarter(i.month + "-01", y, q));
    return xs.length ? xs.reduce((s, i) => s + i.total, 0) : null;
  });
  const crVsManual = summary.map((s) => ({ year: String(s.y), cr: s.crRatio, manual: s.manualRatio }));

  const scoped = decided.filter((c) => years.some((y) => inYear(decidedAt(c), y)));
  const insurerRows = insurers.map((i) => {
    const xs = scoped.filter((c) => c.insurerId === i.id);
    return {
      ...i,
      n: xs.length,
      cr: ratio(xs.filter((c) => c.usedClaimRunner)),
      manual: ratio(xs.filter((c) => !c.usedClaimRunner)),
      days: median(xs.filter((c) => c.daysToSettle).map((c) => c.daysToSettle!)),
      denied: xs.filter((c) => c.outcome === "denied" || c.outcome === "no_deal").length,
    };
  });

  const toggle = (y: number) => {
    const next = years.includes(y) ? years.filter((x) => x !== y) : [...years, y].sort();
    return next.length === YEARS.length ? "/analytics" : `/analytics?years=${next.join(",")}`;
  };

  type Row = (typeof summary)[number];
  const COLS: { label: string; get: (s: Row) => string; delta?: (s: Row) => number | null; good?: "up" | "down" }[] = [
    { label: "Claims reported", get: (s) => String(s.reported) },
    { label: "Handled by ClaimRunner", get: (s) => pct(s.crShare) },
    { label: "Recovered", get: (s) => twd(s.recovered, { compact: true }), delta: (s) => s.recovered, good: "up" },
    { label: "Payout ratio", get: (s) => pct(s.ratio), delta: (s) => s.ratio, good: "up" },
    { label: "Median days to settle", get: (s) => (s.days == null ? "—" : `${s.days} d`), delta: (s) => s.days, good: "down" },
    { label: "Bills to customer", get: (s) => (s.revenue == null ? "—" : twd(s.revenue, { compact: true })) },
    { label: "Operating cost", get: (s) => (s.opCost == null ? "—" : twd(s.opCost, { compact: true })) },
    { label: "Margin", get: (s) => pct(s.margin) },
    { label: "Cost per claim", get: (s) => (s.perClaim == null ? "—" : twd(s.perClaim)) },
  ];

  return (
    <>
      <PageHeader
        title="Analytics"
        color="var(--purple)"
        meta={<span className="label">Year against year, quarter by quarter</span>}
        lede="Is ClaimRunner earning its keep? Each year sits beside the others by quarter. ClaimRunner started on 1 March 2025; 2024 is the manual baseline, so it has no bills or running costs."
      />

      <nav aria-label="Years to compare" className="mb-10 flex flex-wrap items-center gap-2">
        <span className="label mr-2 text-[0.66rem]">Compare</span>
        {YEARS.map((y) => {
          const on = years.includes(y);
          const last = on && years.length === 1;
          return (
            <Link
              key={y}
              href={last ? "/analytics" : toggle(y)}
              aria-pressed={on}
              aria-disabled={last}
              title={last ? "Keep at least one year" : on ? `Remove ${y}` : `Add ${y}`}
              className={clsx(
                "flex h-10 items-center gap-2.5 rounded-[4px] border px-4 font-mono text-[0.85rem]",
                on ? "border-rule-strong bg-sheet font-semibold" : "border-rule text-ink-3 hover:text-ink",
                last && "pointer-events-none",
              )}
            >
              <span aria-hidden className={clsx("size-3 rounded-[2px] border", on ? "border-transparent" : "border-rule-strong")} style={on ? { background: YEAR_COLOR[y] } : undefined} />
              {y}
              {YEAR_SPAN[y] && <span className="font-sans text-[0.72rem] font-normal text-ink-2">{YEAR_SPAN[y]}</span>}
            </Link>
          );
        })}
      </nav>

      <SectionRule title="Years side by side" />
      <Sheet className="overflow-x-auto">
        <table className="w-full min-w-[48rem] text-sm">
          <thead>
            <tr className="border-b border-rule-strong">
              <th className="label px-4 py-3 text-left text-[0.62rem] font-normal">Measure</th>
              {summary.map((s) => (
                <th key={s.y} className="px-4 py-3 text-right">
                  <span className="inline-flex items-center gap-2 font-mono text-[0.85rem] font-semibold">
                    <span aria-hidden className="size-2.5 rounded-[2px]" style={{ background: YEAR_COLOR[s.y] }} />
                    {s.y}
                  </span>
                  {YEAR_SPAN[s.y] && <span className="block font-sans text-[0.7rem] font-normal text-ink-2">{YEAR_SPAN[s.y]}</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {COLS.map((c) => (
              <tr key={c.label} className="border-b border-rule last:border-0">
                <th scope="row" className="px-4 py-3 text-left font-normal text-ink-2">
                  {c.label}
                </th>
                {summary.map((s, i) => {
                  const prev = summary[i - 1];
                  const a = c.delta && prev ? c.delta(prev) : null;
                  const b = c.delta ? c.delta(s) : null;
                  const change = a && b != null ? (b - a) / a : null;
                  const better = change == null ? null : c.good === "down" ? change < 0 : change > 0;
                  return (
                    <td key={s.y} className="num px-4 py-3 text-right">
                      <span className="font-semibold">{c.get(s)}</span>
                      {change != null && Math.abs(change) >= 0.005 && (
                        <span className={clsx("ml-2 font-mono text-[0.72rem]", better ? "text-green" : "text-red")}>
                          {change > 0 ? "▲" : "▼"} {pct(Math.abs(change))}
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </Sheet>
      <p className="mt-2 text-[0.8rem] text-ink-2">Arrows compare with the year to the left. 2024 holds six months, so compare its quarters, not its totals.</p>

      <SectionRule title="Recovery by quarter" className="mt-12" />
      <div className="grid gap-5 xl:grid-cols-2">
        <ChartCard title="Recovered" note="Payouts that landed in the bank, by quarter." data={recoveredQ} xKey="q" kind="bar" series={series} />
        <ChartCard title="Payout ratio" note="Paid ÷ net claimable on decided claims. Denied and no-deal count as zero." data={ratioQ} xKey="q" kind="line" fmt="pct" reference={{ value: 0.7, label: "BASELINE 70%" }} series={series} />
        <ChartCard title="Claims reported" note="By loss date. Q3 is typhoon season; Q1 holds Lunar New Year." data={reportedQ} xKey="q" kind="bar" fmt="count" series={series} />
        <ChartCard title="Median days from filing to payout" data={daysQ} xKey="q" kind="line" fmt="days" series={series} />
      </div>

      <SectionRule title="Money by quarter" className="mt-12" />
      <div className="grid gap-5 xl:grid-cols-2">
        <ChartCard title="Operating cost" note="Model calls, staff hand-back time, tools and payment fees. Survey fees pass through and are left out." data={costQ} xKey="q" kind="bar" series={series} />
        <ChartCard title="Bills to the customer" note="Subscription, overage and the 25% outcome share, after caps." data={revenueQ} xKey="q" kind="bar" series={series} />
      </div>

      <SectionRule title="ClaimRunner against manual" className="mt-12" />
      <ChartCard
        title="Payout ratio by year"
        note="Same years, claims split by who handled them."
        data={crVsManual}
        xKey="year"
        kind="bar"
        fmt="pct"
        reference={{ value: 0.7, label: "BASELINE 70%" }}
        series={[
          { key: "cr", label: "ClaimRunner", color: "var(--series-1)" },
          { key: "manual", label: "Manual", color: "var(--series-2)" },
        ]}
      />

      <div className="mt-12 grid gap-10 xl:grid-cols-[1.4fr_1fr]">
        <section>
          <SectionRule title={`Insurers · ${years.join(", ")}`} action={<Link href="/insurers" className="label hover:text-ink">Scorecards →</Link>} />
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
