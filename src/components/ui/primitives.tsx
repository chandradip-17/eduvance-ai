import type { LucideIcon } from "lucide-react";
import { AlertTriangle, CheckCircle2, CircleDot, Info, Sparkles, XCircle } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { LEVELS, type SupportLevelKey } from "@/lib/support-engine";
import { cn, initials } from "@/lib/utils";

export function Card({ className, ...props }: ComponentProps<"section">) {
  return <section className={cn("card min-w-0", className)} {...props} />;
}

export function CardHeader({ title, description, action, className }: { title: ReactNode; description?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-5 pt-5", className)}>
      <div className="min-w-0">
        <h2 className="text-base">{title}</h2>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function PageHeader({ title, description, children, back }: { title: string; description?: ReactNode; children?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 max-w-2xl">
        {back && <Link href={back.href} className="mb-2 inline-block text-sm font-medium text-link hover:underline">Back to {back.label}</Link>}
        <h1 className="text-2xl sm:text-[1.75rem]">{title}</h1>
        {description && <p className="mt-1.5 text-muted">{description}</p>}
      </div>
      {children && <div className="no-print flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}

type Tone = "neutral" | "info" | "good" | "warn" | "bad" | "ai";
const TONES: Record<Tone, string> = {
  neutral: "border-line bg-sunken text-muted",
  info: "border-primary/25 bg-primary-soft text-link",
  good: "border-good/30 bg-good-soft text-good-ink",
  warn: "border-warn/40 bg-warn-soft text-warn-ink",
  bad: "border-bad/30 bg-bad-soft text-bad-ink",
  ai: "border-ai/30 bg-ai-soft text-ai-ink",
};

export function Badge({ tone = "neutral", icon: Icon, children, className }: { tone?: Tone; icon?: LucideIcon; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold whitespace-nowrap", TONES[tone], className)}>
      {Icon && <Icon className="size-3.5" aria-hidden />}
      {children}
    </span>
  );
}

const LEVEL_TONE: Record<SupportLevelKey, [Tone, LucideIcon]> = {
  ON_TRACK: ["good", CheckCircle2], WATCH: ["info", CircleDot], SUPPORT: ["warn", AlertTriangle], PRIORITY: ["bad", AlertTriangle],
};
export function LevelBadge({ level }: { level: SupportLevelKey }) {
  const [tone, icon] = LEVEL_TONE[level];
  return <Badge tone={tone} icon={icon}>{LEVELS[level].label}</Badge>;
}

/** Marks who produced a piece of content: Claude, or the built-in rules. */
export function SourceBadge({ provider }: { provider: string }) {
  return <Badge tone="ai" icon={Sparkles}>{provider === "claude" ? "Written by Claude" : "Rules engine, no AI model"}</Badge>;
}

const STATUS: Record<string, Tone> = {
  ACTIVE: "good", PRESENT: "good", PAID: "good", PUBLISHED: "good", GRADED: "good", AWARDED: "good", COMPLETED: "good",
  PENDING: "warn", PARTIAL: "warn", LATE: "warn", MARKING: "warn", ON_LEAVE: "warn", OVERDUE: "bad",
  ABSENT: "bad", SUSPENDED: "bad", MISSING: "bad", DECLINED: "neutral", SCHEDULED: "info", SUBMITTED: "info", PLANNED: "info", EXCUSED: "info",
};
export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const text = status.replaceAll("_", " ").toLowerCase();
  return <Badge tone={STATUS[status] ?? "neutral"}>{label ?? text.charAt(0).toUpperCase() + text.slice(1)}</Badge>;
}

export function Stat({ label, value, detail, href, tone }: { label: string; value: ReactNode; detail?: ReactNode; href?: string; tone?: "bad" | "warn" }) {
  const body = (
    <>
      <span className="text-sm text-muted">{label}</span>
      <span className={cn("mt-1 block font-display text-[1.75rem] leading-tight font-semibold", tone === "bad" && "text-bad-ink", tone === "warn" && "text-warn-ink")}>{value}</span>
      {detail && <span className="mt-1 block text-sm text-muted">{detail}</span>}
    </>
  );
  return href
    ? <Link href={href} className="card block p-5 transition-colors hover:border-primary/60">{body}</Link>
    : <div className="card p-5">{body}</div>;
}

export function Delta({ value, unit = "points", goodWhenUp = true }: { value: number | null; unit?: string; goodWhenUp?: boolean }) {
  if (value === null) return <span className="text-muted">No earlier data</span>;
  const v = Math.round(value);
  if (v === 0) return <span className="text-muted">No change</span>;
  const good = v > 0 === goodWhenUp;
  return <span className={cn("font-medium", good ? "text-good-ink" : "text-bad-ink")}>{v > 0 ? "Up" : "Down"} {Math.abs(v)}{unit === "%" ? "%" : ` ${Math.abs(v) === 1 ? unit.replace(/s$/, "") : unit}`}</span>;
}

export function Meter({ value, max = 100, label, tone = "primary", className }: { value: number; max?: number; label: string; tone?: "primary" | "ai" | "good" | "warn" | "bad"; className?: string }) {
  const share = Math.min(1, Math.max(0, value / max));
  const fill = { primary: "bg-primary", ai: "bg-ai", good: "bg-good", warn: "bg-warn", bad: "bg-bad" }[tone];
  return (
    <div role="meter" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={max} className={cn("h-2 overflow-hidden rounded-full bg-sunken ring-1 ring-line ring-inset", className)}>
      <div className={cn("h-full origin-left rounded-full rtl:origin-right", fill)} style={{ transform: `scaleX(${share})` }} />
    </div>
  );
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  return <span aria-hidden className={cn("inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-link", className)}>{initials(name)}</span>;
}

export function EmptyState({ icon: Icon = Info, title, children, action }: { icon?: LucideIcon; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="mb-3 inline-flex size-11 items-center justify-center rounded-full bg-primary-soft text-link"><Icon className="size-5" aria-hidden /></span>
      <p className="font-display text-base font-semibold">{title}</p>
      {children && <p className="mt-1 max-w-sm text-sm text-muted">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Notice({ tone = "info", title, children, className }: { tone?: "info" | "good" | "warn" | "bad" | "ai"; title?: string; children: ReactNode; className?: string }) {
  const Icon = { info: Info, good: CheckCircle2, warn: AlertTriangle, bad: XCircle, ai: Sparkles }[tone];
  return (
    <div className={cn("flex gap-3 rounded-card border px-4 py-3 text-sm", TONES[tone], className)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="text-ink">{title && <p className="font-semibold">{title}</p>}<div>{children}</div></div>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-wait rounded-card bg-line", className)} />;
}

export function TabLinks({ tabs, current, label }: { tabs: { href: string; label: string; key: string }[]; current: string; label: string }) {
  return (
    <nav aria-label={label} className="no-print mb-5 flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map((t) => (
        <Link key={t.key} href={t.href} aria-current={t.key === current ? "page" : undefined}
          className={cn("-mb-px border-b-2 px-3 py-2.5 text-sm font-semibold whitespace-nowrap", t.key === current ? "border-primary text-link" : "border-transparent text-muted hover:text-ink")}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

export function DescriptionList({ items, className }: { items: [string, ReactNode][]; className?: string }) {
  return (
    <dl className={cn("grid gap-x-6 gap-y-4 sm:grid-cols-2", className)}>
      {items.map(([term, value]) => (
        <div key={term} className="min-w-0"><dt className="text-sm text-muted">{term}</dt><dd className="mt-0.5 font-medium break-words">{value || <span className="text-muted">Not recorded</span>}</dd></div>
      ))}
    </dl>
  );
}
