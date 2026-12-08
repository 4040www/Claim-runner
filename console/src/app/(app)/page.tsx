import Link from "next/link";
import clsx from "clsx";
import {
  allClaims,
  allCosts,
  listApprovals,
  openClaims,
  recentActivity,
} from "@/db/queries";
import { requireUser } from "@/lib/session";
import { can } from "@/lib/permissions";
import { getYear } from "@/lib/year";
import {
  CURRENT_QUARTER,
  CURRENT_YEAR,
  hasData,
  inQuarter,
  inYear,
  QUARTER_MONTHS,
  QUARTERS,
} from "@/lib/period";
import { ButtonLink, PageHeader, SectionRule, Sheet } from "@/components/ui";
import { PipelineBoard } from "@/components/claims/pipeline";
import { ago, OUTCOME_COLOR, OUTCOME_LABEL, pct, twd } from "@/lib/format";
import { ArrowUpRightIcon } from "@/components/icons";
import type { Claim, ClaimOutcome } from "@/db/schema";

export const metadata = { title: "Overview" };

const payoutRatio = (xs: Claim[]) => {
  const net = xs.reduce((s, c) => s + c.netClaimable, 0);
  return net ? xs.reduce((s, c) => s + (c.paidAmount ?? 0), 0) / net : null;
};
const decidedIn = (c: Claim) =>
  c.status === "completed" && c.outcome !== "withdrawn";

