import Link from "next/link";
import clsx from "clsx";
import { listApprovals } from "@/db/queries";
import { requirePermission } from "@/lib/session";
import { can } from "@/lib/permissions";
import { Badge, Empty, PageHeader, SectionRule, Sheet } from "@/components/ui";
import { ApprovalForm } from "@/components/approval-form";
import { ago, date, twd } from "@/lib/format";

export const metadata = { title: "Approvals" };

const KIND_LABEL: Record<string, string> = {
  filing: "Filing",
  settlement: "Settlement",
  policy_choice: "Policy choice",
  payment: "Payment over TWD 10,000",
  high_value: "Net over TWD 500,000",
  conflict: "Conflicting records",
  missing_original: "Missing original",
};

export default async function ApprovalsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const user = await requirePermission("approvals:view");
  const { view } = await searchParams;
  const showHistory = view === "history";
  const pending = listApprovals("pending");
  const history = showHistory ? listApprovals("decided") : [];
  const canDecide = can(user.role, "approvals:decide");

  return (
    <>
      <PageHeader
        title="Approvals"
        color="var(--teal)"
        meta={<span className="label">Tier 2 and Tier 3 · claim ID + amount + “approve”</span>}
        lede="ClaimRunner and the Settlement Agent stop here. Filing, accepting a settlement, high-value claims, conflicting records and payments over TWD 10,000 all wait for the risk manager. An approval covers only the claim and amount it names."
      />

      <div className="mb-8 flex gap-2" role="tablist" aria-label="Approvals view">
        {[
          ["pending", `Waiting (${pending.length})`],
          ["history", "Decided"],
        ].map(([k, l]) => {
          const active = (k === "history") === showHistory;
          return (
            <Link
              key={k}
              role="tab"
              aria-selected={active}
              href={k === "history" ? "/approvals?view=history" : "/approvals"}
              className={clsx("flex h-11 items-center rounded-[4px] border px-4 text-sm", active ? "border-rule-strong bg-sheet font-semibold shadow-[var(--shadow-sheet)]" : "border-rule text-ink-2 hover:text-ink")}
            >
              {l}
            </Link>
          );
        })}
      </div>

      {!showHistory &&
        (pending.length === 0 ? (
          <Empty title="Nothing is waiting for a signature">New requests appear here after the nightly scan or when the Settlement Agent proposes a settlement.</Empty>
        ) : (
          <div className="grid gap-5 lg:grid-cols-2">
            {pending.map((a) => {
              const expected = `${a.claimId ?? "PAYMENT"} ${twd(a.amount)} approve`;
              return (
                <Sheet key={a.id} className="flex flex-col p-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={a.tier === 3 ? "red" : "orange"}>Tier {a.tier}</Badge>
                    <Badge tone="teal">{KIND_LABEL[a.kind] ?? a.kind}</Badge>
                    <span className="ml-auto text-[0.8rem] text-ink-2">
                      {a.requestedBy} · {ago(a.requestedAt)}
                    </span>
                  </div>
                  <h2 className="mt-4 font-sans text-xl font-bold">{a.title}</h2>
                  <p className="mt-2 flex-1 font-serif text-ink-2">{a.detail}</p>
                  <div className="mt-4 flex items-baseline justify-between border-t border-rule pt-4">
                    <span className="label text-[0.62rem]">Amount</span>
                    <span className="num font-sans text-2xl font-bold [font-stretch:80%]">{twd(a.amount)}</span>
                  </div>
                  {a.claimId && (
                    <Link href={`/claims/${a.claimId}`} className="label mt-2 hover:text-ink">
                      Open {a.claimId} →
                    </Link>
                  )}
                  <div className="mt-5">
                    <ApprovalForm id={a.id} expected={expected} canDecide={canDecide} />
                  </div>
                </Sheet>
              );
            })}
          </div>
        ))}

      {showHistory && (
        <>
          <SectionRule title="Most recent 120 decisions" />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[56rem] text-sm">
              <thead>
                <tr className="border-b border-rule-strong">
                  {["Decided", "Request", "Kind", "Amount", "Decision", "Signature"].map((h) => (
                    <th key={h} className={clsx("label px-3 py-3 text-left text-[0.64rem] font-normal", h === "Amount" && "text-right")}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {history.map((a) => (
                  <tr key={a.id} className="border-b border-rule">
                    <td className="num px-3 py-3 whitespace-nowrap text-ink-2">{date(a.decidedAt)}</td>
                    <td className="px-3 py-3">
                      {a.claimId ? (
                        <Link href={`/claims/${a.claimId}`} className="hover:underline">
                          {a.title}
                        </Link>
                      ) : (
                        a.title
                      )}
                    </td>
                    <td className="px-3 py-3 text-ink-2">{KIND_LABEL[a.kind] ?? a.kind}</td>
                    <td className="num px-3 py-3 text-right font-mono text-[0.8rem]">{twd(a.amount)}</td>
                    <td className="px-3 py-3">
                      <Badge tone={a.status === "approved" ? "green" : "red"}>{a.status}</Badge>
                    </td>
                    <td className="px-3 py-3 font-mono text-[0.75rem] text-ink-2">{a.signature ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
