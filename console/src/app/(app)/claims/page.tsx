import Link from "next/link";
import clsx from "clsx";
import { allInsurers, claimCounts, listClaims, type ClaimFilters } from "@/db/queries";
import { requirePermission } from "@/lib/session";
import { Dot, Empty, PageHeader } from "@/components/ui";
import { ClaimTable } from "@/components/claims/claim-table";
import { ClaimFiltersBar } from "@/components/claims/filters";
import { STAGE_LABEL, STATUS_COLOR, twd, pct } from "@/lib/format";
import { getYear } from "@/lib/year";
import { QUARTER_MONTHS, QUARTERS } from "@/lib/period";
import type { ClaimStage } from "@/db/schema";

export const metadata = { title: "Claims" };

const TABS = [
  { key: "all", label: "All claims", color: "var(--ink)" },
  { key: "pending", label: "Pending", color: STATUS_COLOR.pending },
  { key: "in_progress", label: "In progress", color: STATUS_COLOR.in_progress },
  { key: "completed", label: "Completed", color: STATUS_COLOR.completed },
] as const;

const PAGE = 40;
type SP = Record<string, string | undefined>;

export default async function ClaimsPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePermission("claims:view");
  const sp = await searchParams;
  const status = sp.status ?? "all";
  const year = await getYear();
  const quarter = sp.quarter && ["1", "2", "3", "4"].includes(sp.quarter) ? sp.quarter : undefined;
  // A pipeline stage spans years, so the stage view ignores the year.
  const stage = sp.stage && sp.stage in STAGE_LABEL ? (sp.stage as ClaimStage) : undefined;
  const filters: ClaimFilters = { status, q: sp.q, year: stage ? undefined : String(year), quarter: stage ? undefined : quarter, stage, insurer: sp.insurer, cr: sp.cr, outcome: sp.outcome, tier: sp.tier, type: sp.type };
  let rows = listClaims(filters);
  const sort = sp.sort ?? "loss";
  const dir = sp.dir === "asc" ? 1 : -1;
  rows = [...rows].sort((a, b) => {
    const v = (c: (typeof rows)[number]) => (sort === "net" ? c.netClaimable : sort === "paid" ? (c.payoutRatio ?? -1) : sort === "id" ? c.id : c.lossDate);
    const x = v(a), y = v(b);
    return (x < y ? -1 : x > y ? 1 : 0) * dir;
  });
  const counts = claimCounts(filters);
  const page = Math.max(1, Number(sp.page ?? 1));
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const slice = rows.slice((page - 1) * PAGE, page * PAGE);
  const insurers = allInsurers();

  const net = rows.reduce((s, c) => s + c.netClaimable, 0);
  const paid = rows.filter((c) => c.status === "completed");
  const ratio = paid.reduce((s, c) => s + (c.paidAmount ?? 0), 0) / Math.max(1, paid.reduce((s, c) => s + c.netClaimable, 0));
  const crShare = rows.filter((c) => c.usedClaimRunner).length / Math.max(1, rows.length);

  const qs = (over: SP) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...sp, ...over })) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `/claims?${s}` : "/claims";
  };

  return (
    <>
      <PageHeader
        title="Claims"
        color="var(--orange)"
        meta={<span className="label">{stage ? `Stage: ${STAGE_LABEL[stage]}` : quarter ? `${year} · Q${quarter}` : `${year} · full year`}</span>}
        lede="Every loss the company claimed, whether ClaimRunner handled it or staff filed it by hand. Hover a row for the short story; open it for documents, timeline and the negotiation."
      />

      {stage ? (
        <p className="mb-6 flex flex-wrap items-center gap-3 rounded-[4px] border border-rule-strong bg-sheet px-4 py-3 text-sm">
          Showing every claim at <strong>{STAGE_LABEL[stage]}</strong>, from any year.
          <Link href="/claims" className="label ml-auto hover:text-ink">
            Back to {year} →
          </Link>
        </p>
      ) : (
        <nav aria-label="Quarter" className="mb-6 flex flex-wrap items-center gap-2">
          <span className="label mr-2 text-[0.66rem]">Loss in {year}</span>
          {[undefined, ...QUARTERS.map(String)].map((q) => (
            <Link
              key={q ?? "all"}
              href={qs({ quarter: q, page: undefined })}
              aria-current={quarter === q ? "true" : undefined}
              title={q ? QUARTER_MONTHS[Number(q)] : undefined}
              className={clsx(
                "h-9 rounded-[4px] border px-3.5 font-mono text-[0.8rem] leading-9",
                quarter === q ? "border-ink bg-ink font-semibold text-paper" : "border-rule text-ink-2 hover:border-rule-strong hover:text-ink",
              )}
            >
              {q ? `Q${q}` : "Full year"}
            </Link>
          ))}
        </nav>
      )}

      <div role="tablist" aria-label="Claim status" className="flex flex-wrap gap-2">
        {TABS.map((t) => {
          const active = status === t.key;
          const n = t.key === "all" ? counts.all : counts[t.key];
          return (
            <Link
              key={t.key}
              role="tab"
              aria-selected={active}
              href={qs({ status: t.key === "all" ? undefined : t.key, page: undefined })}
              className={clsx(
                "flex h-11 items-center gap-2.5 rounded-[4px] border px-4 text-sm transition-colors",
                active ? "border-rule-strong bg-sheet font-semibold shadow-[var(--shadow-sheet)]" : "border-rule text-ink-2 hover:border-rule-strong hover:text-ink",
              )}
            >
              {t.key !== "all" && <Dot color={t.color} />}
              {t.label}
              <span className="num font-mono text-[0.75rem] text-ink-2">{n}</span>
            </Link>
          );
        })}
      </div>

      <ClaimFiltersBar insurers={insurers.map((i) => ({ id: i.id, name: i.name }))} />

      <div className="mt-6 flex flex-wrap items-baseline gap-x-8 gap-y-2 border-b border-rule pb-3 text-sm text-ink-2">
        <span>
          <span className="num font-semibold text-ink">{rows.length}</span> claims
        </span>
        <span>
          Net claimable <span className="num font-semibold text-ink">{twd(net, { compact: true })}</span>
        </span>
        <span>
          Payout ratio on completed <span className="num font-semibold text-ink">{pct(ratio)}</span>
        </span>
        <span>
          Handled by ClaimRunner <span className="num font-semibold text-ink">{pct(crShare)}</span>
        </span>
      </div>

      {slice.length ? (
        <ClaimTable rows={slice} sort={sort} dir={dir === 1 ? "asc" : "desc"} />
      ) : (
        <div className="mt-8">
          <Empty title="No claims match these filters">Clear a filter or search for a claim ID, shipment, customer or route.</Empty>
        </div>
      )}

      {pages > 1 && (
        <nav aria-label="Pages" className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <span className="text-sm text-ink-2">
            Page {page} of {pages}
          </span>
          <div className="flex gap-2">
            <Link aria-disabled={page <= 1} className={clsx("label rounded-[4px] border border-rule-strong px-3 py-2", page <= 1 && "pointer-events-none opacity-40")} href={qs({ page: String(page - 1) })}>
              ← Newer
            </Link>
            <Link aria-disabled={page >= pages} className={clsx("label rounded-[4px] border border-rule-strong px-3 py-2", page >= pages && "pointer-events-none opacity-40")} href={qs({ page: String(page + 1) })}>
              Older →
            </Link>
          </div>
        </nav>
      )}
    </>
  );
}
