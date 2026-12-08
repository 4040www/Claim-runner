"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { postDeskMessage, setTakeover, toggleTrack } from "@/app/actions";
import { Button } from "@/components/ui";
import { HandIcon, Undo2Icon, EyeIcon } from "@/components/icons";

export function TakeoverButton({ claimId, takeover, canTakeover }: { claimId: string; takeover: boolean; canTakeover: boolean }) {
  const [pending, start] = useTransition();
  if (!canTakeover) return null;
  return (
    <Button variant={takeover ? "secondary" : "primary"} disabled={pending} onClick={() => start(() => setTakeover(claimId, !takeover))}>
      {takeover ? <Undo2Icon size={16} /> : <HandIcon size={16} />}
      {pending ? "Saving…" : takeover ? "Hand back to agent" : "Take over"}
    </Button>
  );
}

export function UntrackButton({ claimId }: { claimId: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <Button
      variant="ghost"
      disabled={pending}
      onClick={() =>
        start(async () => {
          await toggleTrack(claimId, false);
          router.replace("/desk");
        })
      }
    >
      <EyeIcon size={16} /> Stop tracking
    </Button>
  );
}

export function AddTracked({ options }: { options: { id: string; label: string }[] }) {
  const [value, setValue] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!value) return;
        start(async () => {
          await toggleTrack(value, true);
          router.replace(`/desk?claim=${value}`);
          setValue("");
        });
      }}
    >
      <label className="sr-only" htmlFor="track-add">
        Claim to track
      </label>
      <select id="track-add" className="field min-w-0 flex-1" value={value} onChange={(e) => setValue(e.target.value)}>
        <option value="">Track another open claim…</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
      <Button type="submit" disabled={!value || pending}>
        Track
      </Button>
    </form>
  );
}

export function Composer({ claimId, takeover, canMessage, canNote }: { claimId: string; takeover: boolean; canMessage: boolean; canNote: boolean }) {
  const [kind, setKind] = useState<"note" | "message">(takeover && canMessage ? "message" : "note");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const ref = useRef<HTMLFormElement>(null);
  if (!canNote) return null;
  const messaging = kind === "message" && takeover && canMessage;
  return (
    <form
      ref={ref}
      className="sheet grid gap-3 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setError(null);
        start(async () => {
          try {
            await postDeskMessage(fd);
            ref.current?.reset();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Could not save.");
          }
        });
      }}
    >
      <input type="hidden" name="claimId" value={claimId} />
      <input type="hidden" name="kind" value={messaging ? "message" : "note"} />
      <div role="radiogroup" aria-label="What to write" className="flex gap-1 rounded-[4px] bg-paper-sunk p-1">
        {(["note", "message"] as const).map((k) => {
          const disabled = k === "message" && (!takeover || !canMessage);
          return (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={kind === k}
              disabled={disabled}
              onClick={() => setKind(k)}
              title={disabled ? "Take over the negotiation first" : undefined}
              className={`flex-1 rounded-[3px] px-3 py-1.5 font-mono text-[0.7rem] tracking-[0.1em] uppercase ${kind === k ? "bg-sheet text-ink shadow-sm" : "text-ink-2"} disabled:opacity-40`}
            >
              {k === "note" ? "Private note" : "Message the insurer"}
            </button>
          );
        })}
      </div>
      <label className="sr-only" htmlFor={`compose-${claimId}`}>
        {messaging ? "Message to the insurer" : "Private note"}
      </label>
      <textarea
        id={`compose-${claimId}`}
        name="text"
        required
        rows={3}
        className="field min-h-24 resize-y font-serif text-[0.98rem]"
        placeholder={messaging ? "Write to the insurer's claims agent. Amounts as TWD 165,000." : "Only the risk team sees notes."}
      />
      {error && (
        <p role="alert" className="text-sm text-red">
          {error}
        </p>
      )}
      <div className="flex items-center justify-between gap-3">
        <p className="text-[0.78rem] text-ink-2">{messaging ? "Sent on the company's behalf. Nothing you write binds until you sign." : "Notes stay inside the console."}</p>
        <Button type="submit" variant={messaging ? "primary" : "secondary"} disabled={pending} arrow>
          {pending ? "Saving…" : messaging ? "Send" : "Add note"}
        </Button>
      </div>
    </form>
  );
}
