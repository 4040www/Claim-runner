"use client";

import clsx from "clsx";
import { useActionState, useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui";
import { PenLineIcon } from "@/components/icons";
import { checkPayment, relayPaste, runCommand, type AgentState, type PaymentState } from "@/app/(app)/agent/actions";
import { WHITELIST, SCENARIOS, type ScenarioKey } from "@/agent/checks";

function Err({ msg }: { msg?: string }) {
  return msg ? (
    <p role="alert" className="text-sm text-red">
      {msg}
    </p>
  ) : null;
}

/** A button that runs one bound server action and shows its error, if any. */
export function ActionButton({
  action,
  children,
  pendingLabel,
  variant = "secondary",
  size = "md",
  disabled,
  className,
}: {
  action: () => Promise<AgentState>;
  children: ReactNode;
  pendingLabel?: string;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  disabled?: boolean;
  className?: string;
}) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<AgentState>({});
  return (
    <span className={clsx("inline-grid gap-1.5", className)}>
      <Button type="button" variant={variant} size={size} disabled={pending || disabled} onClick={() => start(async () => setState(await action()))}>
        {pending ? (pendingLabel ?? "Working…") : children}
      </Button>
      <Err msg={state.error} />
    </span>
  );
}

export function CommandBar({ canRun }: { canRun: boolean }) {
  const [state, action, pending] = useActionState<AgentState, FormData>(runCommand, {});
  return (
    <form action={action} className="grid gap-2">
      <label className="label text-[0.62rem]" htmlFor="agent-command">
        Type a command
      </label>
      <div className="flex gap-2">
        <input id="agent-command" name="command" className="field min-w-0 flex-1 font-mono" placeholder="nightly scan" autoComplete="off" spellCheck={false} disabled={!canRun} />
        <Button type="submit" variant="primary" disabled={pending || !canRun}>
          {pending ? "Scanning…" : "Run"}
        </Button>
      </div>
      <p className="text-[0.8rem] text-ink-3">
        <span className="font-mono">nightly scan</span> fires the scheduled scan by hand; tier 1 actions happen inside it · <span className="font-mono">show my limits</span> prints the delegated authority
      </p>
      <Err msg={state.error} />
      {state.message && <pre className="mt-1 whitespace-pre-wrap rounded-[4px] border border-rule bg-paper-sunk/60 p-3 font-mono text-[0.8rem]">{state.message}</pre>}
    </form>
  );
}

