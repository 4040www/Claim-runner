"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import clsx from "clsx";
import type { ClaimListItem } from "@/db/queries";
import { ClaimRunnerBadge, Dot, OutcomeTag, StatusTag } from "@/components/ui";
import { date, pct, STAGE_LABEL, STATUS_COLOR, twd } from "@/lib/format";
import { MessagesSquareIcon, CircleAlertIcon, ArrowRightIcon, EyeIcon } from "@/components/icons";

type Hover = { row: ClaimListItem; top: number; left: number; above: boolean };

export function ClaimTable({ rows, sort, dir }: { rows: ClaimListItem[]; sort: string; dir: "asc" | "desc" }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [hover, setHover] = useState<Hover | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback((row: ClaimListItem, el: HTMLElement) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const r = el.getBoundingClientRect();
      const above = r.bottom + 300 > window.innerHeight;
      setHover({ row, top: above ? r.top - 8 : r.bottom + 8, left: Math.min(r.left + 24, window.innerWidth - 400), above });
    }, 180);
  }, []);
  const hide = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setHover(null), 120);
  }, []);

  const sortHref = (key: string) => {
    const p = new URLSearchParams(sp.toString());
    const nextDir = sort === key && dir === "desc" ? "asc" : "desc";
    p.set("sort", key);
    p.set("dir", nextDir);
    return `/claims?${p.toString()}`;
  };
  return (
    <div className="relative mt-2 overflow-x-auto" onScroll={() => setHover(null)}>
      <table className="w-full min-w-[68rem] border-collapse text-sm">
        <thead>
          <tr className="border-b border-rule-strong">
            <Th sortHref={sortHref} sort={sort} dir={dir} k="id">Claim</Th>
            <Th sortHref={sortHref} sort={sort} dir={dir} k="loss">Loss date</Th>
            <Th sortHref={sortHref} sort={sort} dir={dir}>Customer · goods</Th>
            <Th sortHref={sortHref} sort={sort} dir={dir}>Insurer · policy</Th>
            <Th sortHref={sortHref} sort={sort} dir={dir} k="net" className="text-right">Net claimable</Th>
            <Th sortHref={sortHref} sort={sort} dir={dir}>Status</Th>
            <Th sortHref={sortHref} sort={sort} dir={dir}>Outcome</Th>
            <Th sortHref={sortHref} sort={sort} dir={dir} k="paid" className="text-right">Payout</Th>
            <Th sortHref={sortHref} sort={sort} dir={dir}>Handled by</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr
              key={c.id}
              onMouseEnter={(e) => show(c, e.currentTarget)}
              onMouseLeave={hide}
              onClick={(e) => {
                if ((e.target as HTMLElement).closest("a")) return;
                router.push(`/claims/${c.id}`);
              }}
              className={clsx("cursor-pointer border-b border-rule transition-colors hover:bg-sheet", hover?.row.id === c.id && "bg-sheet")}
            >
              <td className="px-3 py-3">
                <Link
                  href={`/claims/${c.id}`}
                  onFocus={(e) => show(c, e.currentTarget.closest("tr")!)}
                  onBlur={hide}
                  className="font-mono text-[0.8rem] font-medium underline decoration-transparent underline-offset-4 hover:decoration-ink"
                >
                  {c.id}
                </Link>
                <div className="font-mono text-[0.7rem] text-ink-3">{c.shipmentId}</div>
              </td>
              <td className="num px-3 py-3 whitespace-nowrap text-ink-2">{date(c.lossDate)}</td>
              <td className="max-w-[14rem] px-3 py-3">
                <div className="truncate">{c.customer}</div>
                <div className="truncate text-ink-2">{c.goods}</div>
              </td>
              <td className="px-3 py-3 whitespace-nowrap">
                <div className="flex items-center gap-2">
                  <span aria-hidden className="size-2 rounded-[2px]" style={{ background: c.insurerColor }} />
                  {c.insurerName}
                </div>
                <div className="font-mono text-[0.7rem] text-ink-3">{c.policyId}</div>
              </td>
              <td className="num px-3 py-3 text-right font-mono text-[0.8rem] whitespace-nowrap">{twd(c.netClaimable)}</td>
              <td className="px-3 py-3 whitespace-nowrap">
                <StatusTag status={c.status} />
                <div className="text-[0.78rem] text-ink-2">{STAGE_LABEL[c.stage]}</div>
              </td>
              <td className="px-3 py-3 whitespace-nowrap">
                <OutcomeTag outcome={c.outcome} />
                {c.pendingApproval && <div className="text-[0.75rem] font-medium text-orange">Needs signature</div>}
              </td>
              <td className="num px-3 py-3 text-right whitespace-nowrap">
                <div className="font-mono text-[0.8rem]">{c.paidAmount ? twd(c.paidAmount) : "—"}</div>
                {c.payoutRatio != null && (
                  <div className={clsx("text-[0.75rem]", c.payoutRatio < 0.7 ? "text-red" : c.payoutRatio < 0.8 ? "text-orange" : "text-ink-2")}>{pct(c.payoutRatio)} of net</div>
                )}
              </td>
              <td className="px-3 py-3 whitespace-nowrap">
                <div className="flex items-center gap-2">
                  <ClaimRunnerBadge used={c.usedClaimRunner} />
                  {c.tracked && (
                    <span title="Tracked on the Risk Manager Desk" className="text-green">
                      <EyeIcon size={15} />
                      <span className="sr-only">Tracked</span>
                    </span>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {hover && <HoverCard h={hover} onEnter={() => timer.current && clearTimeout(timer.current)} onLeave={hide} />}
    </div>
  );
}

function Th({ k, children, className, sort, dir, sortHref }: { k?: string; children: React.ReactNode; className?: string; sort: string; dir: "asc" | "desc"; sortHref: (k: string) => string }) {
  return (
    <th scope="col" aria-sort={k && sort === k ? (dir === "asc" ? "ascending" : "descending") : undefined} className={clsx("label px-3 py-3 text-left font-normal text-[0.66rem]", className)}>
      {k ? (
        <Link href={sortHref(k)} className="inline-flex items-center gap-1 hover:text-ink">
          {children}
          {sort === k && <span aria-hidden>{dir === "asc" ? "↑" : "↓"}</span>}
        </Link>
      ) : (
        children
      )}
    </th>
  );
}

function HoverCard({ h, onEnter, onLeave }: { h: Hover; onEnter: () => void; onLeave: () => void }) {
  const c = h.row;
  const docsTotal = c.missingDocs.length;
  return (
    <div
      role="tooltip"
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      className="fixed z-50 w-[23rem] rounded-[6px] border border-rule-strong bg-sheet p-4 text-sm shadow-[0_18px_40px_-18px_rgb(28_26_22/0.55)] motion-safe:animate-[fadein_120ms_ease-out]"
      style={{ top: h.top, left: Math.max(12, h.left), transform: h.above ? "translateY(-100%)" : undefined }}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="font-mono text-[0.8rem] font-semibold">{c.id}</span>
        <ClaimRunnerBadge used={c.usedClaimRunner} />
      </div>
      <p className="mt-2 font-serif text-[0.95rem] leading-snug text-ink">{c.summary}</p>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-rule pt-3">
        <div>
          <dt className="label text-[0.6rem]">Stage</dt>
          <dd className="mt-0.5 flex items-center gap-1.5">
            <Dot color={STATUS_COLOR[c.status]} className="size-2" /> {STAGE_LABEL[c.stage]}
          </dd>
        </div>
        <div>
          <dt className="label text-[0.6rem]">Net claimable</dt>
          <dd className="num mt-0.5 font-mono text-[0.8rem]">{twd(c.netClaimable)}</dd>
        </div>
        <div>
          <dt className="label text-[0.6rem]">Paid</dt>
          <dd className="num mt-0.5 font-mono text-[0.8rem]">{c.paidAmount ? `${twd(c.paidAmount)} · ${pct(c.payoutRatio)}` : "—"}</dd>
        </div>
        <div>
          <dt className="label text-[0.6rem]">Tier · owner</dt>
          <dd className="mt-0.5">
            Tier {c.tier} · {c.owner}
          </dd>
        </div>
      </dl>
      {(c.nextAction || c.shortfallReason || c.handbackReason) && (
        <div className="mt-3 space-y-1.5 border-t border-rule pt-3">
          {c.nextAction && (
            <p>
              <span className="label text-[0.6rem]">Next</span> <span className="ml-1">{c.nextAction}</span>
            </p>
          )}
          {c.shortfallReason && (
            <p className="text-ink-2">
              <span className="label text-[0.6rem]">Shortfall</span> <span className="ml-1">{c.shortfallReason}</span>
            </p>
          )}
          {c.handbackReason && (
            <p className="flex items-start gap-1.5 text-ink-2">
              <CircleAlertIcon size={15} className="mt-0.5 shrink-0 text-orange" /> {c.handbackReason}
            </p>
          )}
        </div>
      )}
      <div className="mt-3 flex items-center justify-between border-t border-rule pt-3 text-[0.8rem] text-ink-2">
        <span className="flex items-center gap-3">
          {c.messageCount > 0 && (
            <span className="flex items-center gap-1">
              <MessagesSquareIcon size={14} /> {c.messageCount} messages
            </span>
          )}
          {docsTotal > 0 && <span className="text-orange">{docsTotal} document{docsTotal > 1 ? "s" : ""} outstanding</span>}
        </span>
        <Link href={`/claims/${c.id}`} className="label flex items-center gap-1 text-ink hover:underline">
          Open <ArrowRightIcon size={13} />
        </Link>
      </div>
    </div>
  );
}
