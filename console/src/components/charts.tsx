"use client";

import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export type Series = { key: string; label: string; color: string; stack?: string; dashed?: boolean };
type Row = Record<string, string | number | null>;
type Fmt = "twd" | "pct" | "days" | "count";

function format(v: number | null | undefined, f: Fmt, compact = false) {
  if (v == null || Number.isNaN(v)) return "—";
  if (f === "pct") return `${Math.round(v * 100)}%`;
  if (f === "days") return `${Math.round(v)} d`;
  if (f === "count") return Math.round(v).toLocaleString("en-US");
  if (compact) {
    const a = Math.abs(v);
    if (a >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
    if (a >= 1000) return `${Math.round(v / 1000)}k`;
    return `${Math.round(v)}`;
  }
  return `TWD ${Math.round(v).toLocaleString("en-US")}`;
}

const axis = { fontSize: 11, fill: "var(--ink-3)", fontFamily: "var(--font-mono)" };

function ChartTooltip({ active, payload, label, series, fmt }: { active?: boolean; payload?: { dataKey: string; value: number }[]; label?: string; series: Series[]; fmt: Fmt }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-[4px] border border-rule-strong bg-sheet px-3 py-2 text-[0.8rem] shadow-[var(--shadow-sheet)]">
      <div className="mb-1 font-mono text-[0.7rem] uppercase tracking-[0.1em] text-ink-2">{label}</div>
      {series.map((s) => {
        const p = payload.find((x) => x.dataKey === s.key);
        if (!p) return null;
        return (
          <div key={s.key} className="flex items-center justify-between gap-6">
            <span className="flex items-center gap-2 text-ink">
              <span className="size-2.5 rounded-[2px]" style={{ background: s.color }} />
              {s.label}
            </span>
            <span className="num font-mono text-ink">{format(p.value, fmt)}</span>
          </div>
        );
      })}
    </div>
  );
}

function LegendRow({ series }: { series: Series[] }) {
  if (series.length < 2) return null;
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 text-[0.8rem] text-ink-2">
      {series.map((s) => (
        <li key={s.key} className="flex items-center gap-2">
          <span className="h-2.5 w-3.5 rounded-[2px]" style={{ background: s.color, opacity: s.dashed ? 0.6 : 1 }} />
          {s.label}
        </li>
      ))}
    </ul>
  );
}

export function ChartCard({
  title,
  note,
  data,
  xKey,
  series,
  kind,
  fmt = "twd",
  reference,
  height = 260,
}: {
  title: string;
  note?: string;
  data: Row[];
  xKey: string;
  series: Series[];
  kind: "bar" | "line";
  fmt?: Fmt;
  reference?: { value: number; label: string };
  height?: number;
}) {
  const [table, setTable] = useState(false);
  return (
    <figure className="sheet flex min-w-0 flex-col p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <figcaption className="font-sans text-[1.05rem] font-bold">{title}</figcaption>
          {note && <p className="mt-1 text-sm text-ink-2">{note}</p>}
        </div>
        <button type="button" onClick={() => setTable((t) => !t)} className="label shrink-0 rounded-[3px] px-2 py-1 text-[0.62rem] hover:bg-paper-sunk hover:text-ink" aria-pressed={table}>
          {table ? "Chart" : "Table"}
        </button>
      </div>
      <div className="mt-3">
        <LegendRow series={series} />
      </div>
      {table ? (
        <div className="mt-3 max-h-[20rem] overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-sheet">
              <tr className="border-b border-rule">
                <th className="label px-2 py-2 text-left text-[0.62rem] font-normal">{xKey === "month" ? "Month" : "Period"}</th>
                {series.map((s) => (
                  <th key={s.key} className="label px-2 py-2 text-right text-[0.62rem] font-normal">
                    {s.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((r) => (
                <tr key={String(r[xKey])} className="border-b border-rule last:border-0">
                  <td className="px-2 py-1.5 font-mono text-[0.75rem]">{r[xKey]}</td>
                  {series.map((s) => (
                    <td key={s.key} className="num px-2 py-1.5 text-right font-mono text-[0.75rem]">
                      {format(r[s.key] as number, fmt)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-3 min-w-0" style={{ height }}>
          <ResponsiveContainer width="100%" height="100%">
            {kind === "bar" ? (
              <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap="18%">
                <CartesianGrid vertical={false} stroke="var(--rule)" />
                <XAxis dataKey={xKey} tick={axis} tickLine={false} axisLine={{ stroke: "var(--rule-strong)" }} interval="preserveStartEnd" minTickGap={18} />
                <YAxis tick={axis} tickLine={false} axisLine={false} width={46} tickFormatter={(v) => format(v, fmt, true)} />
                <Tooltip cursor={{ fill: "var(--paper-sunk)", opacity: 0.7 }} content={<ChartTooltip series={series} fmt={fmt} />} />
                {series.map((s, i) => {
                  const last = !series.slice(i + 1).some((x) => x.stack && x.stack === s.stack);
                  return <Bar key={s.key} dataKey={s.key} stackId={s.stack} fill={s.color} stroke="var(--sheet)" strokeWidth={s.stack ? 1 : 0} radius={!s.stack || last ? [3, 3, 0, 0] : 0} maxBarSize={28} />;
                })}
                {reference && <ReferenceLine y={reference.value} stroke="var(--ink-2)" strokeDasharray="3 4" label={{ value: reference.label, position: "insideTopRight", fill: "var(--ink-2)", fontSize: 11, fontFamily: "var(--font-mono)" }} />}
                <Legend content={() => null} />
              </BarChart>
            ) : (
              <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--rule)" />
                <XAxis dataKey={xKey} tick={axis} tickLine={false} axisLine={{ stroke: "var(--rule-strong)" }} interval="preserveStartEnd" minTickGap={18} />
                <YAxis tick={axis} tickLine={false} axisLine={false} width={46} tickFormatter={(v) => format(v, fmt, true)} domain={fmt === "pct" ? [0.4, 1] : ["auto", "auto"]} />
                <Tooltip cursor={{ stroke: "var(--ink-3)", strokeDasharray: "3 3" }} content={<ChartTooltip series={series} fmt={fmt} />} />
                {reference && <ReferenceLine y={reference.value} stroke="var(--ink-2)" strokeDasharray="3 4" label={{ value: reference.label, position: "insideBottomRight", fill: "var(--ink-2)", fontSize: 11, fontFamily: "var(--font-mono)" }} />}
                {series.map((s) => (
                  <Line key={s.key} dataKey={s.key} type="linear" stroke={s.color} strokeWidth={2} strokeDasharray={s.dashed ? "5 4" : undefined} dot={false} activeDot={{ r: 5, stroke: "var(--sheet)", strokeWidth: 2 }} connectNulls />
                ))}
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </figure>
  );
}
