import Link from "next/link";
import type { ReactNode } from "react";
import { Info } from "lucide-react";
import { initials } from "@/lib/format";
import { LIFECYCLE_LABEL, TIER_LABEL, DIVISION_COLOR, DIVISION_NAME, type Lifecycle, type Tier, type Division } from "@/lib/types";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <div className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-accent">{eyebrow}</div>}
        <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-[28px]">{title}</h1>
        {description && <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-ink-2">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, subtitle, action, children, className, padded = true }: {
  title?: ReactNode; subtitle?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; padded?: boolean;
}) {
  return (
    <section className={cx("min-w-0 rounded-xl border border-line bg-surface/70", className)}>
      {(title || action) && (
        <header className="flex items-start justify-between gap-3 border-b border-line-soft px-4 py-3 sm:px-5">
          <div className="min-w-0">
            {title && <h2 className="text-sm font-medium text-ink">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-ink-3">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      <div className={padded ? "p-4 sm:p-5" : ""}>{children}</div>
    </section>
  );
}

export function Hint({ text }: { text: string }) {
  return (
    <span className="group relative inline-flex align-middle">
      <Info aria-label={text} className="h-3.5 w-3.5 cursor-help text-ink-3 hover:text-ink-2" tabIndex={0} />
      <span role="tooltip" className="pointer-events-none absolute left-1/2 top-5 z-30 hidden w-64 -translate-x-1/2 rounded-lg border border-line bg-elevated px-3 py-2 text-xs font-normal normal-case leading-relaxed tracking-normal text-ink-2 shadow-xl group-hover:block group-focus-within:block">
        {text}
      </span>
    </span>
  );
}

export function Metric({ label, value, sub, hint, href, tone }: { label: string; value: ReactNode; sub?: ReactNode; hint?: string; href?: string; tone?: "accent" | "ok" | "warn" }) {
  const body = (
    <div className={cx("group h-full rounded-xl border border-line bg-surface/70 px-4 py-3.5 transition-colors", href && "hover:border-accent/50 hover:bg-elevated/60")}>
      <div className="flex items-center gap-1.5 text-xs text-ink-2">{label}{hint && <Hint text={hint} />}</div>
      <div className={cx("tnum mt-2 text-2xl font-semibold tracking-tight",
        tone === "accent" ? "text-[#b9a5ff]" : tone === "ok" ? "text-ok" : tone === "warn" ? "text-warn" : "text-ink")}>{value}</div>
      {sub && <div className="mt-1 text-xs text-ink-3">{sub}</div>}
    </div>
  );
  return href ? <Link href={href} className="block">{body}</Link> : body;
}

const LIFECYCLE_STYLE: Record<Lifecycle, string> = {
  prospect: "text-ink-2 border-line bg-white/[0.03]",
  first_time: "text-[#a5b4fc] border-[#6366f1]/30 bg-[#6366f1]/10",
  repeat: "text-[#c4b5fd] border-accent/30 bg-accent/10",
  loyal: "text-ok border-ok/30 bg-ok/10",
  at_risk: "text-warn border-warn/30 bg-warn/10",
  lapsed: "text-bad border-bad/30 bg-bad/10",
};
export function LifecycleBadge({ stage }: { stage: Lifecycle }) {
  return <span className={cx("inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap", LIFECYCLE_STYLE[stage])}>{LIFECYCLE_LABEL[stage]}</span>;
}

export const TIER_STYLE: Record<Tier, { ring: string; text: string; dot: string }> = {
  explorer: { ring: "border-[#3a4156]", text: "text-[#b8c0d4]", dot: "#8590a8" },
  builder: { ring: "border-[#4c5bd4]/50", text: "text-[#a5b4fc]", dot: "#818cf8" },
  innovator: { ring: "border-accent/60", text: "text-[#c4b5fd]", dot: "#a78bfa" },
  visionary: { ring: "border-[#e9c46a]/60", text: "text-[#f1d58a]", dot: "#e9c46a" },
};
export function TierBadge({ tier }: { tier: Tier | null }) {
  if (!tier) return <span className="text-xs text-ink-3">—</span>;
  const s = TIER_STYLE[tier];
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 text-[11px] font-medium", s.ring, s.text)}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: s.dot }} />{TIER_LABEL[tier]}
    </span>
  );
}

export function DivisionTag({ division, muted }: { division: Division | string | null; muted?: boolean }) {
  if (!division) return <span className="text-xs text-ink-3">—</span>;
  const d = division as Division;
  return (
    <span className={cx("inline-flex items-center gap-1.5 text-xs", muted ? "text-ink-3" : "text-ink-2")}>
      <span className="h-2 w-2 rounded-[3px]" style={{ background: DIVISION_COLOR[d] }} />{DIVISION_NAME[d] ?? division}
    </span>
  );
}

export function ConsentPill({ status, reachable, channel }: { status: string; reachable: boolean; channel: string }) {
  const style = reachable ? "text-ok border-ok/30 bg-ok/10" : status === "withdrawn" || status === "denied" ? "text-bad border-bad/25 bg-bad/5" : "text-ink-3 border-line";
  const label = reachable ? "reachable" : status === "granted" ? "no address" : status;
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] whitespace-nowrap", style)} title={`${channel}: consent ${status}`}>
      <span className="uppercase tracking-wide opacity-70">{channel}</span>{label}
    </span>
  );
}

export function Avatar({ name, id, size = 32 }: { name: string | null; id: string; size?: number }) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 360;
  return (
    <span aria-hidden className="inline-flex shrink-0 items-center justify-center rounded-full font-medium text-white/90"
      style={{ width: size, height: size, fontSize: size * 0.36, background: `linear-gradient(135deg, hsl(${h} 45% 38%), hsl(${(h + 40) % 360} 50% 26%))` }}>
      {initials(name)}
    </span>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-line px-4 py-10 text-center">
      <div className="text-sm font-medium text-ink-2">{title}</div>
      {children && <div className="mt-1 text-xs text-ink-3">{children}</div>}
    </div>
  );
}

export function ButtonLink({ href, children, variant = "secondary", className }: { href: string; children: ReactNode; variant?: "primary" | "secondary" | "ghost"; className?: string }) {
  return (
    <Link href={href} className={cx(
      "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
      variant === "primary" && "bg-accent text-white hover:bg-[#7c4ee8]",
      variant === "secondary" && "border border-line bg-surface text-ink hover:bg-elevated",
      variant === "ghost" && "text-ink-2 hover:text-ink", className)}>{children}</Link>
  );
}

export function Bar({ value, max, color = "var(--color-accent)" }: { value: number; max: number; color?: string }) {
  const pct = max > 0 ? Math.max(1.5, (value / max) * 100) : 0;
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.05]">
      <div className="bar-grow h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}

export function Th({ children, className, right }: { children?: ReactNode; className?: string; right?: boolean }) {
  return <th className={cx("whitespace-nowrap px-3 py-2.5 text-[11px] font-medium uppercase tracking-wider text-ink-3", right ? "text-right" : "text-left", className)}>{children}</th>;
}
export function Td({ children, className, right }: { children?: ReactNode; className?: string; right?: boolean }) {
  return <td className={cx("px-3 py-2.5 align-middle", right && "tnum text-right", className)}>{children}</td>;
}

export function Code({ children }: { children: ReactNode }) {
  return <code className="rounded bg-white/[0.06] px-1 py-0.5 font-mono text-[12px] text-ink-2">{children}</code>;
}
