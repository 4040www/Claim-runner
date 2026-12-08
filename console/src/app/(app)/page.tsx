import Link from "next/link";
import { allClaims, allInvoices, getSystemState, listApprovals, recentActivity, recentScans } from "@/db/queries";
import { requireUser } from "@/lib/session";
import { can } from "@/lib/permissions";
import { Bars, ButtonLink, Dot, PageHeader, SectionRule, Sheet, Stat } from "@/components/ui";
import { ago, date, pct, STAGE_LABEL, STATUS_COLOR, STATUS_LABEL, TODAY, twd } from "@/lib/format";
import { ArrowUpRightIcon } from "@/components/icons";
import type { ClaimStatus } from "@/db/schema";

export const metadata = { title: "Overview" };

export default async function OverviewPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const { denied } = await searchParams;
  const user = await requireUser();
  const claims = allClaims();
  const state = await getSystemState();
  const pending = listApprovals("pending");
  const activity = recentActivity(7);
  const scans = recentScans(1);
  const invoices = allInvoices();

  const byStatus = (s: ClaimStatus) => claims.filter((c) => c.status === s);
  const open = claims.filter((c) => c.status !== "completed");
  const last12 = claims.filter((c) => c.paidDate && c.paidDate >= "2025-12-01");
  const recovered12 = last12.reduce((s, c) => s + (c.paidAmount ?? 0), 0);

  const months: string[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(2026, 11 - i, 1));
    months.push(d.toISOString().slice(0, 7));
  }
  const recoveredByMonth = months.map((m) => claims.filter((c) => c.paidDate?.startsWith(m)).reduce((s, c) => s + (c.paidAmount ?? 0), 0));

  const paidCR = claims.filter((c) => c.status === "completed" && c.usedClaimRunner && c.outcome !== "withdrawn");
  const paidManual = claims.filter((c) => c.status === "completed" && !c.usedClaimRunner && c.outcome !== "withdrawn");
  const ratio = (xs: typeof claims) => xs.reduce((s, c) => s + (c.paidAmount ?? 0), 0) / Math.max(1, xs.reduce((s, c) => s + c.netClaimable, 0));
  const negotiating = claims.filter((c) => c.stage === "negotiating" || c.stage === "awaiting_signature");
  const lastInvoice = invoices.at(-2);

  const hour = 9;
  const greeting = hour < 12 ? "Good morning" : "Good afternoon";

  return (
    <>
      {denied && (
        <p role="alert" className="mb-8 rounded-[4px] border border-orange bg-orange-soft px-4 py-3 text-sm">
          Your role doesn&apos;t include that page. Ask an administrator if you need access.
        </p>
      )}
      <PageHeader
        title="Overview"
        color="var(--yellow)"
        meta={<span className="label">Tuesday {date(TODAY)}</span>}
        lede={
          <>
            {greeting}, {user.name.split(" ")[0]}. {open.length} claims are open, {pending.length} need a signature, and the last nightly scan ran{" "}
            {scans[0] ? ago(scans[0].at) : "never"}.
          </>
        }
        actions={
          <>
            <ButtonLink href="/approvals" variant="primary" arrow>
              Review approvals
            </ButtonLink>
            <ButtonLink href="/claims?status=pending">Pending claims</ButtonLink>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Open claims" value={open.length} sub={`${byStatus("pending").length} pending · ${byStatus("in_progress").length} in progress`} />
        <Stat label="Recovered, last 12 months" value={twd(recovered12, { compact: true })} sub={`${last12.length} payouts landed`}>
          <Bars values={recoveredByMonth} label="Recovered per month, last 12 months" />
        </Stat>
        <Stat
          label="Payout ratio"
          value={pct(ratio(paidCR))}
          sub={
            <>
              with ClaimRunner · manual <span className="num font-semibold text-ink">{pct(ratio(paidManual))}</span> · baseline 70%
            </>
          }
        />
        {can(user.role, "billing:view") ? (
        <Stat label="Last invoice" value={twd(lastInvoice?.total ?? 0, { compact: true })} sub={lastInvoice ? `${lastInvoice.month} · ${twd(lastInvoice.outcomeShare)} outcome share` : "—"} />
        ) : (
          <Stat label="Being negotiated" value={negotiating.length} sub="Settlement Agent sessions open" />
        )}
      </div>

      <div className="mt-12 grid gap-10 xl:grid-cols-[1.45fr_1fr]">
        <div className="min-w-0">
          <SectionRule title="Waiting for a signature" action={<Link href="/approvals" className="label hover:text-ink">All approvals →</Link>} />
          <Sheet className="divide-y divide-rule">
            {pending.slice(0, 6).map((a) => (
              <Link key={a.id} href={a.claimId ? `/claims/${a.claimId}` : "/approvals"} className="group flex items-center gap-4 px-5 py-4 hover:bg-paper-sunk/60">
                <span className="label w-16 shrink-0">Tier {a.tier}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{a.title}</span>
                  <span className="block truncate text-sm text-ink-2">{a.detail}</span>
                </span>
                <span className="num shrink-0 font-mono text-sm">{twd(a.amount)}</span>
                <ArrowUpRightIcon size={16} className="shrink-0 text-ink-3 group-hover:text-ink" />
              </Link>
            ))}
          </Sheet>

          <SectionRule title="Claims by status" className="mt-12" action={<Link href="/claims" className="label hover:text-ink">Open claims list →</Link>} />
          <div className="grid gap-4 md:grid-cols-3">
            {(["pending", "in_progress", "completed"] as ClaimStatus[]).map((s) => {
              const rows = byStatus(s);
              const sample = rows.sort((a, b) => b.lossDate.localeCompare(a.lossDate)).slice(0, 4);
              return (
                <Sheet key={s} className="flex flex-col p-5">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 font-semibold">
                      <Dot color={STATUS_COLOR[s]} /> {STATUS_LABEL[s]}
                    </span>
                    <span className="num font-sans text-2xl font-bold [font-stretch:80%]">{rows.length}</span>
                  </div>
                  <ul className="mt-4 flex-1 divide-y divide-rule text-sm">
                    {sample.map((c) => (
                      <li key={c.id}>
                        <Link href={`/claims/${c.id}`} className="flex items-baseline justify-between gap-3 py-2 hover:text-ink">
                          <span className="truncate">
                            <span className="font-mono text-[0.78rem]">{c.id}</span> <span className="text-ink-2">{STAGE_LABEL[c.stage]}</span>
                          </span>
                          <span className="num shrink-0 font-mono text-[0.78rem] text-ink-2">{twd(c.netClaimable, { compact: true })}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <Link href={`/claims?status=${s}`} className="label mt-4 hover:text-ink">
                    View {rows.length} →
                  </Link>
                </Sheet>
              );
            })}
          </div>
        </div>

        <div className="min-w-0">
          <SectionRule title="Agents and checks" />
          <Sheet className="p-5">
            <p className="font-serif text-ink-2">{state.frozen ? "Frozen. Nothing moves until the risk manager resumes." : "All systems go."}</p>
            <ul className="mt-3 divide-y divide-rule">
              {[
                ["ClaimRunner", state.frozen ? "Frozen" : "Running", state.frozen ? "var(--red)" : "var(--green)", "Nightly scan, documents, filing packages"],
                ["Settlement Agent", state.frozen ? "Frozen" : `${negotiating.length} sessions`, state.frozen ? "var(--red)" : "var(--blue)", "Negotiates inside a signed brief"],
                ["Settlement Check", "Enforcing", "var(--green)", "Walk-away, ceiling, concession, evidence"],
                ["Payment control", "TWD 10,000 limit", "var(--green)", "Survey fees by virtual card"],
              ].map(([name, st, color, note]) => (
                <li key={name} className="flex items-center gap-3 py-3">
                  <Dot color={color} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{name}</span>
                    <span className="block text-sm text-ink-2">{note}</span>
                  </span>
                  <span className="text-sm font-medium" style={{ color }}>
                    {st}
                  </span>
                </li>
              ))}
            </ul>
          </Sheet>

          <SectionRule title="Recent activity" className="mt-10" action={<Link href="/audit" className="label hover:text-ink">Audit log →</Link>} />
          <Sheet className="divide-y divide-rule">
            {activity.map((a) => (
              <div key={a.id} className="grid grid-cols-[1fr_auto] gap-x-4 px-5 py-3">
                <span className="truncate font-mono text-[0.8rem] font-medium">{a.action}</span>
                <span className="text-sm text-ink-3">{ago(a.at)}</span>
                <span className="col-span-2 truncate text-sm text-ink-2">
                  {a.actor} · {a.detail}
                </span>
              </div>
            ))}
          </Sheet>
        </div>
      </div>
    </>
  );
}
