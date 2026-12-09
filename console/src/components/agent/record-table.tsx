import clsx from "clsx";
import { twd } from "@/lib/format";
import { Badge, Sheet } from "@/components/ui";
import { Undo2Icon } from "@/components/icons";
import type { ActionRecord } from "@/agent/store";
import type { AgentState } from "@/app/(app)/agent/actions";
import { ActionButton } from "./controls";

/** ACTION RECORD: date, action, amount, approved by, tier, undo by. */
export function RecordTable({ records, undoable, undo, showClaim }: { records: ActionRecord[]; undoable: number[]; undo: (id: number) => Promise<AgentState>; showClaim?: boolean }) {
  if (!records.length) return <Sheet className="px-5 py-5 text-sm text-ink-2">No ACTION RECORD yet.</Sheet>;
  return (
    <Sheet className="overflow-x-auto">
      <table className="w-full min-w-[56rem] text-sm">
        <thead>
          <tr className="border-b border-rule text-left">
            {["Date", ...(showClaim ? ["Claim"] : []), "Action", "Amount", "Approved by", "Tier", "Undo by"].map((h) => (
              <th key={h} className={clsx("label px-4 py-3", h === "Amount" && "text-right")}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-rule">
          {records.map((r) => (
            <tr key={r.id} className={clsx("align-top", r.reversedAt && "text-ink-3 line-through decoration-ink-3/60")}>
              <td className="px-4 py-2.5 font-mono whitespace-nowrap">{r.at}</td>
              {showClaim && <td className="px-4 py-2.5 font-mono">{r.shipmentId}</td>}
              <td className="px-4 py-2.5">{r.action}</td>
              <td className="num px-4 py-2.5 text-right font-mono whitespace-nowrap">{twd(r.amount)}</td>
              <td className="px-4 py-2.5">{r.approvedBy}</td>
              <td className="px-4 py-2.5">
                <Badge tone={r.tier === 1 ? "green" : r.tier === 2 ? "orange" : "red"}>Tier {r.tier}</Badge>
              </td>
              <td className="px-4 py-2.5 whitespace-nowrap no-underline">
                {r.reversedAt ? (
                  <span className="no-underline">Reversed {r.reversedAt}</span>
                ) : r.tier === 3 ? (
                  "Not reversible (tier 3)"
                ) : r.undoBy ? (
                  <span className="grid gap-1.5">
                    <span className="font-mono">{r.undoBy}</span>
                    {undoable.includes(r.id) && (
                      <ActionButton action={undo.bind(null, r.id)} size="sm" variant="ghost" pendingLabel="Undoing…">
                        <Undo2Icon size={14} /> Undo
                      </ActionButton>
                    )}
                  </span>
                ) : (
                  "—"
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Sheet>
  );
}
