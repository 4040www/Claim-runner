"use client";

import { useActionState } from "react";
import { saveCost, type CostState } from "@/app/actions";
import { Button } from "@/components/ui";
import type { MonthlyCost } from "@/db/schema";

const FIELDS: { name: keyof MonthlyCost; label: string; hint?: string; step?: string }[] = [
  { name: "claimsWorked", label: "Claims worked" },
  { name: "staffHours", label: "Staff hand-back hours", hint: "× TWD 600", step: "0.5" },
  { name: "haikuInput", label: "Haiku input tokens", hint: "Nightly scan" },
  { name: "haikuOutput", label: "Haiku output tokens" },
  { name: "sonnetInput", label: "Sonnet input tokens", hint: "Follow-ups and negotiation" },
  { name: "sonnetOutput", label: "Sonnet output tokens" },
  { name: "toolsCost", label: "Tools and data (TWD)", hint: "Hosting, storage, OCR" },
  { name: "paymentFees", label: "Payment fees (TWD)" },
  { name: "surveyFees", label: "Survey fees (TWD)", hint: "Pass-through at cost" },
];

export function CostForm({ initial, nextMonth }: { initial?: MonthlyCost; nextMonth: string }) {
  const [state, action, pending] = useActionState<CostState, FormData>(saveCost, {});
  return (
    <form action={action} className="grid gap-4" key={initial?.month ?? "new"}>
      <label className="grid gap-1.5">
        <span className="label text-[0.64rem]">Month</span>
        <input name="month" type="month" required defaultValue={initial?.month ?? nextMonth} className="field w-full" />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        {FIELDS.map((f) => (
          <label key={f.name} className="grid min-w-0 content-start gap-1.5">
            <span className="label truncate text-[0.64rem]" title={f.label}>{f.label}</span>
            <input name={f.name} type="number" min="0" step={f.step ?? "1"} required defaultValue={initial ? String(initial[f.name] ?? 0) : ""} className="field num w-full font-mono" />
            {f.hint && <span className="text-[0.75rem] text-ink-2">{f.hint}</span>}
          </label>
        ))}
      </div>
      <label className="grid gap-1.5">
        <span className="label text-[0.64rem]">Note</span>
        <input name="notes" defaultValue={initial?.notes ?? ""} className="field w-full" placeholder="Anything unusual this month" />
      </label>
      <p className="text-[0.8rem] text-ink-2">Model cost is computed from tokens at Claude list prices (Haiku USD 0.10 / 0.50, Sonnet USD 2 / 10 per 1M), × 3 for retries and Check passes, at TWD 32 per USD.</p>
      {state.error && (
        <p role="alert" className="text-sm text-red">
          {state.error}
        </p>
      )}
      {state.ok && <p className="text-sm font-medium text-green">Saved. Analytics now uses the new figures.</p>}
      <Button type="submit" variant="primary" arrow disabled={pending}>
        {pending ? "Saving…" : initial ? "Update month" : "Save month"}
      </Button>
    </form>
  );
}
