import Link from "next/link";
import clsx from "clsx";
import { db } from "@/db";
import { approvals as approvalsTable } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { getSystemState, listClaims, messagesFor, trackedClaims } from "@/db/queries";
import { requirePermission } from "@/lib/session";
import { can } from "@/lib/permissions";
import { Badge, ButtonLink, Dot, Empty, PageHeader, SectionRule, Sheet } from "@/components/ui";
import { ProgressStepper } from "@/components/claims/progress";
import { OfferChart } from "@/components/claims/offer-chart";
import { Transcript } from "@/components/claims/transcript";
import { AddTracked, Composer, TakeoverButton, UntrackButton } from "@/components/desk/desk-controls";
import { ApprovalForm } from "@/components/approval-form";
import { ago, pct, STAGE_LABEL, STATUS_COLOR, twd } from "@/lib/format";
import { BotIcon, HandIcon, ShieldAlertIcon } from "@/components/icons";

export const metadata = { title: "Risk Manager Desk" };

export default async function DeskPage({ searchParams }: { searchParams: Promise<{ claim?: string }> }) {
  const user = await requirePermission("claims:view");
  const sp = await searchParams;
  const tracked = trackedClaims();
  const state = await getSystemState();
  const msgs = messagesFor(tracked.map((t) => t.id));
  const selected = tracked.find((t) => t.id === sp.claim) ?? tracked.find((t) => t.status !== "completed") ?? tracked[0];
  const selMsgs = selected ? msgs.filter((m) => m.claimId === selected.id) : [];
  const negotiation = selMsgs.filter((m) => m.speaker !== "rm_note");
  const pending = selected
    ? db.select().from(approvalsTable).where(and(eq(approvalsTable.claimId, selected.id), eq(approvalsTable.status, "pending"))).all()
    : [];
  const guardrails = selMsgs.filter((m) => m.speaker === "check" && !m.text.startsWith("PASS"));
  const untracked = listClaims({ status: "in_progress", cr: "yes" })
    .concat(listClaims({ status: "pending", cr: "yes" }))
    .filter((c) => !c.tracked)
    .map((c) => ({ id: c.id, label: `${c.id} · ${c.customer} · ${STAGE_LABEL[c.stage]}` }));

  return (
    <>
      <PageHeader
        title="Risk Manager Desk"
        color="var(--green)"
        meta={<span className="label">{tracked.length} tracked · {tracked.filter((t) => t.takeover).length} under your control</span>}
        lede="Agent conversations stay out of sight until you track a claim. Track one to follow it round by round, take it over from the Settlement Agent, write to the insurer yourself, and sign when it is ready."
      />

      <div className="grid gap-8 xl:grid-cols-[22rem_minmax(0,1fr)]">
        <aside className="min-w-0">
          <SectionRule title="Tracked claims" />
          {can(user.role, "claims:track") && (
            <div className="mb-4">
              <AddTracked options={untracked} />
            </div>
          )}
          {tracked.length === 0 ? (
            <Empty title="Nothing tracked yet">Open any ClaimRunner claim and press “Track on the Desk”.</Empty>
          ) : (
            <ul className="space-y-2">
              {tracked.map((t) => {
                const last = [...msgs].reverse().find((m) => m.claimId === t.id && m.speaker !== "rm_note");
                const active = selected?.id === t.id;
                return (
                  <li key={t.id}>
                    <Link
                      href={`/desk?claim=${t.id}`}
                      aria-current={active ? "true" : undefined}
                      className={clsx(
                        "block rounded-[6px] border px-4 py-3 transition-colors",
                        active ? "border-rule-strong bg-sheet shadow-[var(--shadow-sheet)]" : "border-rule hover:border-rule-strong hover:bg-sheet/60",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[0.8rem] font-semibold">{t.id}</span>
                        {t.takeover ? (
                          <Badge tone="green">
                            <HandIcon size={12} /> You
                          </Badge>
                        ) : t.status === "completed" ? (
                          <Badge>Closed</Badge>
                        ) : (
                          <Badge tone="yellow">
                            <BotIcon size={12} /> Agent
                          </Badge>
                        )}
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-sm">
                        <Dot color={STATUS_COLOR[t.status]} className="size-2" /> {STAGE_LABEL[t.stage]}
                      </div>
                      <div className="mt-1 truncate text-[0.8rem] text-ink-2">
                        {last ? `${ago(last.at)} · ${last.text.replace(/^TO INSURER: /, "")}` : t.customer}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        {selected ? (
          <section className="min-w-0" aria-labelledby="desk-title">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-rule-strong pb-5">
              <div className="min-w-0">
                <h2 id="desk-title" className="display text-[2.6rem]">
                  {selected.id}
                </h2>
                <p className="mt-1 text-sm text-ink-2">
                  {selected.customer} · {selected.goods} · {selected.insurerName} · net {twd(selected.netClaimable)}
                  {selected.walkAway ? ` · walk-away ${twd(selected.walkAway)}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {selected.status !== "completed" && <TakeoverButton claimId={selected.id} takeover={selected.takeover} canTakeover={can(user.role, "desk:takeover") && !state.frozen} />}
                <ButtonLink href={`/claims/${selected.id}`}>Full claim</ButtonLink>
                {can(user.role, "claims:track") && <UntrackButton claimId={selected.id} />}
              </div>
            </div>

            {selected.takeover && (
              <div className="mt-5 flex items-start gap-3 rounded-[6px] border border-green bg-green-soft px-4 py-3 text-sm">
                <HandIcon size={18} className="mt-0.5 shrink-0 text-green" />
                <p>
                  <strong>You hold this negotiation.</strong> The Settlement Agent is paused on {selected.id}. Your messages go to the insurer&apos;s agent; nothing binds until you sign.
                </p>
              </div>
            )}
            {guardrails.length > 0 && (
              <div className="mt-3 flex items-start gap-3 rounded-[6px] border border-red bg-red-soft px-4 py-3 text-sm">
                <ShieldAlertIcon size={18} className="mt-0.5 shrink-0 text-red" />
                <p>
                  Settlement Check fired {guardrails.length} time{guardrails.length > 1 ? "s" : ""} on this claim: {guardrails.map((g) => g.text.split(":")[0]).join(", ")}.
                </p>
              </div>
            )}

            <Sheet className="mt-6 px-5 py-5">
              <ProgressStepper claim={selected} />
            </Sheet>

            {pending.length > 0 && (
              <div className="mt-6 grid gap-4 md:grid-cols-2">
                {pending.map((a) => (
                  <Sheet key={a.id} className="border-teal p-5">
                    <div className="label text-[0.62rem]">Waiting for your signature · Tier {a.tier}</div>
                    <p className="mt-1 font-semibold">{a.title}</p>
                    <p className="mt-1 text-sm text-ink-2">{a.detail}</p>
                    <div className="mt-4">
                      <ApprovalForm id={a.id} expected={`${a.claimId ?? "PAYMENT"} ${twd(a.amount)} approve`} canDecide={can(user.role, "approvals:decide")} compact />
                    </div>
                  </Sheet>
                ))}
              </div>
            )}

            <div className="mt-10 grid gap-8 2xl:grid-cols-[minmax(0,1fr)_20rem]">
              <div className="min-w-0">
                <SectionRule title="Conversation" action={<span className="label">{negotiation.length} messages</span>} />
                {selMsgs.length ? <Transcript messages={selMsgs} /> : <Empty title="No conversation yet">The Settlement Agent opens the session after the filing is signed.</Empty>}
                {selected.status !== "completed" && (
                  <div className="mt-6">
                    <Composer claimId={selected.id} takeover={selected.takeover} canMessage={can(user.role, "desk:takeover")} canNote={can(user.role, "claims:note")} />
                  </div>
                )}
              </div>
              <div className="min-w-0 space-y-6">
                {negotiation.some((m) => m.offer) && (
                  <Sheet className="p-4">
                    <div className="label mb-2 text-[0.62rem]">Offers by round</div>
                    <OfferChart messages={negotiation} ceiling={selected.netClaimable} walkAway={selected.walkAway} />
                  </Sheet>
                )}
                <Sheet className="p-4 text-sm">
                  <div className="label mb-2 text-[0.62rem]">Where it stands</div>
                  <p>{selected.nextAction ?? "Closed."}</p>
                  {selected.payoutRatio != null && <p className="mt-2 text-ink-2">Paid {pct(selected.payoutRatio)} of net claimable.</p>}
                  {selected.missingDocs.length > 0 && <p className="mt-2 text-orange">Outstanding: {selected.missingDocs.join(", ")}</p>}
                </Sheet>
              </div>
            </div>
          </section>
        ) : (
          <Empty title="Pick a claim to follow" />
        )}
      </div>
    </>
  );
}
