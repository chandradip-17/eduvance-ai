import { cn } from "@/lib/utils";

export function Logo({ className, inverse }: { className?: string; inverse?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 font-display text-[1.0625rem] font-bold tracking-tight whitespace-nowrap", inverse ? "text-white" : "text-ink", className)}>
      <svg viewBox="0 0 32 32" className="size-7" aria-hidden>
        <rect width="32" height="32" rx="8" fill={inverse ? "#fff" : "#101828"} />
        <path d="M8 23V17M14 23V13M20 23V9" stroke={inverse ? "#101828" : "#fff"} strokeWidth="3.2" strokeLinecap="round" />
        <circle cx="25" cy="8" r="2.6" fill={inverse ? "#2563eb" : "#7c9dff"} />
      </svg>
      EDUVANCE AI
    </span>
  );
}
