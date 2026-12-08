"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";

type S = { href: string; label: string; short: string; color: string };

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
                {active && <span aria-hidden className="absolute inset-x-3 -bottom-[3px] h-[3px] rounded-full" style={{ background: s.color }} />}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** The binder's index tabs on the right edge: a second way into each section, colour-keyed to the nav. */
export function BinderTabs({ sections }: { sections: S[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Section index tabs" className="fixed top-0 right-0 bottom-0 hidden w-16 flex-col justify-center gap-1.5 lg:flex">
      {sections.map((s) => {
        const active = isActive(pathname, s.href);
        return (
          <Link
            key={s.href}
            href={s.href}
            tabIndex={-1}
            title={s.label}
            className={clsx(
              "group relative ml-auto flex h-[4.6rem] items-center justify-center rounded-l-[10px] border border-r-0 border-black/25 transition-[width] duration-200 ease-out",
              active ? "w-16" : "w-11 hover:w-14",
            )}
            style={{ background: s.color }}
          >
            <span className="font-mono text-[0.6rem] font-semibold uppercase tracking-[0.14em] text-[#1c1a16] [writing-mode:vertical-rl] rotate-180 mix-blend-normal">
              {s.short}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
