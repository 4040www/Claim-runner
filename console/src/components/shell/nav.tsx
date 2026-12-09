"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { BotIcon } from "@/components/icons";
import { buttonClass } from "@/components/ui";

type S = { href: string; short: string; color: string; count?: number };
type G = { key: string; label: string; sections: S[] };

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export function SectionNav({ groups }: { groups: G[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Sections" className="-mx-1 overflow-x-auto">
      <div className="flex min-w-max items-center gap-2 py-2">
        {groups.map((g, gi) => (
          <div key={g.key} className={clsx("flex items-center gap-1", gi > 0 && "border-l border-rule-strong/40 pl-3")}>
            <span className="label mr-1 px-1 text-[0.58rem] text-ink-3">{g.label}</span>
            <ul className="flex gap-1" aria-label={g.label}>
              {g.sections.map((s) => {
                const active = isActive(pathname, s.href);
                return (
                  <li key={s.href}>
                    <Link
                      href={s.href}
                      aria-current={active ? "page" : undefined}
                      className={clsx(
                        "relative flex h-10 items-center gap-2.5 rounded-[4px] px-3 font-mono text-[0.74rem] uppercase tracking-[0.12em] transition-colors",
                        active ? "bg-sheet text-ink" : "text-ink-2 hover:bg-paper-sunk hover:text-ink",
                      )}
                    >
                      <span aria-hidden className="size-2.5 rounded-[2px]" style={{ background: s.color }} />
                      {s.short}
                      {!!s.count && (
                        <span className="num rounded-full bg-orange px-1.5 py-px font-mono text-[0.66rem] font-semibold tracking-normal text-[#1c1a16]" aria-label={`${s.count} waiting`}>
                          {s.count}
                        </span>
                      )}
                      {active && <span aria-hidden className="absolute inset-x-3 -bottom-[3px] h-[3px] rounded-full" style={{ background: s.color }} />}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </nav>
  );
}

/** The agent's own entry, next to the kill switch that stops it. */
export function AgentLink() {
  const active = usePathname().startsWith("/agent");
  return (
    <Link href="/agent" aria-current={active ? "page" : undefined} className={buttonClass(active ? "primary" : "secondary", "md")}>
      <BotIcon size={16} /> Agent
    </Link>
  );
}
