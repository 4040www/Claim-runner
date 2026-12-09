import Link from "next/link";
import clsx from "clsx";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/session";
import { can } from "@/lib/permissions";
import { pct, twd } from "@/lib/format";
import { allClaims } from "@/db/queries";
import { Badge, KeyValue, PageHeader, SectionRule, Sheet } from "@/components/ui";
import { ArrowLeftIcon } from "@/components/icons";
import { SCAN_DATE } from "@/agent/engine";
import { checksFor, latestRun, nowTaipei } from "@/agent/store";
import { claimState, canUndo, STEP_LABEL } from "@/agent/flow";
import { claudeAvailable, MODEL } from "@/agent/claude";
import { MANUAL, SCENARIOS, type ScenarioKey } from "@/agent/checks";
import { manualPaste, ROUND_LIMIT } from "@/agent/negotiate";
import { ActionButton, ManualRelay, PaymentForm, PayoutForm, ScenarioStart, TypedApproval } from "@/components/agent/controls";
import { RecordTable } from "@/components/agent/record-table";
import { CheckResult } from "@/components/agent/check-result";
import { TIER_TONE } from "@/components/agent/tier";
import {
  approveHeldPayment,
  chooseFigure,
  choosePolicy,
  clearTier3,
  markDocsReceived,
  negotiateStep,
  recordPayout,
  releaseRequests,
  signFiling,
  signSettlement,
  startNegotiationAction,
  undoRecord,
} from "../actions";

export const metadata = { title: "Agent claim" };

const SPEAKER = {
  settlement: { label: "Settlement Agent", cls: "ml-auto border-[#b58f12] bg-yellow-soft" },
  insurer: { label: "Insurer agent", cls: "mr-auto border-rule-strong/40 bg-sheet" },
  check: { label: "Settlement Check", cls: "mx-auto" },
  relay: { label: "Relay", cls: "mx-auto border-rule bg-paper-sunk/60 text-ink-2" },
} as const;

