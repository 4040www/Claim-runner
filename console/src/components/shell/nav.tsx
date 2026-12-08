"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";

type S = { href: string; short: string; color: string; count?: number };

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export function SectionNav({ sections }: { sections: S[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Sections" className="-mx-1 overflow-x-auto">
      <ul className="flex min-w-max gap-1 py-2">
        {sections.map((s) => {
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
    </nav>
  );
}
