import Link from "next/link";
import { allCosts } from "@/db/queries";
import { requirePermission } from "@/lib/session";
import { can } from "@/lib/permissions";
import { ButtonLink, PageHeader, SectionRule, Sheet, Stat } from "@/components/ui";
import { CostForm } from "@/components/cost-form";
import { ChartCard } from "@/components/charts";
import { monthLabel, plain, twd } from "@/lib/format";
import { DownloadIcon } from "@/components/icons";

export const metadata = { title: "Costs" };

const op = (c: { modelCost: number; staffCost: number; toolsCost: number; paymentFees: number }) => c.modelCost + c.staffCost + c.toolsCost + c.paymentFees;
const k = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : `${Math.round(n / 1000)}k`);

export default async function CostsPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const user = await requirePermission("costs:view");
  const { edit } = await searchParams;
  const rows = allCosts();
  const editing = rows.find((r) => r.month === edit);
  const latest = rows.at(-1)!;
  const prevFull = rows.at(-2)!;
  const last12 = rows.slice(-12);
  const years = [...new Set(rows.map((r) => r.month.slice(0, 4)))].reverse();
  const [ly, lm] = latest.month.split("-").map(Number);
  const nextMonth = lm === 12 ? `${ly + 1}-01` : `${ly}-${String(lm + 1).padStart(2, "0")}`;
  const canEdit = can(user.role, "costs:edit");

  return (
    <>
      <PageHeader
        title="Costs"
        color="var(--blue)"
        meta={<span className="label">Recorded every month since March 2025</span>}
        lede="What it costs to run ClaimRunner for this customer: model calls, staff hand-back time, tools and payment fees. Survey fees pass through at cost and are tracked separately."
        actions={
          <ButtonLink href="/costs/export.csv" prefetch={false}>
            <DownloadIcon size={16} /> Export CSV
          </ButtonLink>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label={`${monthLabel(prevFull.month)} operating cost`} value={twd(op(prevFull))} sub={`${prevFull.claimsWorked} claims worked`} />
        <Stat label="Last 12 months" value={twd(last12.reduce((s, r) => s + op(r), 0), { compact: true })} sub={`avg ${twd(last12.reduce((s, r) => s + op(r), 0) / last12.length)} a month`} />
        <Stat label="Model calls, last 12 months" value={twd(last12.reduce((s, r) => s + r.modelCost, 0))} sub="Haiku scan + Sonnet claim work" />
        <Stat label="Survey fees passed through" value={twd(last12.reduce((s, r) => s + r.surveyFees, 0), { compact: true })} sub="Not part of operating cost" />
      </div>

      <div className="mt-8">
        <ChartCard
          title="Operating cost per month"
          data={rows.map((r) => ({ month: monthLabel(r.month, true), staff: r.staffCost, model: r.modelCost, tools: r.toolsCost + r.paymentFees }))}
          xKey="month"
          kind="bar"
          series={[
            { key: "staff", label: "Staff time", color: "var(--series-2)", stack: "a" },
            { key: "model", label: "Model calls", color: "var(--series-5)", stack: "a" },
            { key: "tools", label: "Tools and fees", color: "var(--series-4)", stack: "a" },
          ]}
        />
      </div>

      <div className="mt-12 grid gap-10 2xl:grid-cols-[minmax(0,1fr)_24rem]">
        <section className="min-w-0">
          <SectionRule title="Monthly ledger" />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[64rem] text-sm">
              <thead>
                <tr className="border-b border-rule-strong">
                  {["Month", "Claims", "Haiku in / out", "Sonnet in / out", "Model", "Staff h", "Staff", "Tools", "Fees", "Operating", "Surveys", ""].map((h, i) => (
                    <th key={h + i} className={`label px-2.5 py-3 text-[0.62rem] font-normal ${i === 0 ? "text-left" : "text-right"}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              {years.map((y) => {
                const yr = rows.filter((r) => r.month.startsWith(y)).reverse();
                return (
                  <tbody key={y}>
                    {yr.map((r) => (
                      <tr key={r.month} className={`border-b border-rule ${edit === r.month ? "bg-yellow-soft/60" : ""}`}>
                        <td className="px-2.5 py-2.5 whitespace-nowrap">
                          <span className="font-medium">{monthLabel(r.month)}</span>
                          {r.notes && <div className="max-w-[12rem] truncate text-[0.72rem] text-ink-2" title={r.notes}>{r.notes}</div>}
                        </td>
                        <td className="num px-2.5 py-2.5 text-right">{r.claimsWorked}</td>
                        <td className="num px-2.5 py-2.5 text-right font-mono text-[0.75rem] text-ink-2">{k(r.haikuInput)} / {k(r.haikuOutput)}</td>
                        <td className="num px-2.5 py-2.5 text-right font-mono text-[0.75rem] text-ink-2">{k(r.sonnetInput)} / {k(r.sonnetOutput)}</td>
                        <td className="num px-2.5 py-2.5 text-right font-mono text-[0.78rem]">{plain(r.modelCost)}</td>
                        <td className="num px-2.5 py-2.5 text-right">{r.staffHours}</td>
                        <td className="num px-2.5 py-2.5 text-right font-mono text-[0.78rem]">{plain(r.staffCost)}</td>
                        <td className="num px-2.5 py-2.5 text-right font-mono text-[0.78rem]">{plain(r.toolsCost)}</td>
                        <td className="num px-2.5 py-2.5 text-right font-mono text-[0.78rem]">{plain(r.paymentFees)}</td>
                        <td className="num px-2.5 py-2.5 text-right font-mono text-[0.8rem] font-semibold">{plain(op(r))}</td>
                        <td className="num px-2.5 py-2.5 text-right font-mono text-[0.78rem] text-ink-2">{plain(r.surveyFees)}</td>
                        <td className="px-2.5 py-2.5 text-right">
                          {canEdit && (
                            <Link href={`/costs?edit=${r.month}#cost-form`} className="label text-[0.62rem] hover:text-ink">
                              Edit
                            </Link>
                          )}
                        </td>
                      </tr>
                    ))}
                    <tr className="border-b border-rule-strong bg-paper-sunk/60">
                      <td className="label px-2.5 py-2.5 text-[0.64rem] text-ink">{y} total</td>
                      <td className="num px-2.5 py-2.5 text-right font-semibold">{yr.reduce((s, r) => s + r.claimsWorked, 0)}</td>
                      <td colSpan={2} />
                      <td className="num px-2.5 py-2.5 text-right font-mono text-[0.78rem] font-semibold">{plain(yr.reduce((s, r) => s + r.modelCost, 0))}</td>
                      <td className="num px-2.5 py-2.5 text-right font-semibold">{yr.reduce((s, r) => s + r.staffHours, 0)}</td>
                      <td className="num px-2.5 py-2.5 text-right font-mono text-[0.78rem] font-semibold">{plain(yr.reduce((s, r) => s + r.staffCost, 0))}</td>
                      <td className="num px-2.5 py-2.5 text-right font-mono text-[0.78rem] font-semibold">{plain(yr.reduce((s, r) => s + r.toolsCost, 0))}</td>
                      <td className="num px-2.5 py-2.5 text-right font-mono text-[0.78rem] font-semibold">{plain(yr.reduce((s, r) => s + r.paymentFees, 0))}</td>
                      <td className="num px-2.5 py-2.5 text-right font-mono text-[0.8rem] font-bold">{plain(yr.reduce((s, r) => s + op(r), 0))}</td>
                      <td className="num px-2.5 py-2.5 text-right font-mono text-[0.78rem] font-semibold">{plain(yr.reduce((s, r) => s + r.surveyFees, 0))}</td>
                      <td />
                    </tr>
                  </tbody>
                );
              })}
            </table>
          </div>
          <p className="mt-3 text-[0.8rem] text-ink-2">All amounts in TWD. Token counts in thousands (k) or millions (M).</p>
        </section>

        <aside id="cost-form" className="min-w-0 scroll-mt-8">
          <SectionRule title={editing ? `Edit ${monthLabel(editing.month)}` : "Record a month"} action={editing ? <Link href="/costs" className="label hover:text-ink">New</Link> : undefined} />
          <Sheet className="p-5">
            {canEdit ? (
              <CostForm initial={editing} nextMonth={nextMonth} />
            ) : (
              <p className="font-serif text-ink-2">Finance and the risk manager record costs. Your role can read the ledger.</p>
            )}
          </Sheet>
        </aside>
      </div>
    </>
  );
}
