"use client";

import { useRef, useTransition } from "react";
import { setFrozen } from "@/app/actions";
import { Button } from "@/components/ui";
import { PowerIcon, SnowflakeIcon } from "@/components/icons";

export function FreezeControl({ frozen }: { frozen: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [pending, start] = useTransition();
  const confirm = () =>
    start(async () => {
      await setFrozen(!frozen);
      ref.current?.close();
    });
  return (
    <>
      <Button variant={frozen ? "primary" : "secondary"} size="md" onClick={() => ref.current?.showModal()} className={frozen ? "" : "border-red text-red hover:bg-red-soft"}>
        {frozen ? <PowerIcon size={16} /> : <SnowflakeIcon size={16} />}
        {frozen ? "Resume agents" : "Freeze ClaimRunner"}
      </Button>
      <dialog ref={ref} className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-[6px] border border-rule-strong bg-sheet p-0 text-ink shadow-[var(--shadow-sheet)] backdrop:bg-black/40">
        <div className="p-6">
          <h2 className="font-sans text-xl font-bold">{frozen ? "Resume both agents?" : "Freeze ClaimRunner?"}</h2>
          <p className="mt-3 font-serif text-ink-2">
            {frozen
              ? "The virtual-card token is reissued for this month and the negotiation relay starts again. Paused claims stay with whoever holds them."
              : "This revokes the virtual-card token and stops the negotiation relay for both ClaimRunner and the Settlement Agent. Open negotiations report NO DEAL to you. Use it when something looks wrong; you can resume at any time."}
          </p>
          <div className="mt-6 flex justify-end gap-3">
            <Button onClick={() => ref.current?.close()} variant="ghost">
              Cancel
            </Button>
            <Button onClick={confirm} variant={frozen ? "primary" : "danger"} disabled={pending}>
              {pending ? "Working…" : frozen ? "Resume agents" : "Freeze now"}
            </Button>
          </div>
        </div>
      </dialog>
    </>
  );
}
