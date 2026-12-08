import { allClaims, allInsurers, allPolicies } from "@/db/queries";
import { requirePermission } from "@/lib/session";
import { Badge, KeyValue, PageHeader, SectionRule, Sheet } from "@/components/ui";
import { pct, twd } from "@/lib/format";

export const metadata = { title: "Insurers & Policies" };

const median = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : null);

export default async function InsurersPage() {
  await requirePermission("claims:view");
  const insurers = allInsurers();
  const policies = allPolicies();
  const claims = allClaims();

  return (
    <>
      <PageHeader
        title="Insurers & Policies"
        color="var(--olive)"
        meta={<span className="label">{policies.length} policies · {insurers.length} insurers</span>}
        lede="What each policy covers, its deductible and deadlines, the documents it needs, and how each insurer has actually paid."
      />

      <SectionRule title="Insurer scorecards" />
      <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-4">
        {insurers.map((i) => {
          const xs = claims.filter((c) => c.insurerId === i.id && c.status === "completed" && c.outcome !== "withdrawn");
          const r = (ys: typeof xs) => (ys.length ? ys.reduce((s, c) => s + (c.paidAmount ?? 0), 0) / ys.reduce((s, c) => s + c.netClaimable, 0) : null);
          const reasons = Object.entries(
            xs.filter((c) => c.shortfallReason).reduce<Record<string, number>>((a, c) => ((a[c.shortfallReason!] = (a[c.shortfallReason!] ?? 0) + 1), a), {}),
          ).sort((a, b) => b[1] - a[1]);
          const open = claims.filter((c) => c.insurerId === i.id && c.status !== "completed").length;
          return (
            <Sheet key={i.id} className="flex flex-col p-5">
              <div className="flex items-center gap-3">
                <span aria-hidden className="size-10 rounded-[5px]" style={{ background: i.color }} />
                <div>
                  <h2 className="font-sans text-lg font-bold">{i.name}</h2>
                  <p className="text-sm text-ink-2">{policies.filter((p) => p.insurerId === i.id).map((p) => p.id).join(" · ")}</p>
                </div>
              </div>
              <KeyValue
                className="mt-4"
                items={[
                  ["Decided claims", xs.length],
                  ["Open claims", open],
                  ["Payout with ClaimRunner", pct(r(xs.filter((c) => c.usedClaimRunner)))],
                  ["Payout manual", pct(r(xs.filter((c) => !c.usedClaimRunner)))],
                  ["Median days to pay", median(xs.filter((c) => c.daysToSettle).map((c) => c.daysToSettle!)) ?? "—"],
                  ["Denied or no deal", xs.filter((c) => c.outcome === "denied" || c.outcome === "no_deal").length],
                ]}
              />
              <div className="mt-4 border-t border-rule pt-3">
                <div className="label mb-2 text-[0.62rem]">Most common shortfall reasons</div>
                <ul className="space-y-1 text-sm">
                  {reasons.slice(0, 3).map(([k, n]) => (
                    <li key={k} className="flex justify-between gap-3">
                      <span className="text-ink-2">{k}</span>
                      <span className="num font-mono text-[0.78rem]">{n}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </Sheet>
          );
        })}
      </div>

      <SectionRule title="Policies" className="mt-14" />
      <div className="grid gap-5 lg:grid-cols-2">
        {policies.map((p) => {
          const i = insurers.find((x) => x.id === p.insurerId)!;
          return (
            <Sheet key={p.id} className="p-6">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm font-semibold">{p.id}</span>
                <Badge>{p.lossType}</Badge>
                <span className="ml-auto flex items-center gap-2 text-sm text-ink-2">
                  <span className="size-2.5 rounded-[2px]" style={{ background: i.color }} />
                  {i.name}
                </span>
              </div>
              <h3 className="mt-3 font-sans text-xl font-bold">{p.cover}</h3>
              <div className="mt-4 grid gap-6 sm:grid-cols-2">
                <KeyValue
                  items={[
                    ["Limit", twd(p.limitTwd)],
                    ["Deductible", twd(p.deductibleTwd)],
                    ["Notify within", `${p.notifyWithinDays} days`],
                    ["File within", `${p.fileWithinDays} days`],
                  ]}
                />
                <div>
                  <div className="label mb-2 text-[0.62rem]">Required documents</div>
                  <ul className="space-y-1.5 text-sm">
                    {p.requiredDocuments.map((d) => (
                      <li key={d} className="flex items-start gap-2">
                        <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-ink-2" />
                        <span>
                          {d}
                          {p.originalsRequired.includes(d) && <span className="ml-1.5 text-[0.75rem] font-medium text-orange">original</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </Sheet>
          );
        })}
      </div>
    </>
  );
}
