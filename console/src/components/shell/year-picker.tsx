"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import clsx from "clsx";
import { YEAR_COOKIE, YEARS } from "@/lib/period";

/** Pages that read the header year. Analytics compares years on its own; detail pages don't filter. */
const SCOPED = ["/", "/claims", "/costs", "/billing"];

export function YearPicker({ year }: { year: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  if (!SCOPED.includes(pathname)) return null;
  return (
    <div className="flex items-center gap-3" aria-busy={pending}>
      <span className="label text-[0.66rem]">Year</span>
      <div role="radiogroup" aria-label="Year" className="flex rounded-[5px] border border-rule-strong bg-sheet p-0.5">
        {YEARS.map((y) => (
          <button
            key={y}
            type="button"
            role="radio"
            aria-checked={y === year}
            onClick={() => {
              document.cookie = `${YEAR_COOKIE}=${y}; path=/; max-age=31536000; samesite=lax`;
              start(() => router.refresh());
            }}
            className={clsx(
              "h-9 rounded-[3px] px-4 font-mono text-[0.85rem] transition-colors",
              y === year ? "bg-ink font-semibold text-paper" : "text-ink-2 hover:bg-paper-sunk hover:text-ink",
            )}
          >
            {y}
          </button>
        ))}
      </div>
    </div>
  );
}
