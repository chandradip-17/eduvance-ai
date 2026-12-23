"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import { cn } from "@/lib/utils";
import { controlStyles } from "./form";

type Filter = { name: string; label: string; value: string; options: { value: string; label: string }[]; all?: string };

/** Search and filter controls that live in the URL, so any view can be bookmarked or shared. */
export function Filters({ q, searchLabel, filters = [], keep = {}, className }: { q?: string; searchLabel?: string; filters?: Filter[]; keep?: Record<string, string>; className?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const form = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [pending, start] = useTransition();
  useEffect(() => () => clearTimeout(timer.current), []);
  const apply = () => {
    if (!form.current) return;
    const params = new URLSearchParams();
    for (const [k, v] of new FormData(form.current)) if (typeof v === "string" && v.trim()) params.set(k, v.trim());
    start(() => router.replace(`${pathname}?${params}`, { scroll: false }));
  };
  return (
    <form ref={form} role="search" aria-busy={pending} className={cn("no-print flex flex-wrap items-end gap-3", pending && "opacity-70", className)} onSubmit={(e) => { e.preventDefault(); apply(); }}>
      {Object.entries(keep).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {searchLabel && (
        <label className="relative min-w-52 flex-1 sm:max-w-xs">
          <span className="sr-only">{searchLabel}</span>
          <Search className="pointer-events-none absolute start-3 top-3 size-4 text-muted" aria-hidden />
          <input type="search" name="q" defaultValue={q} placeholder={searchLabel} className={cn(controlStyles, "h-10 ps-9")}
            onChange={() => { clearTimeout(timer.current); timer.current = setTimeout(apply, 350); }} />
        </label>
      )}
      {filters.map((f) => (
        <label key={f.name} className="min-w-36">
          <span className="sr-only">{f.label}</span>
          <select key={f.value} name={f.name} defaultValue={f.value} onChange={apply} className={cn(controlStyles, "h-10")}>
            {f.all !== undefined && <option value="">{f.all}</option>}
            {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
      ))}
    </form>
  );
}
