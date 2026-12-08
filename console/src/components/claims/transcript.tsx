import clsx from "clsx";
import type { Message } from "@/db/schema";
import { dateTime } from "@/lib/format";
import { BotIcon, LandmarkIcon, ShieldCheckIcon, UserIcon, NotebookPenIcon, InfoIcon } from "@/components/icons";

const STYLE: Record<string, { side: "left" | "right" | "center"; label: string; tone: string; Icon: typeof BotIcon }> = {
  settlement: { side: "right", label: "Settlement Agent", tone: "border-[#b58f12] bg-yellow-soft", Icon: BotIcon },
  rm: { side: "right", label: "Risk manager", tone: "border-green bg-green-soft", Icon: UserIcon },
  insurer: { side: "left", label: "Insurer", tone: "border-rule-strong/40 bg-sheet", Icon: LandmarkIcon },
  check: { side: "center", label: "Settlement Check", tone: "", Icon: ShieldCheckIcon },
  relay: { side: "center", label: "Relay", tone: "", Icon: InfoIcon },
  rm_note: { side: "center", label: "Private note", tone: "", Icon: NotebookPenIcon },
};

export function Transcript({ messages }: { messages: Message[] }) {
  return (
    <ol className="space-y-3" aria-label="Negotiation transcript">
      {messages.map((m, idx) => {
        const s = STYLE[m.speaker] ?? STYLE.relay;
        const showRound = m.round > 0 && (idx === 0 || messages[idx - 1].round !== m.round);
        const tone = m.speaker === "check" ? (m.text.startsWith("PASS") ? "pass" : "fail") : null;
        return (
          <li key={m.id}>
            {showRound && (
              <div className="my-5 flex items-center gap-3" aria-hidden>
                <span className="h-px flex-1 bg-rule" />
                <span className="label text-[0.62rem]">Round {m.round}</span>
                <span className="h-px flex-1 bg-rule" />
              </div>
            )}
            {s.side === "center" ? (
              <div
                className={clsx(
                  "mx-auto flex max-w-[44rem] items-start gap-2.5 rounded-[4px] border px-3 py-2 text-[0.85rem]",
                  tone === "pass" && "border-green bg-green-soft",
                  tone === "fail" && "border-red bg-red-soft",
                  m.speaker === "rm_note" && "border-dashed border-green bg-transparent",
                  !tone && m.speaker !== "rm_note" && "border-rule bg-paper-sunk/60 text-ink-2",
                )}
              >
                <s.Icon size={16} className="mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <span className="font-mono text-[0.68rem] uppercase tracking-[0.1em]">{m.speaker === "rm_note" ? `Note · ${m.author}` : s.label}</span>
                  <p className="font-mono text-[0.8rem] leading-relaxed text-ink">{m.text}</p>
                </div>
              </div>
            ) : (
              <div className={clsx("flex gap-3", s.side === "right" && "flex-row-reverse")}>
                <span className={clsx("mt-1 grid size-8 shrink-0 place-items-center rounded-full border", s.tone)}>
                  <s.Icon size={16} />
                </span>
                <div className={clsx("max-w-[42rem] rounded-[6px] border px-4 py-3", s.tone)}>
                  <div className="mb-1 flex flex-wrap items-baseline gap-x-3 text-[0.75rem] text-ink-2">
                    <span className="font-semibold text-ink">{m.speaker === "insurer" ? m.author : m.speaker === "rm" ? m.author : s.label}</span>
                    <span className="font-mono">{dateTime(m.at)}</span>
                  </div>
                  <p className="font-serif text-[0.98rem] leading-relaxed">{m.text.replace(/^TO INSURER: /, "")}</p>
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
