"use client";

import { useTransition } from "react";
import { toggleTrack } from "@/app/actions";
import { Button } from "@/components/ui";
import { EyeIcon } from "@/components/icons";

export function TrackButton({ claimId, tracked, disabled }: { claimId: string; tracked: boolean; disabled?: boolean }) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant={tracked ? "secondary" : "primary"}
      disabled={pending || disabled}
      onClick={() => start(() => toggleTrack(claimId, !tracked))}
      title={disabled ? "Your role cannot track claims" : undefined}
    >
      <EyeIcon size={16} />
      {pending ? "Saving…" : tracked ? "Stop tracking" : "Track on the Desk"}
    </Button>
  );
}
