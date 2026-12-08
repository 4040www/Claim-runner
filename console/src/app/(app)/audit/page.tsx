import Link from "next/link";
import clsx from "clsx";
import { auditEntries, autonomy, guardrailCounts } from "@/db/queries";
import { requirePermission } from "@/lib/session";
import { Badge, PageHeader, SectionRule, Sheet } from "@/components/ui";
import { date, dateTime } from "@/lib/format";
import { TrendingDownIcon, TrendingUpIcon, FlagIcon } from "@/components/icons";

export const metadata = { title: "Audit & Autonomy" };
type SP = { q?: string; type?: string; severity?: string; page?: string };

export default async function AuditPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePermission("audit:view");
  const sp = await searchParams;
  const { rows, total, page, pages } = auditEntries({ q: sp.q, type: sp.type, severity: sp.severity, page: Number(sp.page ?? 1) });
  const steps = autonomy();
  const guards = guardrailCounts();
  const qs = (over: Partial<SP>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...sp, ...over })) if (v) p.set(k, v);
    return `/audit?${p.toString()}`;
  };
  const current = (agent: string) => [...steps].reverse().find((s) => s.agent === agent)!;

  return (
    <>
      <PageHeader
        title="Audit & Autonomy"
        color="var(--slate)"
        meta={<span className="label">{total.toLocaleString("en-US")} entries</span>}
        lede="Every action an agent, a check or a person took, and how much room each agent has earned. Both agents run at A.3: they act between hand-back points, and the risk manager signs every filing and settlement."
      />

      <div className="grid gap-5 lg:grid-cols-2">
        {["ClaimRunner", "Settlement Agent"].map((agent) => {
          const c = current(agent);
          return (
            <Sheet key={agent} className="p-6">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-sans text-xl font-bold">{agent}</h2>
                <Badge tone={c.band.startsWith("A.2") ? "orange" : "green"}>{c.band.split(" · ")[0]}</Badge>
              </div>
              <p className="mt-2 font-serif text-ink-2">{c.band.split(" · ").slice(1).join(" · ")}</p>
              <ol className="mt-5 space-y-3 border-t border-rule pt-4">
                {steps
                  .filter((s) => s.agent === agent)
                  .map((s) => (
                    <li key={s.id} className="flex gap-3 text-sm">
                      <span className={clsx("mt-0.5 shrink-0", s.direction === "up" ? "text-green" : s.direction === "down" ? "text-red" : "text-ink-2")}>
                        {s.direction === "up" ? <TrendingUpIcon size={16} /> : s.direction === "down" ? <TrendingDownIcon size={16} /> : <FlagIcon size={16} />}
                      </span>
                      <div>
                        <div>
                          <span className="font-mono text-[0.75rem] text-ink-2">{date(s.at)}</span> · <span className="font-medium">{s.band}</span>
                        </div>
                        <div className="text-ink-2">{s.reason}</div>
                      </div>
                    </li>
                  ))}
              </ol>
            </Sheet>
          );
        })}
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {guards
          .filter((g) => g.severity !== "info" || g.action.includes("Check"))
          .sort((a, b) => b.n - a.n)
          .slice(0, 8)
          .map((g) => (
            <Link key={g.action + g.severity} href={qs({ q: g.action, page: undefined })} className="sheet flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-paper-sunk/60">
              <span className="flex items-center gap-2">
                <span className={clsx("size-2 rounded-full", g.severity === "block" ? "bg-red" : g.severity === "warn" ? "bg-orange" : "bg-green")} />
                {g.action}
              </span>
              <span className="num font-mono">{g.n}</span>
            </Link>
          ))}
      </div>

      <SectionRule title="Log" className="mt-12" />
      <form className="mb-5 grid gap-3 sm:grid-cols-[1fr_auto_auto_auto]" action="/audit">
        <label className="sr-only" htmlFor="aq">Search the log</label>
        <input id="aq" name="q" defaultValue={sp.q} placeholder="Search action, detail, claim or person" className="field" type="search" />
        <label className="sr-only" htmlFor="at">Actor type</label>
        <select id="at" name="type" defaultValue={sp.type ?? ""} className="field">
          <option value="">All actors</option>
          <option value="agent">Agents</option>
          <option value="check">Checks</option>
          <option value="user">People</option>
          <option value="system">System</option>
        </select>
        <label className="sr-only" htmlFor="as">Severity</label>
        <select id="as" name="severity" defaultValue={sp.severity ?? ""} className="field">
          <option value="">Any severity</option>
          <option value="block">Blocked</option>
          <option value="warn">Warning</option>
          <option value="info">Info</option>
        </select>
        <button className="label h-10 rounded-[4px] border border-rule-strong px-4 hover:bg-paper-sunk">Filter</button>
      </form>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[52rem] text-sm">
          <thead>
            <tr className="border-b border-rule-strong">
              {["When", "Who", "Action", "Detail", "Claim"].map((h) => (
                <th key={h} className="label px-3 py-3 text-left text-[0.62rem] font-normal">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-rule align-top">
                <td className="num px-3 py-2.5 font-mono text-[0.75rem] whitespace-nowrap text-ink-2">{dateTime(r.at)}</td>
                <td className="px-3 py-2.5 whitespace-nowrap">
                  {r.actor}
                  <div className="text-[0.72rem] text-ink-3">{r.actorType}</div>
                </td>
                <td className="px-3 py-2.5 whitespace-nowrap">
                  <span className="flex items-center gap-2">
                    <span className={clsx("size-2 shrink-0 rounded-full", r.severity === "block" ? "bg-red" : r.severity === "warn" ? "bg-orange" : "bg-green")} />
                    <span className="sr-only">{r.severity}</span>
                    {r.action}
                  </span>
                </td>
                <td className="max-w-[36rem] px-3 py-2.5 text-ink-2">{r.detail}</td>
                <td className="px-3 py-2.5">
                  {r.claimId && (
                    <Link href={`/claims/${r.claimId}`} className="font-mono text-[0.75rem] hover:underline">
                      {r.claimId}
                    </Link>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <nav aria-label="Pages" className="mt-5 flex items-center justify-between">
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
    </>
  );
}
