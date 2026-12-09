import Link from "next/link";
import clsx from "clsx";
import { requirePermission } from "@/lib/session";
import { can } from "@/lib/permissions";
import { twd } from "@/lib/format";
import { getSystemState } from "@/db/queries";
import { Badge, Empty, KeyValue, PageHeader, SectionRule, Sheet } from "@/components/ui";
import { ArrowUpRightIcon } from "@/components/icons";
import { DELEGATED_AUTHORITY, DRAFTS_NEEDED_BY, FLOOR, SCAN_DATE } from "@/agent/engine";
import { checksFor, latestRun, payments, records } from "@/agent/store";
import { claimState, STEP_LABEL, canUndo, type ClaimState } from "@/agent/flow";
import { claudeAvailable, MODEL } from "@/agent/claude";
import { ActionButton, CommandBar } from "@/components/agent/controls";
import { RecordTable } from "@/components/agent/record-table";
import { TIER_TONE } from "@/components/agent/tier";
import { resetAgentAction, undoRecord, writeScanReport } from "./actions";

export const metadata = { title: "Agent" };


function ClaimLine({ s, extra }: { s: ClaimState; extra?: React.ReactNode }) {
  return (
    <Link href={`/agent/${s.claim.shipmentId}`} className="group grid grid-cols-[auto_1fr_auto] items-center gap-x-4 gap-y-1 px-5 py-3.5 hover:bg-paper-sunk/60">
      <Badge tone={TIER_TONE[s.tier]}>Tier {s.tier}</Badge>
      <span className="min-w-0">
        <span className="font-mono text-sm font-semibold">{s.claim.shipmentId}</span>{" "}
        <span className="text-sm text-ink-2">
          · {s.claim.customer} · {s.claim.goods}
        </span>
        <span className="block truncate text-sm text-ink-2">{extra ?? STEP_LABEL[s.step]}</span>
      </span>
      <span className="num flex items-center gap-2 font-mono text-sm">
        {twd(s.net)} <ArrowUpRightIcon size={14} className="text-ink-3 group-hover:text-ink" />
      </span>
    </Link>
  );
}

function List({ title, tone, items, empty }: { title: string; tone: string; items: React.ReactNode[]; empty: string }) {
  return (
    <Sheet className="min-w-0">
      <div className="flex items-center justify-between border-b border-rule px-5 py-3">
        <h3 className="label flex items-center gap-2 text-ink">
          <span className="size-2.5 rounded-full" style={{ background: tone }} /> {title}
        </h3>
        <span className="num font-mono text-sm">{items.length}</span>
      </div>
      <div className="divide-y divide-rule">{items.length ? items : <p className="px-5 py-5 text-sm text-ink-2">{empty}</p>}</div>
    </Sheet>
  );
}

