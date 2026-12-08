import type { Message } from "@/db/schema";
import { twd } from "@/lib/format";

/** Offers per round: our Settlement Agent (yellow) against the insurer (blue), with the walk-away and ceiling. */
export function OfferChart({ messages, ceiling, walkAway }: { messages: Message[]; ceiling: number; walkAway: number | null }) {
  const ours = messages.filter((m) => (m.speaker === "settlement" || m.speaker === "rm") && m.offer);
  const theirs = messages.filter((m) => m.speaker === "insurer" && m.offer);
  if (ours.length + theirs.length < 2) return null;
  const all = [...ours, ...theirs].map((m) => m.offer!);
  const lo = Math.min(...all, walkAway ?? Infinity) * 0.95;
  const hi = Math.max(...all, ceiling) * 1.02;
  const rounds = Math.max(...messages.map((m) => m.round), 1);
  const W = 640, H = 220, L = 86, R = 16, T = 14, B = 30;
  const x = (r: number) => L + ((r - 1) / Math.max(1, rounds - 1)) * (W - L - R);
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const path = (xs: Message[]) => xs.map((m, i) => `${i ? "L" : "M"}${x(m.round).toFixed(1)},${y(m.offer!).toFixed(1)}`).join(" ");
  const ticks = [lo, (lo + hi) / 2, hi].map((v) => Math.round(v / 1000) * 1000);
  return (
    <figure className="w-full">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Offers by round: our position versus the insurer's offers">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--rule)" />
            <text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--ink-3)" fontFamily="var(--font-mono)">
              {Math.round(t / 1000)}k
            </text>
          </g>
        ))}
        <line x1={L} x2={W - R} y1={y(ceiling)} y2={y(ceiling)} stroke="var(--ink-2)" strokeDasharray="2 4" />
        <text x={W - R} y={y(ceiling) - 5} textAnchor="end" fontSize="11" fill="var(--ink-2)" fontFamily="var(--font-mono)">CEILING {twd(ceiling)}</text>
        {walkAway && (
          <>
            <line x1={L} x2={W - R} y1={y(walkAway)} y2={y(walkAway)} stroke="var(--red)" strokeDasharray="6 4" />
            <text x={W - R} y={y(walkAway) + 14} textAnchor="end" fontSize="11" fill="var(--red)" fontFamily="var(--font-mono)">WALK-AWAY {twd(walkAway)}</text>
          </>
        )}
        {Array.from({ length: rounds }, (_, i) => (
          <text key={i} x={x(i + 1)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--ink-3)" fontFamily="var(--font-mono)">
            R{i + 1}
          </text>
        ))}
        <path d={path(theirs)} fill="none" stroke="var(--blue)" strokeWidth="2.5" />
        <path d={path(ours)} fill="none" stroke="#c99a0e" strokeWidth="2.5" />
        {theirs.map((m) => <circle key={m.id} cx={x(m.round)} cy={y(m.offer!)} r="4" fill="var(--blue)" />)}
        {ours.map((m) => <rect key={m.id} x={x(m.round) - 4} y={y(m.offer!) - 4} width="8" height="8" fill="var(--yellow)" stroke="#8a6a05" />)}
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-5 text-[0.8rem] text-ink-2">
        <span className="flex items-center gap-2"><span className="size-2.5 border border-[#8a6a05] bg-yellow" /> Our position</span>
        <span className="flex items-center gap-2"><span className="size-2.5 rounded-full bg-blue" /> Insurer&apos;s offer</span>
      </figcaption>
    </figure>
  );
}
