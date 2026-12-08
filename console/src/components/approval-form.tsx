"use client";

import { useActionState, useState } from "react";
import { decideApproval, type DecideState } from "@/app/actions";
import { Button } from "@/components/ui";
import { PenLineIcon } from "@/components/icons";

export function ApprovalForm({ id, expected, canDecide, compact }: { id: number; expected: string; canDecide: boolean; compact?: boolean }) {
  const [state, action, pending] = useActionState<DecideState, FormData>(decideApproval, {});
  const [value, setValue] = useState("");
  if (!canDecide) return <p className="text-sm text-ink-2">Only the risk manager can sign this.</p>;
  if (state.ok) return <p className="text-sm font-medium text-green">Decision recorded.</p>;
  const match = value.trim().replace(/\s+/g, " ").toLowerCase() === expected.toLowerCase();
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="id" value={id} />
      <label className="grid gap-1.5">
        <span className="label text-[0.62rem]">
          Type <span className="font-semibold text-ink normal-case tracking-normal">{expected}</span> to sign
        </span>
        <input
          name="signature"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          className="field font-mono text-[0.85rem]"
          placeholder={expected}
          aria-invalid={Boolean(state.error)}
        />
      </label>
      {state.error && (
        <p role="alert" className="text-sm text-red">
          {state.error}
        </p>
      )}
      <div className={compact ? "flex flex-wrap gap-2" : "flex flex-wrap gap-3"}>
        <Button type="submit" name="decision" value="approve" variant="primary" disabled={pending || !match}>
          <PenLineIcon size={16} /> {pending ? "Signing…" : "Approve"}
        </Button>
        <Button type="submit" name="decision" value="reject" variant="secondary" disabled={pending}>
          Reject
        </Button>
      </div>
    </form>
  );
}