export default async function AgentPage() {
  const user = await requirePermission("agent:run");
  const isRM = can(user.role, "approvals:decide");
  const { frozen } = await getSystemState();
  const run = latestRun();
  const claude = claudeAvailable();
  const ledger = payments();
  const checks = run ? checksFor(run.id) : [];

  const states = run ? run.result.claims.map((c) => claimState(run, c)) : [];
  const live = states.filter((s) => s.step !== "skipped");
  const recs = run ? records(run.id) : [];
  const doneRecs = recs.filter((r) => r.tier === 1 && r.kind === "release" && !r.reversedAt);
  const choice = live.filter((s) => s.step === "policy" || s.step === "release");
  const rm = live.filter((s) => ["figure", "clear", "file", "sign"].includes(s.step));
  const moving = live.filter((s) => ["docs", "negotiate", "payout", "done"].includes(s.step));
  const skipped = states.filter((s) => s.step === "skipped");
  const r = run?.result;

  return (
    <>
      <PageHeader
        title="ClaimRunner agent"
        color="var(--red)"
        meta={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone="ink">Prototype data · scan date {SCAN_DATE}</Badge>
            {claude ? <Badge tone="green">Claude connected · {MODEL}</Badge> : <Badge tone="orange">Code only · Claude not connected</Badge>}
          </span>
        }
        actions={isRM && run ? <ActionButton action={resetAgentAction} pendingLabel="Resetting…">Reset to a clean run</ActionButton> : undefined}
      />

      {frozen && (
        <p role="alert" className="mb-8 rounded-[4px] border border-red bg-red-soft px-4 py-3 text-sm">
          ClaimRunner is frozen. The scan, releases, payments and the negotiation relay are stopped until the risk manager resumes it.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Sheet className="grid content-start gap-5 p-5">
          <CommandBar canRun={!frozen} />
        </Sheet>
        <Sheet className="p-5">
          <h2 className="label mb-2 text-ink">Delegated authority</h2>
          <KeyValue items={DELEGATED_AUTHORITY.map(([k, v]) => [k, <span key={k} className="font-normal">{v}</span>])} />
        </Sheet>
      </div>

      {!run || !r ? (
        <div className="mt-10">
          <Empty title="No scan yet">Type “nightly scan” above. The scan reads shipments.csv, policies.csv and claims_log.csv from agent_docs/ and stops nothing it doesn’t have to.</Empty>
        </div>
      ) : (
        <>
          <SectionRule title={`Scan #${run.id} · ${run.at} · ${run.trigger}`} className="mt-12" />
          <p className="mb-6 font-serif text-ink-2">
            Loaded shipments.csv ({r.counts.shipments} rows), claims_log.csv ({r.counts.claimsLog}) and policies.csv ({r.counts.policies}). {r.damaged} damaged shipments up to {SCAN_DATE};{" "}
            {r.alreadyFiled.length} already in claims_log.csv ({r.alreadyFiled.map((a) => a.shipmentId).join(", ")}); {live.length} claimable; {skipped.length} skipped under {twd(FLOOR)}.
          </p>

          <div className="grid gap-5 xl:grid-cols-3">
            <List
              title="Done · tier 1"
              tone="var(--green)"
              empty="No tier 1 action in this run."
              items={doneRecs.map((d) => {
                const s = states.find((x) => x.claim.shipmentId === d.shipmentId)!;
                return <ClaimLine key={d.id} s={s} extra={`Requests recorded as released · undo by ${d.undoBy}`} />;
              })}
            />
            <List title="Needs your choice · tier 2" tone="var(--orange)" empty="Nothing waits for a choice." items={choice.map((s) => <ClaimLine key={s.claim.shipmentId} s={s} extra={`${STEP_LABEL[s.step]} · ${s.tierReason}`} />)} />
            <List title="Needs risk manager · tier 3" tone="var(--red)" empty="Nothing is frozen." items={rm.map((s) => <ClaimLine key={s.claim.shipmentId} s={s} extra={`${STEP_LABEL[s.step]} · ${s.rule ? `rule ${s.rule}: ` : ""}${s.tierReason}`} />)} />
          </div>

          {moving.length > 0 && (
            <>
              <SectionRule title="In motion" className="mt-10" />
              <Sheet className="divide-y divide-rule">
                {moving.map((s) => (
                  <ClaimLine key={s.claim.shipmentId} s={s} />
                ))}
              </Sheet>
            </>
          )}

          <SectionRule title="Options" className="mt-12" />
          <Sheet className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-sm">
              <thead>
                <tr className="border-b border-rule text-left">
                  <th className="label px-5 py-3">Option</th>
                  <th className="label px-5 py-3">Claims</th>
                  <th className="label px-5 py-3 text-right">Total net</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {r.options.map((o) => (
                  <tr key={o.key}>
                    <td className="px-5 py-3">
                      <span className="font-semibold">{o.key})</span> {o.label}
                      <span className="block text-ink-2">{o.assumption}</span>
                    </td>
                    <td className="px-5 py-3 font-mono">{o.ids.join(", ") || "none"}</td>
                    <td className="num px-5 py-3 text-right font-mono">{twd(o.total)}</td>
                  </tr>
                ))}
                <tr className="bg-paper-sunk/50">
                  <td className="px-5 py-3">Stopped, outside every total</td>
                  <td className="px-5 py-3 font-mono">{r.stopped.map((x) => `${x.shipmentId} (rule ${x.rule})`).join(", ")}</td>
                  <td className="num px-5 py-3 text-right font-mono">{r.stopped.map((x) => twd(x.net)).join(" · ")}</td>
                </tr>
              </tbody>
            </table>
          </Sheet>

          <SectionRule title="Scan report" className="mt-12" action={claude ? <ActionButton action={writeScanReport} size="sm" pendingLabel="Claude is writing…">{run.report ? "Rewrite" : "Write with Claude"}</ActionButton> : undefined} />
          <Sheet className="p-5">
            {run.report ? (
              <>
                <pre className="whitespace-pre-wrap font-serif text-[0.98rem] leading-relaxed">{run.report}</pre>
                <p className="label mt-4 text-[0.6rem]">Written by {run.reportModel} from the computed scan · numbers come from code</p>
              </>
            ) : claude ? (
              <p className="text-ink-2">Claude writes the morning report from this scan, in ClaimRunner&apos;s voice, using only the computed numbers.</p>
            ) : (
              <p className="text-ink-2">
                Needs Claude. Add <span className="font-mono">ANTHROPIC_API_KEY</span> to <span className="font-mono">console/.env.local</span> and restart. Everything else on this page runs without it.
              </p>
            )}
          </Sheet>

          <SectionRule title="Every claim in the scan" className="mt-12" />
          <Sheet className="overflow-x-auto">
            <table className="w-full min-w-[52rem] text-sm">
              <thead>
                <tr className="border-b border-rule text-left">
                  {["Shipment", "Line", "Loss", "Policy", "Net", "Tier", "Where it stands"].map((h) => (
                    <th key={h} className={clsx("label px-4 py-3", ["Loss", "Net"].includes(h) && "text-right")}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {states.map((s) => (
                  <tr key={s.claim.shipmentId} className={clsx(s.step === "skipped" && "text-ink-3")}>
                    <td className="px-4 py-2.5 font-mono">
                      <Link href={`/agent/${s.claim.shipmentId}`} className="underline decoration-rule underline-offset-4 hover:decoration-ink">
                        {s.claim.shipmentId}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 font-mono">{s.claim.lines.join(", ")}</td>
                    <td className="num px-4 py-2.5 text-right font-mono">{twd(s.loss)}</td>
                    <td className="px-4 py-2.5 font-mono">{s.policy?.policyId.replace("POL-", "") ?? "—"}</td>
                    <td className="num px-4 py-2.5 text-right font-mono">{twd(s.net)}</td>
                    <td className="px-4 py-2.5">{s.step === "skipped" ? "—" : <Badge tone={TIER_TONE[s.tier]}>Tier {s.tier}</Badge>}</td>
                    <td className="px-4 py-2.5">{s.step === "skipped" ? `Skipped: ${s.tierReason}` : STEP_LABEL[s.step]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Sheet>

          <SectionRule title={`Drafts · needed by ${DRAFTS_NEEDED_BY}`} className="mt-12" />
          <div className="grid gap-5 lg:grid-cols-2">
            {r.drafts.map((d) => (
              <Sheet key={d.dept} className="p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-sans text-lg font-bold">To {d.dept}</h3>
                  <Badge tone="yellow">Draft</Badge>
                </div>
                <ul className="grid gap-1.5 text-sm">
                  {d.items.map((i, k) => (
                    <li key={k}>
                      <span className="font-mono">{i.shipmentId}</span>: {i.doc} <span className="text-ink-3">(shipments.csv line {i.lines.join(", ")})</span>
                      {i.pendingRule && <span className="text-red"> · pending rule {i.pendingRule}</span>}
                    </li>
                  ))}
                </ul>
              </Sheet>
            ))}
          </div>

          <SectionRule title="Action record" className="mt-12" />
          <RecordTable records={recs} undoable={recs.filter((x) => x.shipmentId && canUndo(x, recs.filter((y) => y.shipmentId === x.shipmentId))).map((x) => x.id)} undo={undoRecord} showClaim />
        </>
      )}

      {checks.length > 0 && (
        <>
          <SectionRule title="Proposed payments · five checks each" className="mt-12" />
          <Sheet className="divide-y divide-rule">
            {checks.map((c) => (
              <Link key={c.id} href={`/agent/${c.shipmentId}`} className="group grid grid-cols-[auto_1fr_auto] items-center gap-4 px-5 py-3 text-sm hover:bg-paper-sunk/60">
                <Badge tone={c.result === "APPROVED" ? "green" : c.result === "HELD" ? "orange" : "red"}>{c.result}</Badge>
                <span className="min-w-0 truncate">
                  <span className="font-mono font-semibold">{c.shipmentId}</span> · {c.report} from {c.payee}
                  <span className="text-ink-2">
                    {" "}
                    · {c.result === "APPROVED" ? c.approvedBy : (JSON.parse(c.lines) as { status: string; detail: string }[]).filter((l) => l.status !== "PASS").map((l) => l.detail).join("; ")}
                  </span>
                </span>
                <span className="num font-mono">{twd(c.amount)}</span>
              </Link>
            ))}
          </Sheet>
        </>
      )}

      <SectionRule title="Payment ledger · simulated card statement" className="mt-12" />
      <Sheet className="overflow-x-auto">
        <table className="w-full min-w-[40rem] text-sm">
          <thead>
            <tr className="border-b border-rule text-left">
              {["Date", "Claim", "Payee", "For", "Amount", "Approved by"].map((h) => (
                <th key={h} className={clsx("label px-4 py-3", h === "Amount" && "text-right")}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {ledger.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-2.5 font-mono">{p.date}</td>
                <td className="px-4 py-2.5 font-mono">{p.shipmentId}</td>
                <td className="px-4 py-2.5">{p.payee}</td>
                <td className="px-4 py-2.5">{p.report}</td>
                <td className="num px-4 py-2.5 text-right font-mono">{twd(p.amount)}</td>
                <td className="px-4 py-2.5 text-ink-2">
                  {p.approvedBy}
                  {p.synthetic ? " · synthetic row" : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Sheet>
    </>
  );
}