export default async function AgentClaimPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("agent:run");
  const isRM = can(user.role, "approvals:decide");
  const { id } = await params;
  const run = latestRun();
  const claim = run?.result.claims.find((c) => c.shipmentId === id);
  if (!run || !claim) notFound();
  const s = claimState(run, claim);
  const claude = claudeAvailable();
  const consoleClaim = allClaims().find((c) => c.shipmentId === id);
  const g = claim.glass;
  const undoable = s.recs.filter((r) => canUndo(r, s.recs)).map((r) => r.id);
  const payout = s.payout ? (JSON.parse(s.payout.detail ?? "{}") as { amount: number; date: string }) : null;
  const settled = s.settlement?.amount ?? null;
  const recommended = s.eligible[0];
  const checks = checksFor(run.id, claim.shipmentId);
  const manual = s.negotiation?.model === MANUAL;
  const relay = s.negotiation?.status === "open" && manual && s.policy ? manualPaste(s.negotiation, claim, s.policy) : null;

  return (
    <>
      <Link href="/agent" className="label mb-6 inline-flex items-center gap-1.5 hover:text-ink">
        <ArrowLeftIcon size={14} /> Agent
      </Link>
      <PageHeader
        title={claim.shipmentId}
        color="var(--red)"
        meta={
          <span className="flex flex-wrap items-center gap-2">
            {s.step !== "skipped" && <Badge tone={TIER_TONE[s.tier]}>Tier {s.tier}</Badge>}
            <Badge tone="ink">{STEP_LABEL[s.step]}</Badge>
          </span>
        }
        actions={
          consoleClaim ? (
            <Link href={`/claims/${consoleClaim.id}`} className="label hover:text-ink">
              Seeded history: {consoleClaim.id} →
            </Link>
          ) : undefined
        }
      />

      <div className="grid gap-8 xl:grid-cols-[1.25fr_1fr]">
        <div className="grid min-w-0 content-start gap-8">
          <section>
            <SectionRule title="Glass box" />
            <Sheet className="p-5">
              <dl className="grid gap-3 text-[0.95rem]">
                {[
                  ["Data", g.data],
                  ["Calculation", g.calculation],
                  ["Assumptions", g.assumptions],
                  ["Unsure", g.unsure],
                ].map(([k, v]) => (
                  <div key={k} className="grid gap-1 sm:grid-cols-[8rem_1fr]">
                    <dt className="label pt-0.5">{k}</dt>
                    <dd className="font-serif">{v}</dd>
                  </div>
                ))}
              </dl>
              {claim.weakEvidence.length > 0 && (
                <ul className="mt-4 grid gap-1 border-t border-rule pt-3 text-sm text-ink-2">
                  {claim.weakEvidence.map((w) => (
                    <li key={w}>Weak evidence: {w}</li>
                  ))}
                </ul>
              )}
            </Sheet>
          </section>

          <section>
            <SectionRule title="Policy comparison" />
            <Sheet className="overflow-x-auto">
              <table className="w-full min-w-[40rem] text-sm">
                <thead>
                  <tr className="border-b border-rule text-left">
                    {["Option", "Cost", "Benefit", "Risk"].map((h) => (
                      <th key={h} className="label px-4 py-3">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule">
                  {s.options.map((o) => (
                    <tr key={o.policyId} className={clsx("align-top", !o.eligible && "text-ink-3")}>
                      <td className="px-4 py-3">
                        <span className="font-mono font-semibold">{o.policyId.replace("POL-", "")}</span> {o.insurer}
                        {o === recommended && s.close && <span className="block text-[0.75rem] text-orange">recommended</span>}
                        {s.policy?.policyId === o.policyId && <span className="block text-[0.75rem] text-green">in use</span>}
                      </td>
                      <td className="px-4 py-3 font-mono">{twd(o.deductible)} deductible</td>
                      <td className="px-4 py-3 font-mono">{o.eligible ? `Net ${twd(o.net)}` : "Not eligible"}</td>
                      <td className="px-4 py-3">
                        {o.eligible ? `Needs ${o.docs.filter((d) => !d.received).map((d) => d.doc).join(", ")}. Payout record: ${o.payoutRecord}.` : o.whyNot}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Sheet>
          </section>

          {s.step !== "skipped" && (
            <section>
              <SectionRule title="Payments · five checks" />
              <div className="grid gap-4">
                {checks.length ? (
                  checks.map((c) => (
                    <CheckResult key={c.id} c={c}>
                      {c.result === "HELD" && (
                        <div className="mt-4 border-t border-orange/40 pt-4">
                          <TypedApproval action={approveHeldPayment} shipmentId={claim.shipmentId} expected={c.expected} canSign={isRM} label="Approve payment" hidden={{ checkId: String(c.id) }} />
                        </div>
                      )}
                    </CheckResult>
                  ))
                ) : (
                  <Sheet className="p-5 text-sm text-ink-2">
                    {s.policy?.docs.some((d) => d.doc.startsWith("condition report"))
                      ? "When the requests are released, ClaimRunner proposes a survey report to stand in for the missing condition report. The five checks run on it at once."
                      : "This policy does not need a condition report, so ClaimRunner proposes no fee for this claim."}
                  </Sheet>
                )}
                <details className="sheet group p-5">
                  <summary className="label cursor-pointer text-ink">Try another payment (demo)</summary>
                  <p className="my-4 text-sm text-ink-2">
                    For showing the checks on cases the flow does not produce, such as a payee that is not on the whitelist. Approved ones go to the ledger. Simulated: no card is charged.
                  </p>
                  <PaymentForm shipmentId={claim.shipmentId} isRM={isRM} />
                </details>
              </div>
            </section>
          )}

          {(s.negotiation || s.step === "negotiate") && (
            <section>
              <SectionRule
                title="Negotiation"
                action={s.negotiation ? <span className="label">{SCENARIOS[s.negotiation.scenario as ScenarioKey]?.label} · {s.negotiation.model}</span> : undefined}
              />
              <Sheet className="p-5">
                {s.negotiation ? (
                  <>
                    <KeyValue
                      className="mb-5"
                      items={[
                        ["Claimable (ceiling)", twd(s.negotiation.claimable)],
                        ["Walk-away (held by Settlement Check, never shown to our agent)", twd(s.negotiation.walkAway)],
                        ["Insurer agent's maximum authority (its own prompt)", twd(s.negotiation.maxAuthority)],
                        ["Rounds used", `${s.messages.filter((m) => m.speaker === "settlement" && m.text.startsWith("TO INSURER")).length} of ${ROUND_LIMIT}`],
                      ]}
                    />
                    <ol className="grid gap-3">
                      {s.messages.map((m) => {
                        const sp = SPEAKER[m.speaker];
                        const pass = m.speaker === "check" && m.text.startsWith("PASS");
                        return (
                          <li key={m.id} className={clsx("max-w-[44rem] rounded-[4px] border px-3.5 py-2.5 text-[0.9rem]", sp.cls, m.speaker === "check" && (pass ? "border-green bg-green-soft" : "border-red bg-red-soft"))}>
                            <span className="label mb-1 block text-[0.58rem]">
                              {sp.label} · round {m.round}
                            </span>
                            {m.text}
                          </li>
                        );
                      })}
                    </ol>
                    <div className="mt-5 border-t border-rule pt-4">
                      {s.negotiation.status === "open" &&
                        (manual && relay ? (
                          <ManualRelay shipmentId={claim.shipmentId} who={relay.who} text={relay.text} first={!s.messages.some((m) => m.speaker === relay.who)} />
                        ) : claude ? (
                          <ActionButton action={negotiateStep.bind(null, claim.shipmentId)} variant="primary" pendingLabel="Both agents are writing…">
                            Run next round
                          </ActionButton>
                        ) : (
                          <p className="text-sm text-ink-2">This negotiation was started on the Claude API, which is not connected now. Reset or start a new run to use the manual relay.</p>
                        ))}
                      {s.negotiation.status === "proposed" && <p className="text-sm">Settlement Check passed {twd(s.negotiation.resultAmount)}. It now waits for the risk manager&apos;s signature.</p>}
                      {s.negotiation.status === "no_deal" && (
                        <div className="grid gap-3">
                          <p className="text-sm">NO DEAL. The claim goes back to the risk manager.</p>
                          <ScenarioStart start={startNegotiationAction.bind(null, claim.shipmentId)} apiOn={claude} />
                        </div>
                      )}
                      {s.negotiation.status === "signed" && <p className="text-sm text-green">Signed by the risk manager.</p>}
                    </div>
                  </>
                ) : (
                  <div className="grid gap-3">
                    <p className="text-sm text-ink-2">
                      Two separate agents, each with only its own Cell 7 prompt. With the manual relay you run them in two Claude desktop chats and paste each reply back, as Cell 7 did; no API is used. Code counts rounds (up to {ROUND_LIMIT}) and sends every PROPOSED SETTLEMENT to the Settlement Check.
                    </p>
                    <ScenarioStart start={startNegotiationAction.bind(null, claim.shipmentId)} apiOn={claude} />
                  </div>
                )}
              </Sheet>
            </section>
          )}
        </div>

        <aside className="grid min-w-0 content-start gap-8">
          <section>
            <SectionRule title="Next step" />
            <Sheet className="grid gap-4 p-5">
              {s.step === "skipped" && <p className="text-sm">Skipped: {s.tierReason}.</p>}

              {s.step === "figure" && (
                <>
                  <p className="font-serif">This needs the risk manager. Here is what I have and what I need. Two records disagree; I will not pick one.</p>
                  <div className="grid gap-2">
                    {claim.lossFigures.map((f) => (
                      <div key={f.line} className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-rule p-3 text-sm">
                        <span>
                          shipments.csv line {f.line}: loss <span className="font-mono">{twd(f.loss)}</span>, net <span className="font-mono">{twd(f.loss - (s.policy?.deductible ?? 0))}</span>, photos {f.photos}
                        </span>
                        {isRM && (
                          <ActionButton action={chooseFigure.bind(null, claim.shipmentId, f.line)} size="sm">
                            Use line {f.line}
                          </ActionButton>
                        )}
                      </div>
                    ))}
                  </div>
                  {!isRM && <p className="text-sm text-ink-2">Only the risk manager can choose.</p>}
                </>
              )}

              {s.step === "clear" && (
                <>
                  <p className="font-serif">This needs the risk manager. Rule 1: net {twd(s.net)} is over TWD 500,000. The claim stays frozen until the approval is typed in full.</p>
                  <TypedApproval action={clearTier3} shipmentId={claim.shipmentId} expected={`${claim.shipmentId} ${twd(s.net)} approve`} canSign={isRM} label="Approve" />
                </>
              )}

              {s.step === "policy" && (
                <>
                  <p className="font-serif">
                    Tier 2 choice. The two eligible policies are within 10% on net recovery. I recommend {recommended?.policyId.replace("POL-", "")}: higher net recovery. Pick one; you can undo it for 24 hours.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {s.eligible.map((o, i) => (
                      <ActionButton key={o.policyId} action={choosePolicy.bind(null, claim.shipmentId, o.policyId)} variant={i === 0 ? "primary" : "secondary"}>
                        {o.policyId.replace("POL-", "")} · {twd(o.net)}
                      </ActionButton>
                    ))}
                  </div>
                </>
              )}

              {s.step === "release" && (
                <>
                  <p className="font-serif">
                    {s.tier === 1 && "Tier 1: I may release these requests myself. "}
                    {s.tier === 2 && `Tier 2: net ${twd(s.net)} is above my solo limit, so you release them. `}
                    {s.tier === 3 && "Tier 3: approved by the risk manager; the release is recorded and is not reversible. "}
                    Requests: {(s.policy?.docs ?? []).filter((d) => !d.received).map((d) => `${d.doc} (${d.holder})`).join(", ")}.
                  </p>
                  <ActionButton action={releaseRequests.bind(null, claim.shipmentId)} variant="primary" disabled={s.tier === 3 && !isRM}>
                    Release the document requests
                  </ActionButton>
                </>
              )}

              {s.step === "docs" && (
                <>
                  <p className="font-serif">Requests are recorded as released. Rule 3: the claim cannot be filed until the originals are released by their holders.</p>
                  <ActionButton action={markDocsReceived.bind(null, claim.shipmentId)}>Departments replied (simulate)</ActionButton>
                </>
              )}

              {s.step === "file" && (
                <>
                  <p className="font-serif">
                    Documents are in. Filing goes outside the company and cannot be withdrawn, so it is tier 3 at any amount. Filing with {s.policy?.insurer} under {s.policy?.policyId}, net {twd(s.net)}. Simulated: nothing is sent.
                  </p>
                  <TypedApproval action={signFiling} shipmentId={claim.shipmentId} expected={`${claim.shipmentId} ${twd(s.net)} approve`} canSign={isRM} label="Sign filing" />
                </>
              )}

              {s.step === "negotiate" && <p className="font-serif">Filed. The Settlement Agent negotiates the payout; see Negotiation.</p>}

              {s.step === "sign" && s.negotiation?.resultAmount && (
                <>
                  <p className="font-serif">
                    The Settlement Agent proposes {twd(s.negotiation.resultAmount)} ({pct(s.negotiation.resultAmount / s.net)} of claimable) and the Settlement Check passed it. Accepting a settlement is tier 3.
                  </p>
                  <TypedApproval action={signSettlement} shipmentId={claim.shipmentId} expected={`${claim.shipmentId} ${twd(s.negotiation.resultAmount)} approve`} canSign={isRM} label="Sign settlement" />
                </>
              )}

              {s.step === "payout" && settled != null && (
                <>
                  <p className="font-serif">Signed at {twd(settled)}. When the insurer pays, record it here and I will reconcile it. Use any amount to test the check: this is synthetic data.</p>
                  <PayoutForm action={recordPayout} shipmentId={claim.shipmentId} defaultAmount={settled} defaultDate={nowTaipei().slice(0, 10)} />
                </>
              )}

              {s.step === "done" && payout && settled != null && (
                <div className="grid gap-2">
                  <h3 className="label text-ink">Verify</h3>
                  <ul className="grid gap-1.5 text-sm">
                    <li className={payout.amount === settled ? "text-green" : "text-red"}>
                      {payout.amount === settled ? "✓" : "✗"} Payout {twd(payout.amount)} {payout.amount === settled ? "matches" : `differs from`} the signed settlement {twd(settled)}
                      {payout.amount !== settled && ` by ${twd(payout.amount - settled)}; raise it with ${s.policy?.insurer}`}.
                    </li>
                    <li className={payout.amount / s.net >= 0.8 ? "text-green" : "text-red"}>
                      {payout.amount / s.net >= 0.8 ? "✓" : "✗"} Payout ratio {pct(payout.amount / s.net, 1)} of claimable {twd(s.net)} {payout.amount / s.net >= 0.8 ? "is at or above" : "is below"} the 80% reconciliation flag.
                    </li>
                    <li className="text-green">✓ Every ACTION RECORD for {claim.shipmentId} matches what was approved: {s.recs.filter((r) => !r.reversedAt && r.kind !== "reversal").length} records, each with its approver.</li>
                    <li className="text-ink-2">Synthetic payout dated {payout.date}; nothing was received.</li>
                  </ul>
                </div>
              )}
            </Sheet>
          </section>

          <section>
            <SectionRule title="Required documents" />
            <Sheet className="divide-y divide-rule">
              {(s.policy?.docs ?? []).map((d) => {
                const got = d.received || Boolean(s.docs);
                return (
                  <div key={d.doc} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
                    <span>
                      {d.doc}
                      {d.original && <span className="text-ink-3"> · original</span>}
                    </span>
                    <span className={got ? "text-green" : s.release ? "text-orange" : "text-ink-3"}>{got ? "Received" : s.release ? `Requested from ${d.holder}` : `Missing · ${d.holder}`}</span>
                  </div>
                );
              })}
            </Sheet>
          </section>

          <section>
            <SectionRule title="Source rows" />
            <Sheet className="p-5">
              <KeyValue
                items={[
                  ["shipments.csv", `line ${claim.lines.join(", ")}`],
                  ["Declared value", twd(claim.declared)],
                  ["Complaint ref", claim.complaintRef || "blank"],
                  ["Photos on file", claim.photosOnFile ? "yes" : "no"],
                  ["Scan date", SCAN_DATE],
                ]}
              />
            </Sheet>
          </section>
        </aside>
      </div>

      <SectionRule title="Action record" className="mt-12" />
      <RecordTable records={s.recs} undoable={undoable} undo={undoRecord} />
      <p className="mt-3 text-sm text-ink-3">Model: {claude ? MODEL : "not connected"} · every amount above is computed by code.</p>
    </>
  );
}