export default async function OverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>;
}) {
  const { denied } = await searchParams;
  const user = await requireUser();
  const year = await getYear();
  const isCurrent = year === CURRENT_YEAR;
  const claims = allClaims();
  const costs = allCosts();
  const showCost = can(user.role, "costs:view");
  const pending = listApprovals("pending");
  const activity = recentActivity(6);

  const reported = claims.filter((c) => inYear(c.lossDate, year));
  const paidIn = claims.filter((c) => inYear(c.paidDate, year) && c.paidAmount);
  const decided = claims.filter(
    (c) => decidedIn(c) && inYear(c.settledDate ?? c.paidDate, year),
  );
  const open = openClaims();

  const quarters = QUARTERS.map((q) => {
    const rep = claims.filter((c) => inQuarter(c.lossDate, year, q));
    const dec = decided.filter((c) =>
      inQuarter(c.settledDate ?? c.paidDate, year, q),
    );
    const cost = costs.filter((c) => inQuarter(c.month + "-01", year, q));
    return {
      q,
      reported: rep.length,
      cr: rep.filter((c) => c.usedClaimRunner).length,
      recovered: paidIn
        .filter((c) => inQuarter(c.paidDate, year, q))
        .reduce((s, c) => s + (c.paidAmount ?? 0), 0),
      ratio: payoutRatio(dec),
      cost: cost.length
        ? cost.reduce(
            (s, c) =>
              s + c.modelCost + c.staffCost + c.toolsCost + c.paymentFees,
            0,
          )
        : null,
      current: isCurrent && q === CURRENT_QUARTER,
      empty: !hasData(year, q),
    };
  });

  const outcomes = (
    [
      "paid_full",
      "paid_short",
      "no_deal",
      "denied",
      "withdrawn",
    ] as ClaimOutcome[]
  ).map((o) => ({ o, n: reported.filter((c) => c.outcome === o).length }));
  const closed = outcomes.reduce((s, x) => s + x.n, 0);

  return (
    <>
      {denied && (
        <p
          role="alert"
          className="mb-8 rounded-[4px] border border-orange bg-orange-soft px-4 py-3 text-sm"
        >
          Your role doesn&apos;t include that page. Ask an administrator if you
          need access.
        </p>
      )}
      <PageHeader
        title={`${year} overview`}
        color="var(--yellow)"
        meta={
          <span className="label">
            {isCurrent ? `Today is Q${CURRENT_QUARTER}` : "Full year"}
          </span>
        }
        lede={
          <>
            {reported.length} claims were reported in {year},{" "}
            {reported.filter((c) => c.usedClaimRunner).length} of them handled
            by ClaimRunner.{" "}
            {twd(
              paidIn.reduce((s, c) => s + (c.paidAmount ?? 0), 0),
              { compact: true },
            )}{" "}
            landed in the bank at a {pct(payoutRatio(decided))} payout ratio.
          </>
        }
        actions={
          <>
            {pending.length > 0 && (
              <ButtonLink href="/approvals" variant="primary" arrow>
                {pending.length} to sign
              </ButtonLink>
            )}
            <ButtonLink href="/analytics">Compare years</ButtonLink>
          </>
        }
      />

      <SectionRule title={`${year} by quarter`} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {quarters.map((q) =>
          q.empty ? (
            <div
              key={q.q}
              className="flex flex-col gap-4 rounded-[6px] border border-dashed border-rule-strong p-5 text-ink-3"
            >
              <div className="flex items-baseline justify-between">
                <span className="font-sans text-2xl font-bold [font-stretch:80%]">
                  Q{q.q}
                </span>
                <span className="label text-[0.62rem]">
                  {QUARTER_MONTHS[q.q]}
                </span>
              </div>
              <p className="text-sm">Before records began in July 2024.</p>
            </div>
          ) : (
            <Link
              key={q.q}
              href={`/claims?quarter=${q.q}`}
              className={clsx(
                "sheet group flex flex-col gap-4 p-5 transition-colors hover:border-rule-strong",
                q.current && "outline-2 outline-offset-2 outline-yellow",
              )}
            >
              <div className="flex items-baseline justify-between">
                <span className="font-sans text-2xl font-bold [font-stretch:80%]">
                  Q{q.q}
                </span>
                <span className="label text-[0.62rem]">
                  {q.current ? "Current quarter" : QUARTER_MONTHS[q.q]}
                </span>
              </div>
              <div>
                <div className="label text-[0.6rem]">Recovered</div>
                <div className="num mt-1 font-sans text-[1.9rem] leading-none font-bold [font-stretch:80%]">
                  {twd(q.recovered, { compact: true })}
                </div>
              </div>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-rule pt-3 text-sm">
                <div>
                  <dt className="text-[0.75rem] text-ink-2">Claims reported</dt>
                  <dd className="num font-semibold">
                    {q.reported}{" "}
                    <span className="font-normal text-ink-3">
                      · {q.cr} ClaimRunner
                    </span>
                  </dd>
                </div>
                <div>
                  <dt className="text-[0.75rem] text-ink-2">Payout ratio</dt>
                  <dd
                    className={clsx(
                      "num font-semibold",
                      q.ratio != null && q.ratio < 0.7 && "text-red",
                    )}
                  >
                    {pct(q.ratio)}
                  </dd>
                </div>
                {showCost && (
                  <div className="col-span-2">
                    <dt className="text-[0.75rem] text-ink-2">
                      Operating cost
                    </dt>
                    <dd className="num font-semibold">
                      {q.cost == null ? (
                        <span className="font-normal text-ink-3">
                          Before ClaimRunner
                        </span>
                      ) : (
                        twd(q.cost)
                      )}
                    </dd>
                  </div>
                )}
              </dl>
              <span className="label mt-auto flex items-center gap-1 text-[0.6rem] group-hover:text-ink">
                Open Q{q.q} claims <ArrowUpRightIcon size={12} />
              </span>
            </Link>
          ),
        )}
      </div>

      {isCurrent ? (
        <>
          <SectionRule
            title={`Claims in motion · ${open.length} open`}
            className="mt-14"
            action={
              <span className="flex items-center gap-4 text-[0.75rem] text-ink-2">
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-[2px] border border-orange" />{" "}
                  needs a signature
                </span>
                <span>days since detected</span>
              </span>
            }
          />
          <PipelineBoard claims={open} />
        </>
      ) : (
        <>
          <SectionRule
            title={`How ${year}'s claims ended`}
            className="mt-14"
            action={
              <Link
                href="/claims?status=completed"
                className="label hover:text-ink"
              >
                Completed claims →
              </Link>
            }
          />
          <Sheet className="p-5">
            <div
              className="flex h-12 overflow-hidden rounded-[4px]"
              role="img"
              aria-label={outcomes
                .map((x) => `${OUTCOME_LABEL[x.o]} ${x.n}`)
                .join(", ")}
            >
              {outcomes
                .filter((x) => x.n)
                .map((x) => (
                  <div
                    key={x.o}
                    className="border-r-2 border-sheet last:border-r-0"
                    style={{
                      width: `${(x.n / Math.max(1, closed)) * 100}%`,
                      background: OUTCOME_COLOR[x.o],
                    }}
                  />
                ))}
            </div>
            <ul className="mt-4 flex flex-wrap gap-x-8 gap-y-2 text-sm">
              {outcomes.map((x) => (
                <li key={x.o} className="flex items-center gap-2">
                  <span
                    className="size-2.5 rounded-[2px]"
                    style={{ background: OUTCOME_COLOR[x.o] }}
                  />
                  {OUTCOME_LABEL[x.o]}{" "}
                  <span className="num font-semibold">{x.n}</span>
                </li>
              ))}
            </ul>
          </Sheet>
        </>
      )}

      <div className="mt-14 grid gap-10 xl:grid-cols-[1.3fr_1fr]">
        <section className="min-w-0">
          <SectionRule
            title="Waiting for a signature"
            action={
              <Link href="/approvals" className="label hover:text-ink">
                All approvals →
              </Link>
            }
          />
          <Sheet className="divide-y divide-rule">
            {pending.slice(0, 6).map((a) => (
              <Link
                key={a.id}
                href={a.claimId ? `/claims/${a.claimId}` : "/approvals"}
                className="group flex items-center gap-4 px-5 py-4 hover:bg-paper-sunk/60"
              >
                <span className="label w-16 shrink-0">Tier {a.tier}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{a.title}</span>
                  <span className="block truncate text-sm text-ink-2">
                    {a.detail}
                  </span>
                </span>
                <span className="num shrink-0 font-mono text-sm">
                  {twd(a.amount)}
                </span>
                <ArrowUpRightIcon
                  size={16}
                  className="shrink-0 text-ink-3 group-hover:text-ink"
                />
              </Link>
            ))}
            {!pending.length && (
              <p className="px-5 py-6 text-ink-2">Nothing to sign.</p>
            )}
          </Sheet>
        </section>
        <section className="min-w-0">
          <SectionRule
            title="Recent activity"
            action={
              <Link href="/audit" className="label hover:text-ink">
                Audit log →
              </Link>
            }
          />
          <Sheet className="divide-y divide-rule">
            {activity.map((a) => (
              <div
                key={a.id}
                className="grid grid-cols-[1fr_auto] gap-x-4 px-5 py-3"
              >
                <span className="truncate font-mono text-[0.8rem] font-medium">
                  {a.action}
                </span>
                <span className="text-sm text-ink-3">{ago(a.at)}</span>
                <span className="col-span-2 truncate text-sm text-ink-2">
                  {a.actor} · {a.detail}
                </span>
              </div>
            ))}
          </Sheet>
        </section>
      </div>
    </>
  );
}
