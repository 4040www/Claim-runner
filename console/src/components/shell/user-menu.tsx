"use client";

import Link from "next/link";
import { signOutAction } from "@/app/actions";
import { ChevronDownIcon, LogOutIcon, UsersIcon } from "@/components/icons";

export function UserMenu({ name, role, email, isAdmin }: { name: string; role: string; email: string; isAdmin: boolean }) {
  const initials = name.split(" ").map((p) => p[0]).slice(0, 2).join("");
  return (
    <details className="group relative">
      <summary className="flex h-10 cursor-pointer list-none items-center gap-2.5 rounded-[4px] border border-rule-strong px-2.5 hover:bg-paper-sunk [&::-webkit-details-marker]:hidden">
        <span className="grid size-7 place-items-center rounded-full bg-ink font-mono text-[0.68rem] text-paper">{initials}</span>
        <span className="hidden text-left leading-tight md:block">
          <span className="block text-sm font-semibold">{name}</span>
          <span className="block font-mono text-[0.62rem] uppercase tracking-[0.1em] text-ink-2">{role}</span>
        </span>
        <ChevronDownIcon size={16} className="text-ink-2 transition-transform group-open:rotate-180" />
      </summary>
      <div className="absolute right-0 z-40 mt-2 w-64 rounded-[6px] border border-rule-strong bg-sheet p-2 shadow-[var(--shadow-sheet)]">
        <div className="border-b border-rule px-3 py-2">
          <div className="text-sm font-semibold">{name}</div>
          <div className="truncate text-xs text-ink-2">{email}</div>
        </div>
        {isAdmin && (
          <Link href="/admin/users" className="mt-1 flex items-center gap-2.5 rounded-[4px] px-3 py-2 text-sm hover:bg-paper-sunk">
            <UsersIcon size={16} /> Users and access
          </Link>
        )}
        <form action={signOutAction}>
          <button className="flex w-full items-center gap-2.5 rounded-[4px] px-3 py-2 text-left text-sm hover:bg-paper-sunk">
            <LogOutIcon size={16} /> Sign out
          </button>
        </form>
      </div>
    </details>
  );
}