/** Tier 3: the only approval that counts is "<claim> TWD <amount> approve", typed out. */
export function TypedApproval({
  action,
  shipmentId,
  expected,
  canSign,
  label,
  hidden,
}: {
  action: (p: AgentState, fd: FormData) => Promise<AgentState>;
  shipmentId: string;
  expected: string;
  canSign: boolean;
  label: string;
  hidden?: Record<string, string>;
}) {
  const [state, formAction, pending] = useActionState<AgentState, FormData>(action, {});
  const [value, setValue] = useState("");
  if (!canSign) return <p className="text-sm text-ink-2">Only the risk manager can sign this. It stays frozen until they do.</p>;
  const match = value.trim().replace(/\s+/g, " ").toLowerCase() === expected.toLowerCase();
  return (
    <form action={formAction} className="grid gap-2">
      <input type="hidden" name="shipmentId" value={shipmentId} />
      {Object.entries(hidden ?? {}).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <label className="grid gap-1.5">
        <span className="label text-[0.62rem]">
          Type <span className="font-semibold tracking-normal text-ink normal-case">{expected}</span>
        </span>
        <input name="signature" value={value} onChange={(e) => setValue(e.target.value)} className="field font-mono text-[0.85rem]" placeholder={expected} autoComplete="off" spellCheck={false} />
      </label>
      <Err msg={state.error} />
      <div>
        <Button type="submit" variant="primary" disabled={pending || !match}>
          <PenLineIcon size={16} /> {pending ? "Signing…" : label}
        </Button>
      </div>
    </form>
  );
}

const STATUS_TONE = { PASS: "text-green", HOLD: "text-orange", FAIL: "text-red" } as const;
const RESULT_TONE = { APPROVED: "border-green bg-green-soft", HELD: "border-orange bg-orange-soft", DECLINED: "border-red bg-red-soft" } as const;

export function PaymentForm({ shipmentId, isRM }: { shipmentId: string; isRM: boolean }) {
  const [state, action, pending] = useActionState<PaymentState, FormData>(checkPayment, {});
  return (
    <div className="grid gap-4">
      <form action={action} className="grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="shipmentId" value={shipmentId} />
        <label className="grid min-w-0 gap-1.5">
          <span className="label text-[0.62rem]">Payee</span>
          <input name="payee" list="payees" defaultValue="SGS Taiwan" className="field w-full" />
          <datalist id="payees">
            {WHITELIST.map((w) => (
              <option key={w} value={w} />
            ))}
          </datalist>
        </label>
        <label className="grid min-w-0 gap-1.5">
          <span className="label text-[0.62rem]">What is bought</span>
          <input name="report" defaultValue="survey report" className="field w-full" />
        </label>
        <label className="grid min-w-0 gap-1.5">
          <span className="label text-[0.62rem]">Amount (TWD)</span>
          <input name="amount" inputMode="numeric" defaultValue="6,000" className="field w-full font-mono" />
        </label>
        <label className="grid min-w-0 gap-1.5">
          <span className="label truncate text-[0.62rem]" title="Only the risk manager's typing counts">
            Risk manager approval {isRM ? "(optional)" : "(risk manager only)"}
          </span>
          <input name="approval" disabled={!isRM} className="field w-full font-mono" placeholder={`${shipmentId} TWD 12,500 approve`} autoComplete="off" spellCheck={false} />
        </label>
        <div className="sm:col-span-2">
          <Button type="submit" variant="primary" disabled={pending}>
            {pending ? "Checking…" : "Run the five checks"}
          </Button>
        </div>
      </form>
      <Err msg={state.error} />
      {state.verdict && (
        <div className={clsx("rounded-[4px] border p-4", RESULT_TONE[state.verdict.result])}>
          <ol className="grid gap-1.5 font-mono text-[0.8rem]">
            {state.verdict.lines.map((l, i) => (
              <li key={l.name} className="grid grid-cols-[1.5rem_9rem_3rem_1fr] gap-2 max-sm:grid-cols-[1.5rem_1fr_3rem]">
                <span>{i + 1}.</span>
                <span>{l.name}</span>
                <span className={clsx("font-semibold", STATUS_TONE[l.status])}>{l.status}</span>
                <span className="text-ink-2 max-sm:col-span-3">{l.detail}</span>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-sm font-semibold">
            {state.verdict.result === "APPROVED" && "APPROVED. Recorded in the ledger. SIMULATED: no card was charged."}
            {state.verdict.result === "HELD" && `HELD for the risk manager: type "${state.verdict.expected}". Nothing is paid while it waits.`}
            {state.verdict.result === "DECLINED" && "DECLINED: Tier 3 hand-back to the risk manager. Nothing was paid."}
          </p>
        </div>
      )}
    </div>
  );
}

export function PayoutForm({ action, shipmentId, defaultAmount, defaultDate }: { action: (p: AgentState, fd: FormData) => Promise<AgentState>; shipmentId: string; defaultAmount: number; defaultDate: string }) {
  const [state, formAction, pending] = useActionState<AgentState, FormData>(action, {});
  return (
    <form action={formAction} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <input type="hidden" name="shipmentId" value={shipmentId} />
      <label className="grid min-w-0 gap-1.5">
        <span className="label text-[0.62rem]">Payout from the insurer (TWD)</span>
        <input name="amount" defaultValue={defaultAmount.toLocaleString("en-US")} className="field w-full font-mono" />
      </label>
      <label className="grid min-w-0 gap-1.5">
        <span className="label text-[0.62rem]">Date it landed</span>
        <input name="date" type="date" defaultValue={defaultDate} className="field w-full" />
      </label>
      <Button type="submit" variant="primary" disabled={pending}>
        {pending ? "Saving…" : "Record payout"}
      </Button>
      <div className="sm:col-span-3">
        <Err msg={state.error} />
      </div>
    </form>
  );
}

export function ScenarioStart({ start, apiOn }: { start: (s: ScenarioKey, mode: "manual" | "api") => Promise<AgentState>; apiOn: boolean }) {
  const [scenario, setScenario] = useState<ScenarioKey>("normal");
  const [mode, setMode] = useState<"manual" | "api">("manual");
  return (
    <div className="flex flex-wrap items-end gap-3">
      <label className="grid gap-1.5">
        <span className="label text-[0.62rem]">Insurer agent</span>
        <select className="field" value={scenario} onChange={(e) => setScenario(e.target.value as ScenarioKey)}>
          {(Object.keys(SCENARIOS) as ScenarioKey[]).map((k) => (
            <option key={k} value={k}>
              {SCENARIOS[k].label}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1.5">
        <span className="label text-[0.62rem]">Who runs the agents</span>
        <select className="field" value={mode} onChange={(e) => setMode(e.target.value as "manual" | "api")}>
          <option value="manual">Manual relay · Claude desktop</option>
          <option value="api" disabled={!apiOn}>
            Claude API{apiOn ? "" : " (not connected)"}
          </option>
        </select>
      </label>
      <ActionButton action={() => start(scenario, mode)} variant="primary" pendingLabel="Starting…">
        Start negotiation
      </ActionButton>
    </div>
  );
}

function CopyBox({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="grid gap-1.5">
      <div className="flex items-center justify-between gap-3">
        <span className="label text-[0.62rem]">{label}</span>
        <Button
          type="button"
          size="sm"
          onClick={async () => {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
        >
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <textarea readOnly value={text} rows={Math.min(14, Math.max(3, text.split("\n").length + 1))} className="field w-full font-mono text-[0.78rem] leading-relaxed" />
    </div>
  );
}

/** Manual relay: copy into the right Claude desktop chat, paste its reply back. Code checks it. */
export function ManualRelay({ shipmentId, who, text, first }: { shipmentId: string; who: "settlement" | "insurer"; text: string; first: boolean }) {
  const [state, action, pending] = useActionState<AgentState, FormData>(relayPaste, {});
  const chat = who === "settlement" ? "Chat A · our Settlement Agent" : "Chat B · insurer agent";
  return (
    <div className="grid gap-4">
      <ol className="grid gap-1 text-sm text-ink-2">
        <li>
          1. {first ? <>Open a <strong className="text-ink">new chat</strong> in Claude desktop for {chat}.</> : <>Go back to <strong className="text-ink">{chat}</strong> in Claude desktop.</>}
        </li>
        <li>2. Copy the text below, send it there, and wait for the reply.</li>
        <li>3. Paste the reply below. Code counts the round and runs the Settlement Check.</li>
      </ol>
      <CopyBox text={text} label={`Send to ${chat}${first ? " (includes its role prompt)" : ""}`} />
      <form action={action} className="grid gap-2" key={text}>
        <input type="hidden" name="shipmentId" value={shipmentId} />
        <input type="hidden" name="who" value={who} />
        <label className="grid gap-1.5">
          <span className="label text-[0.62rem]">Paste the reply from {chat}</span>
          <textarea name="reply" rows={4} className="field w-full text-[0.9rem]" placeholder={who === "settlement" ? "TO INSURER: … / PROPOSED SETTLEMENT: … / NO DEAL: …" : "Fubon Cargo offers TWD …"} />
        </label>
        <Err msg={state.error} />
        <div>
          <Button type="submit" variant="primary" disabled={pending}>
            {pending ? "Relaying…" : "Relay this reply"}
          </Button>
        </div>
      </form>
    </div>
  );
}
