import Link from "next/link";
import clsx from "clsx";
import type { ComponentProps, ReactNode } from "react";
import { ArrowRightIcon } from "@/components/icons";
import { OUTCOME_COLOR, OUTCOME_LABEL, STATUS_COLOR, STATUS_LABEL } from "@/lib/format";
import type { ClaimOutcome, ClaimStatus } from "@/db/schema";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const buttonBase =
  "inline-flex items-center justify-center gap-2.5 rounded-[4px] border font-mono text-[0.78rem] uppercase tracking-[0.12em] transition-[background-color,transform,box-shadow] duration-150 ease-out active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap";
const buttonVariant: Record<ButtonVariant, string> = {
  primary: "border-rule-strong bg-yellow text-[#1c1a16] hover:bg-[#f5cd4f] shadow-[0_1px_0_rgb(28_26_22/0.35)]",
  secondary: "border-rule-strong bg-transparent text-ink hover:bg-paper-sunk",
  ghost: "border-transparent bg-transparent text-ink-2 hover:bg-paper-sunk hover:text-ink",
  danger: "border-red bg-red text-white hover:brightness-110",
};
const buttonSize = { sm: "h-8 px-3", md: "h-10 px-4", lg: "h-12 px-5 text-[0.82rem]" };

export function buttonClass(variant: ButtonVariant = "secondary", size: keyof typeof buttonSize = "md", extra?: string) {
  return clsx(buttonBase, buttonVariant[variant], buttonSize[size], extra);
}

export function Button({
  variant = "secondary",
  size = "md",
  arrow,
  className,
  children,
  ...props
}: ComponentProps<"button"> & { variant?: ButtonVariant; size?: keyof typeof buttonSize; arrow?: boolean }) {
  return (
    <button className={buttonClass(variant, size, className)} {...props}>
      {children}
      {arrow && <ArrowRightIcon size={16} />}
    </button>
  );
}

export function ButtonLink({
  variant = "secondary",
  size = "md",
  arrow,
  className,
  children,
  ...props
}: ComponentProps<typeof Link> & { variant?: ButtonVariant; size?: keyof typeof buttonSize; arrow?: boolean }) {
  return (
    <Link className={buttonClass(variant, size, className)} {...props}>
      {children}
      {arrow && <ArrowRightIcon size={16} />}
    </Link>
  );
}

export function Dot({ color, className }: { color: string; className?: string }) {
  return <span aria-hidden className={clsx("inline-block size-2.5 shrink-0 rounded-full", className)} style={{ background: color }} />;
}

export function StatusTag({ status }: { status: ClaimStatus }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm text-ink">
      <Dot color={STATUS_COLOR[status]} />
      {STATUS_LABEL[status]}
    </span>
  );
}

export function OutcomeTag({ outcome }: { outcome: ClaimOutcome | null }) {
  if (!outcome) return <span className="text-sm text-ink-3">Open</span>;
  return (
    <span className="text-sm font-medium" style={{ color: OUTCOME_COLOR[outcome] }}>
      {OUTCOME_LABEL[outcome]}
    </span>
  );
}

export function Badge({ children, tone = "ink", className }: { children: ReactNode; tone?: "ink" | "yellow" | "green" | "orange" | "blue" | "red" | "teal"; className?: string }) {
  const tones: Record<string, string> = {
    ink: "border-rule-strong text-ink-2",
    yellow: "border-[#b58f12] bg-yellow-soft text-ink",
    green: "border-green text-green bg-green-soft",
    orange: "border-orange text-ink bg-orange-soft",
    blue: "border-blue text-blue bg-blue-soft",
    red: "border-red text-red bg-red-soft",
    teal: "border-teal text-ink bg-teal-soft",
  };
  return (
    <span className={clsx("inline-flex h-6 items-center gap-1.5 rounded-[3px] border px-2 font-mono text-[0.66rem] uppercase tracking-[0.1em] whitespace-nowrap", tones[tone], className)}>
      {children}
    </span>
  );
}

export function ClaimRunnerBadge({ used }: { used: boolean }) {
  return used ? (
    <Badge tone="yellow">ClaimRunner</Badge>
  ) : (
    <Badge tone="ink" className="text-ink-3">
      Manual
    </Badge>
  );
}

export function SectionRule({ title, action, className, id }: { title: string; action?: ReactNode; className?: string; id?: string }) {
  return (
    <div className={clsx("mb-4 flex items-center gap-4", className)}>
      <h2 id={id} className="label shrink-0 text-ink">
        {title}
      </h2>
      <div className="h-px flex-1 bg-rule-strong/60" />
      {action}
    </div>
  );
}

export function Sheet({ children, className, ...rest }: ComponentProps<"section">) {
  return (
    <section className={clsx("sheet", className)} {...rest}>
      {children}
    </section>
  );
}

export function PageHeader({ title, lede, color, actions, meta }: { title: string; lede?: ReactNode; color: string; actions?: ReactNode; meta?: ReactNode }) {
  return (
    <header className="mb-10 grid gap-6 border-b border-rule-strong pb-8 lg:grid-cols-[1fr_auto] lg:items-end">
      <div className="min-w-0">
        <div className="mb-5 flex items-center gap-3">
          <span aria-hidden className="h-6 w-10 rounded-r-[5px] border border-l-0 border-rule-strong" style={{ background: color }} />
          {meta}
        </div>
        <h1 className="display text-[clamp(2.6rem,6vw,4.75rem)] text-ink">{title}</h1>
        {lede && <p className="mt-4 max-w-[62ch] font-serif text-[1.15rem] leading-relaxed text-ink-2">{lede}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
    </header>
  );
}

export function Stat({ label, value, sub, children }: { label: string; value: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="sheet flex min-h-[8.5rem] flex-col justify-between gap-3 p-5">
      <div className="label">{label}</div>
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="num font-sans text-[2.15rem] font-bold leading-none tracking-tight [font-stretch:80%]">{value}</div>
          {sub && <div className="mt-2 text-sm text-ink-2">{sub}</div>}
        </div>
        {children}
      </div>
    </div>
  );
}

/** Tiny bar history in the reference's yellow; used only on real monthly series. */
export function Bars({ values, color = "var(--yellow)", label }: { values: number[]; color?: string; label: string }) {
  const max = Math.max(1, ...values);
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${values.length * 9} 48`} className="h-12 w-auto shrink-0" preserveAspectRatio="none">
      {values.map((v, i) => {
        const h = Math.max(2, (v / max) * 46);
        return <rect key={i} x={i * 9} y={48 - h} width={6} height={h} fill={color} rx={0.5} />;
      })}
    </svg>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-[6px] border border-dashed border-rule-strong/60 px-6 py-12 text-center">
      <p className="font-sans text-lg font-semibold">{title}</p>
      {children && <div className="mx-auto mt-2 max-w-[52ch] font-serif text-ink-2">{children}</div>}
    </div>
  );
}

export function KeyValue({ items, className }: { items: [string, ReactNode][]; className?: string }) {
  return (
    <dl className={clsx("divide-y divide-rule", className)}>
      {items.map(([k, v]) => (
        <div key={k} className="flex items-baseline justify-between gap-6 py-2.5">
          <dt className="text-sm text-ink-2">{k}</dt>
          <dd className="num text-right text-sm font-medium text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
