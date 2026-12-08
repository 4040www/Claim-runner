import Link from "next/link";
import { notFound } from "next/navigation";
import clsx from "clsx";
import { getClaim } from "@/db/queries";
import { requirePermission } from "@/lib/session";
import { can } from "@/lib/permissions";
import { Badge, ButtonLink, ClaimRunnerBadge, Dot, Empty, KeyValue, OutcomeTag, SectionRule, Sheet, StatusTag } from "@/components/ui";
import { ProgressStepper } from "@/components/claims/progress";
import { OfferChart } from "@/components/claims/offer-chart";
import { Transcript } from "@/components/claims/transcript";
import { TrackButton } from "@/components/claims/track-button";
import { date, dateTime, daysBetween, LOSS_TYPE_LABEL, pct, STAGE_LABEL, TODAY, twd } from "@/lib/format";
import { ArrowLeftIcon, CircleAlertIcon, CircleCheckIcon, ClockIcon, FileTextIcon } from "@/components/icons";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return { title: id };
}

export default async function ClaimPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("claims:view");
  const { id } = await params;
  const data = getClaim(decodeURIComponent(id));
  if (!data) notFound();
  const { claim: c, policy, insurer, documents, events, messages, approvals, otherPolicies } = data;
  const negotiation = messages.filter((m) => m.speaker !== "rm_note");
  const notes = messages.filter((m) => m.speaker === "rm_note");
  const pendingApprovals = approvals.filter((a) => a.status === "pending");
  const received = documents.filter((d) => d.status === "received").length;
  const age = daysBetween(c.lossDate, TODAY);

  return (
    <>
      <Link href="/claims" className="label mb-6 inline-flex items-center gap-2 hover:text-ink">
        <ArrowLeftIcon size={14} /> All claims
      </Link>

      <header className="mb-10 border-b border-rule-strong pb-8">
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <span aria-hidden className="h-6 w-10 rounded-r-[5px] border border-l-0 border-rule-strong bg-orange" />
          <StatusTag status={c.status} />
          <span className="text-ink-3">·</span>
          <span className="text-sm text-ink-2">{STAGE_LABEL[c.stage]}</span>
          <ClaimRunnerBadge used={c.usedClaimRunner} />
          <Badge tone={c.tier === 3 ? "red" : c.tier === 2 ? "orange" : "ink"}>Tier {c.tier}</Badge>
          {c.tracked && <Badge tone="green">Tracked</Badge>}
          {c.takeover && <Badge tone="green">Risk manager in control</Badge>}
        </div>
        <div className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
          <div className="min-w-0">
            <h1 className="display text-[clamp(2.6rem,6vw,4.5rem)]">{c.id}</h1>
            <p className="mt-2 font-mono text-sm text-ink-2">
              {c.shipmentId} · {c.customer} · {c.goods} · {c.route}
            </p>
            <p className="mt-4 max-w-[68ch] font-serif text-[1.15rem] leading-relaxed text-ink-2">{c.summary}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            {c.usedClaimRunner && <TrackButton claimId={c.id} tracked={c.tracked} disabled={!can(user.role, "claims:track")} />}
            {c.tracked && (
              <ButtonLink href={`/desk?claim=${c.id}`} arrow>
                Open on the Desk
              </ButtonLink>
            )}
          </div>
        </div>
      </header>

      {(c.nextAction || c.handbackReason || pendingApprovals.length > 0) && (
        <div className="mb-10 grid gap-3 md:grid-cols-2">
          {c.nextAction && (
            <div className="flex items-start gap-3 rounded-[6px] border border-blue bg-blue-soft px-4 py-3">
              <ClockIcon size={18} className="mt-0.5 shrink-0 text-blue" />
              <div>
                <div className="label text-[0.62rem] text-ink">Next step</div>
                <p className="mt-0.5">{c.nextAction}</p>
              </div>
            </div>
          )}
          {c.handbackReason && (
            <div className="flex items-start gap-3 rounded-[6px] border border-orange bg-orange-soft px-4 py-3">
              <CircleAlertIcon size={18} className="mt-0.5 shrink-0 text-orange" />
              <div>
                <div className="label text-[0.62rem] text-ink">Handed back to the risk manager</div>
                <p className="mt-0.5">{c.handbackReason}</p>
              </div>
            </div>
          )}
          {pendingApprovals.map((a) => (
            <Link key={a.id} href="/approvals" className="flex items-start gap-3 rounded-[6px] border border-teal bg-teal-soft px-4 py-3 hover:brightness-[0.98]">
              <FileTextIcon size={18} className="mt-0.5 shrink-0 text-teal" />
              <div>
                <div className="label text-[0.62rem] text-ink">Waiting for a signature · Tier {a.tier}</div>
                <p className="mt-0.5">
                  {a.title} · <span className="num font-mono text-[0.85rem]">{twd(a.amount)}</span>
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}

      <Sheet className="mb-12 px-5 py-6 sm:px-8">
        <ProgressStepper claim={c} />
      </Sheet>

      <div className="grid gap-12 xl:grid-cols-[minmax(0,1.5fr)_minmax(20rem,1fr)]">
        <div className="min-w-0 space-y-12">
          <section aria-labelledby="neg">
            <SectionRule id="neg" title="Negotiation" action={negotiation.length ? <span className="label">{negotiation.length} messages</span> : undefined} />
            {negotiation.length ? (
              <>
                <Sheet className="mb-6 p-5">
                  <OfferChart messages={negotiation} ceiling={c.netClaimable} walkAway={c.walkAway} />
                </Sheet>
                <Transcript messages={negotiation} />
              </>
            ) : (
              <Empty title={c.usedClaimRunner ? "No negotiation yet" : "Negotiated by hand"}>
                {c.usedClaimRunner
                  ? c.status === "pending"
                    ? "The Settlement Agent starts only after the risk manager signs the filing."
                    : c.outcome === "denied" || c.outcome === "withdrawn"
                      ? "This claim closed before a negotiation started."
                      : "The insurer has not answered the filing yet."
                  : `${c.owner} handled this claim by email and phone, so there is no recorded transcript.`}
              </Empty>
            )}
          </section>

          {notes.length > 0 && (
            <section aria-labelledby="notes">
              <SectionRule id="notes" title="Risk manager notes" />
              <ul className="space-y-3">
                {notes.map((n) => (
                  <li key={n.id} className="rounded-[6px] border border-dashed border-green px-4 py-3">
                    <div className="text-[0.75rem] text-ink-2">
                      <span className="font-semibold text-ink">{n.author}</span> · <span className="font-mono">{dateTime(n.at)}</span>
                    </div>
                    <p className="mt-1 font-serif">{n.text}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="timeline">
            <SectionRule id="timeline" title="Timeline" action={<span className="label">{events.length} entries</span>} />
            <ol className="relative ml-2 border-l border-rule-strong/40">
              {events.map((e) => (
                <li key={e.id} className="relative pb-5 pl-6">
                  <span
                    aria-hidden
                    className={clsx(
                      "absolute top-1.5 -left-[5px] size-[9px] rounded-full border border-paper",
                      e.kind === "approval" ? "bg-teal" : e.kind === "payment" ? "bg-green" : e.kind === "guardrail" ? "bg-red" : e.kind === "document" ? "bg-orange" : "bg-ink-2",
                    )}
                  />
                  <div className="flex flex-wrap items-baseline gap-x-3 text-[0.78rem] text-ink-2">
                    <span className="num font-mono">{dateTime(e.at)}</span>
                    <span className="font-semibold text-ink">{e.actor}</span>
                  </div>
                  <p className="mt-0.5 text-[0.95rem]">{e.text}</p>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="min-w-0 space-y-10">
          <section aria-labelledby="money">
            <SectionRule id="money" title="Amounts" />
            <Sheet className="px-5 py-2">
              <KeyValue
                items={[
                  ["Declared value", twd(c.declaredValue)],
                  ["Documented loss", twd(c.lossAmount)],
                  [`Deductible (${policy.id})`, `− ${twd(c.deductible)}`],
                  ["Net claimable", <strong key="n">{twd(c.netClaimable)}</strong>],
                  ["Walk-away (signed brief)", c.walkAway ? twd(c.walkAway) : "—"],
                  ["Settled", twd(c.settledAmount)],
                  ["Paid", twd(c.paidAmount)],
                  ["Payout ratio", c.payoutRatio != null ? <span key="r" className={c.payoutRatio < 0.8 ? "text-red" : "text-green"}>{pct(c.payoutRatio)}</span> : "—"],
                  ["Survey fee (pass-through)", c.surveyFee ? twd(c.surveyFee) : "—"],
                ]}
              />
            </Sheet>
            {c.status === "completed" && (
              <div className="mt-3 flex items-center gap-2 text-sm text-ink-2">
                <OutcomeTag outcome={c.outcome} />
                {c.shortfallReason && <span>· {c.shortfallReason}</span>}
              </div>
            )}
          </section>

          <section aria-labelledby="facts">
            <SectionRule id="facts" title="Facts" />
            <Sheet className="px-5 py-2">
              <KeyValue
                items={[
                  ["Loss type", LOSS_TYPE_LABEL[c.lossType]],
                  ["Loss date", date(c.lossDate)],
                  ["Detected", date(c.detectedDate)],
                  ["Filed", date(c.filedDate)],
                  ["Settled", date(c.settledDate)],
                  ["Paid", date(c.paidDate)],
                  ["Days to settle", c.daysToSettle ?? (c.status === "completed" ? "—" : `${age} days open`)],
                  ["Insurer", <span key="i" className="inline-flex items-center gap-2"><span className="size-2 rounded-[2px]" style={{ background: insurer.color }} />{insurer.name}</span>],
                  ["Complaint record", c.complaintRef ?? "—"],
                  ["Owner", c.owner],
                  ["Source", c.sourceRef ?? "Synthetic history"],
                ]}
              />
            </Sheet>
          </section>

          <section aria-labelledby="docs">
            <SectionRule id="docs" title="Documents" action={<span className="label">{received} of {documents.length} in</span>} />
            <Sheet className="divide-y divide-rule">
              {documents.map((d) => (
                <div key={d.id} className="flex items-center gap-3 px-4 py-3">
                  {d.status === "received" ? <CircleCheckIcon size={18} className="shrink-0 text-green" /> : <CircleAlertIcon size={18} className={clsx("shrink-0", d.status === "missing" ? "text-red" : "text-orange")} />}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{d.name}</div>
                    <div className="text-[0.78rem] text-ink-2">Held by {d.holder}</div>
                  </div>
                  <span className={clsx("text-[0.78rem]", d.status === "received" ? "text-ink-2" : d.status === "missing" ? "text-red" : "text-orange")}>
                    {d.status === "received" ? date(d.receivedDate) : d.status === "requested" ? "Requested" : "Missing"}
                  </span>
                </div>
              ))}
            </Sheet>
          </section>

          <section aria-labelledby="pol">
            <SectionRule id="pol" title="Policy choice" />
            <Sheet className="overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-rule">
                    <th className="label px-4 py-2 text-left text-[0.62rem] font-normal">Policy</th>
                    <th className="label px-4 py-2 text-right text-[0.62rem] font-normal">Deductible</th>
                    <th className="label px-4 py-2 text-right text-[0.62rem] font-normal">Net</th>
                  </tr>
                </thead>
                <tbody>
                  {[policy, ...otherPolicies].map((p) => {
                    const chosen = p.id === policy.id;
                    return (
                      <tr key={p.id} className={clsx("border-b border-rule last:border-0", chosen && "bg-yellow-soft/60")}>
                        <td className="px-4 py-2.5">
                          <span className="flex items-center gap-2 font-mono text-[0.78rem]">
                            {chosen && <Dot color="var(--green)" className="size-2" />}
                            {p.id}
                          </span>
                        </td>
                        <td className="num px-4 py-2.5 text-right font-mono text-[0.78rem]">{twd(p.deductibleTwd)}</td>
                        <td className="num px-4 py-2.5 text-right font-mono text-[0.78rem]">{twd(c.lossAmount - p.deductibleTwd)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Sheet>
            <p className="mt-2 text-[0.8rem] text-ink-2">Chosen policy is highlighted. Eligibility also depends on whether its required documents can be obtained.</p>
          </section>

          {approvals.length > 0 && (
            <section aria-labelledby="sig">
              <SectionRule id="sig" title="Signatures" />
              <Sheet className="divide-y divide-rule">
                {approvals.map((a) => (
                  <div key={a.id} className="px-4 py-3 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-medium">{a.title}</span>
                      <Badge tone={a.status === "approved" ? "green" : a.status === "rejected" ? "red" : "orange"}>{a.status}</Badge>
                    </div>
                    <div className="mt-1 text-[0.78rem] text-ink-2">
                      {a.signature ? <span className="font-mono">“{a.signature}”</span> : a.detail}
                      {a.decidedBy && ` · ${a.decidedBy}, ${date(a.decidedAt)}`}
                    </div>
                  </div>
                ))}
              </Sheet>
            </section>
          )}
        </aside>
      </div>
    </>
  );
}
