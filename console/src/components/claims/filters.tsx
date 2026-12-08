"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { SearchIcon, XIcon } from "@/components/icons";

const YEARS = ["2026", "2025", "2024"];

export function ClaimFiltersBar({ insurers }: { insurers: { id: string; name: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [pending, start] = useTransition();

  const set = (key: string, value: string) => {
    const p = new URLSearchParams(sp.toString());
    if (value) p.set(key, value);
    else p.delete(key);
    p.delete("page");
    start(() => router.replace(`${pathname}?${p.toString()}`, { scroll: false }));
  };

  useEffect(() => {
    const t = setTimeout(() => {
      if ((sp.get("q") ?? "") !== q) set("q", q.trim());
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const active = ["year", "insurer", "cr", "outcome", "tier", "type", "q"].some((k) => sp.get(k));
  const select = (key: string, label: string, options: [string, string][]) => (
    <label className="grid min-w-0 gap-1.5">
      <span className="label text-[0.64rem]">{label}</span>
      <select className="field w-full min-w-0 pr-8" value={sp.get(key) ?? ""} onChange={(e) => set(key, e.target.value)}>
        <option value="">Any</option>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="mt-6 grid gap-4 rounded-[6px] border border-rule bg-paper-sunk/50 p-4 sm:grid-cols-2 lg:grid-cols-[minmax(14rem,1.6fr)_repeat(6,minmax(0,1fr))_auto]" aria-busy={pending}>
      <label className="grid gap-1.5 sm:col-span-2 lg:col-span-1">
        <span className="label text-[0.64rem]">Search</span>
        <span className="relative">
          <SearchIcon size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Claim, shipment, customer, route" className="field w-full pl-9" type="search" />
        </span>
      </label>
      {select("year", "Loss year", YEARS.map((y) => [y, y]))}
      {select("cr", "Handled by", [["yes", "ClaimRunner"], ["no", "Manual"]])}
      {select("insurer", "Insurer", insurers.map((i) => [i.id, i.name]))}
      {select("type", "Loss type", [["cargo", "Cargo"], ["fleet", "Fleet"], ["warehouse", "Warehouse"]])}
      {select("outcome", "Outcome", [["paid_full", "Paid in full"], ["paid_short", "Paid short"], ["no_deal", "No deal"], ["denied", "Denied"], ["withdrawn", "Withdrawn"]])}
      {select("tier", "Tier", [["1", "Tier 1 (≤ TWD 100k)"], ["2", "Tier 2"], ["3", "Tier 3 (> TWD 500k)"]])}
      <div className="flex items-end">
        <button
          type="button"
          disabled={!active}
          onClick={() => {
            setQ("");
            const p = new URLSearchParams();
            if (sp.get("status")) p.set("status", sp.get("status")!);
            start(() => router.replace(`${pathname}?${p.toString()}`, { scroll: false }));
          }}
          className="label flex h-10 items-center gap-1.5 rounded-[4px] px-2 hover:text-ink disabled:opacity-40"
        >
          <XIcon size={14} /> Clear
        </button>
      </div>
    </div>
  );
}
