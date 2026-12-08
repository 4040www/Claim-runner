import Link from "next/link";
import { allCosts } from "@/db/queries";
import { requirePermission } from "@/lib/session";
import { can } from "@/lib/permissions";
import {
  ButtonLink,
  Empty,
  PageHeader,
  SectionRule,
  Sheet,
  Stat,
} from "@/components/ui";
import { getYear } from "@/lib/year";
import { inYear, quarterOf, QUARTER_MONTHS, QUARTERS } from "@/lib/period";
import type { MonthlyCost } from "@/db/schema";
import { CostForm } from "@/components/cost-form";
import { ChartCard } from "@/components/charts";
import { monthLabel, plain, twd } from "@/lib/format";
import { DownloadIcon } from "@/components/icons";

export const metadata = { title: "Costs" };

const op = (c: {
  modelCost: number;
  staffCost: number;
  toolsCost: number;
  paymentFees: number;
}) => c.modelCost + c.staffCost + c.toolsCost + c.paymentFees;
const k = (n: number) =>
  n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : `${Math.round(n / 1000)}k`;

export default async function CostsPage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string }>;
}) {
  const user = await requirePermission("costs:view");
  const { edit } = await searchParams;
  const all = allCosts();
  const year = await getYear();
  const rows = all.filter((r) => inYear(r.month, year));
  const editing = all.find((r) => r.month === edit);
  const latest = all.at(-1)!;
  const [ly, lm] = latest.month.split("-").map(Number);
  const nextMonth =
    lm === 12 ? `${ly + 1}-01` : `${ly}-${String(lm + 1).padStart(2, "0")}`;
  const total = rows.reduce((s, r) => s + op(r), 0);
  const worked = rows.reduce((s, r) => s + r.claimsWorked, 0);
  const byQuarter = QUARTERS.map((q) => {
    const xs = rows.filter((r) => quarterOf(r.month + "-01") === q);
    return {
      q,
      rows: xs,
      total: xs.reduce((s, r) => s + op(r), 0),
      worked: xs.reduce((s, r) => s + r.claimsWorked, 0),
    };
  });
  const canEdit = can(user.role, "costs:edit");

  return (
    <>
      <PageHeader
        title="Costs"
        color="var(--blue)"
        meta={
          <span className="label">Recorded every month since March 2025</span>
        }
        lede="What it costs to run ClaimRunner for this customer: model calls, staff hand-back time, tools and payment fees. Survey fees pass through at cost and are tracked separately."
        actions={
          <ButtonLink href="/costs/export.csv" prefetch={false}>
            <DownloadIcon size={16} /> Export CSV
          </ButtonLink>
        }
      />

      {rows.length ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat
              label={`${year} operating cost`}
              value={twd(total, { compact: true })}
              sub={`${rows.length} months recorded · avg ${twd(total / rows.length)}`}
            />
            <Stat
              label="Cost per claim worked"
              value={twd(worked ? total / worked : 0)}
              sub={`${worked} claims worked`}
            />
            <Stat
              label="Model calls"
              value={twd(rows.reduce((s, r) => s + r.modelCost, 0))}
              sub="Haiku scan + Sonnet claim work"
            />
            <Stat
              label="Survey fees passed through"
              value={twd(
                rows.reduce((s, r) => s + r.surveyFees, 0),
                { compact: true },
              )}
              sub="Not part of operating cost"
            />
          </div>

          <SectionRule title={`${year} by quarter`} className="mt-12" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {byQuarter.map((q) => (
              <div key={q.q} className="sheet p-5">
                <div className="flex items-baseline justify-between">
                  <span className="font-sans text-2xl font-bold [font-stretch:80%]">
                    Q{q.q}
                  </span>
                  <span className="label text-[0.62rem]">
                    {QUARTER_MONTHS[q.q]}
                  </span>
                </div>
                {q.rows.length ? (
                  <>
                    <div className="num mt-3 font-sans text-[1.7rem] leading-none font-bold [font-stretch:80%]">
                      {twd(q.total)}
                    </div>
                    <p className="mt-2 text-sm text-ink-2">
                      {q.worked} claims ·{" "}
                      {twd(q.worked ? q.total / q.worked : 0)} each
                    </p>
                  </>
                ) : (
                  <p className="mt-3 text-sm text-ink-3">No months recorded</p>
                )}
              </div>
            ))}
          </div>

          <div className="mt-8">
            <ChartCard
              title={`Operating cost per month, ${year}`}
              data={rows.map((r) => ({
                month: monthLabel(r.month, true),
                staff: r.staffCost,
                model: r.modelCost,
                tools: r.toolsCost + r.paymentFees,
              }))}
              xKey="month"
              kind="bar"
              series={[
                {
                  key: "staff",
                  label: "Staff time",
                  color: "var(--series-2)",
                  stack: "a",
                },
                {
                  key: "model",
                  label: "Model calls",
                  color: "var(--series-5)",
                  stack: "a",
                },
                {
                  key: "tools",
                  label: "Tools and fees",
                  color: "var(--series-4)",
                  stack: "a",
                },
              ]}
            />
          </div>
        </>
      ) : (
        <Empty title={`No costs recorded for ${year}`}>
          ClaimRunner started on 1 March 2025, so the ledger begins then. Pick
          2025 or 2026 at the top.
        </Empty>
      )}

      <div className="mt-12 grid gap-10 2xl:grid-cols-[minmax(0,1fr)_24rem]">
        <section className="min-w-0">
          {rows.length > 0 && (
            <>
              <SectionRule title={`${year} ledger`} />
              <div className="overflow-x-auto">
                <table className="w-full min-w-[64rem] text-sm">
                  <thead>
                    <tr className="border-b border-rule-strong">
                      {[
                        "Month",
                        "Claims",
                        "Haiku in / out",
                        "Sonnet in / out",
                        "Model",
                        "Staff h",
                        "Staff",
                        "Tools",
                        "Fees",
                        "Operating",
                        "Surveys",
                        "",
                      ].map((h, i) => (
                        <th
                          key={h + i}
                          className={`label px-2.5 py-3 text-[0.62rem] font-normal ${i === 0 ? "text-left" : "text-right"}`}
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  {byQuarter
                    .filter((q) => q.rows.length)
                    .map((q) => (
                      <tbody key={q.q}>
                        {q.rows.map((r) => (
                          <LedgerRow
                            key={r.month}
                            r={r}
                            highlight={edit === r.month}
                            canEdit={canEdit}
                          />
                        ))}
                        <TotalRow label={`Q${q.q} total`} rows={q.rows} />
                      </tbody>
                    ))}
                  {rows.length > 0 && (
                    <tbody>
                      <TotalRow label={`${year} total`} rows={rows} strong />
                    </tbody>
                  )}
                </table>
              </div>
              <p className="mt-3 text-[0.8rem] text-ink-2">
                All amounts in TWD. Token counts in thousands (k) or millions
                (M).
              </p>
            </>
          )}
        </section>

        <aside id="cost-form" className="min-w-0 scroll-mt-8">
          <SectionRule
            title={
              editing ? `Edit ${monthLabel(editing.month)}` : "Record a month"
            }
            action={
              editing ? (
                <Link href="/costs" className="label hover:text-ink">
                  New
                </Link>
              ) : undefined
            }
          />
          <Sheet className="p-5">
            {canEdit ? (
              <CostForm initial={editing} nextMonth={nextMonth} />
            ) : (
              <p className="font-serif text-ink-2">
                Finance and the risk manager record costs. Your role can read
                the ledger.
              </p>
            )}
          </Sheet>
        </aside>
      </div>
    </>
  );
}

function LedgerRow({
  r,
  highlight,
  canEdit,
}: {
  r: MonthlyCost;
  highlight: boolean;
  canEdit: boolean;
}) {
  return (
    <tr
      className={`border-b border-rule ${highlight ? "bg-yellow-soft/60" : ""}`}
    >
      <td className="px-2.5 py-2.5 whitespace-nowrap">
        <span className="font-medium">{monthLabel(r.month)}</span>
        {r.notes && (
          <div
            className="max-w-[12rem] truncate text-[0.72rem] text-ink-2"
            title={r.notes}
          >
            {r.notes}
          </div>
        )}
      </td>
      <td className="num px-2.5 py-2.5 text-right">{r.claimsWorked}</td>
      <td className="num px-2.5 py-2.5 text-right font-mono text-[0.75rem] text-ink-2">
        {k(r.haikuInput)} / {k(r.haikuOutput)}
      </td>
      <td className="num px-2.5 py-2.5 text-right font-mono text-[0.75rem] text-ink-2">
        {k(r.sonnetInput)} / {k(r.sonnetOutput)}
      </td>
      <td className="num px-2.5 py-2.5 text-right font-mono text-[0.78rem]">
        {plain(r.modelCost)}
      </td>
      <td className="num px-2.5 py-2.5 text-right">{r.staffHours}</td>
      <td className="num px-2.5 py-2.5 text-right font-mono text-[0.78rem]">
        {plain(r.staffCost)}
      </td>
      <td className="num px-2.5 py-2.5 text-right font-mono text-[0.78rem]">
        {plain(r.toolsCost)}
      </td>
      <td className="num px-2.5 py-2.5 text-right font-mono text-[0.78rem]">
        {plain(r.paymentFees)}
      </td>
      <td className="num px-2.5 py-2.5 text-right font-mono text-[0.8rem] font-semibold">
        {plain(op(r))}
      </td>
      <td className="num px-2.5 py-2.5 text-right font-mono text-[0.78rem] text-ink-2">
        {plain(r.surveyFees)}
      </td>
      <td className="px-2.5 py-2.5 text-right">
        {canEdit && (
          <Link
            href={`/costs?edit=${r.month}#cost-form`}
            className="label text-[0.62rem] hover:text-ink"
          >
            Edit
          </Link>
        )}
      </td>
    </tr>
  );
}

function TotalRow({
  label,
  rows,
  strong,
}: {
  label: string;
  rows: MonthlyCost[];
  strong?: boolean;
}) {
  const sum = (f: (r: MonthlyCost) => number) =>
    rows.reduce((s, r) => s + f(r), 0);
  const cell =
    "num px-2.5 py-2.5 text-right font-mono text-[0.78rem] font-semibold";
  return (
    <tr
      className={
        strong
          ? "border-y-2 border-rule-strong bg-paper-sunk"
          : "border-b border-rule-strong bg-paper-sunk/50"
      }
    >
      <td className="label px-2.5 py-2.5 text-[0.64rem] text-ink">{label}</td>
      <td className="num px-2.5 py-2.5 text-right font-semibold">
        {sum((r) => r.claimsWorked)}
      </td>
      <td colSpan={2} />
      <td className={cell}>{plain(sum((r) => r.modelCost))}</td>
      <td className="num px-2.5 py-2.5 text-right font-semibold">
        {sum((r) => r.staffHours)}
      </td>
      <td className={cell}>{plain(sum((r) => r.staffCost))}</td>
      <td className={cell}>{plain(sum((r) => r.toolsCost))}</td>
      <td className={cell}>{plain(sum((r) => r.paymentFees))}</td>
      <td className={`${cell} ${strong ? "font-bold" : ""}`}>
        {plain(sum(op))}
      </td>
      <td className={cell}>{plain(sum((r) => r.surveyFees))}</td>
      <td />
    </tr>
  );
}
