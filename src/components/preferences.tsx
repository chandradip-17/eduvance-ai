"use client";

import { Languages } from "lucide-react";
import { useRef } from "react";
import { setDisplay, setLocale } from "@/actions/account";
import { LOCALES, LOCALE_NAMES, type Locale } from "@/lib/i18n/config";
import type { Messages } from "@/lib/i18n/messages";
import { cn } from "@/lib/utils";

export function LanguagePicker({ locale, label, className, inverse }: { locale: Locale; label: string; className?: string; inverse?: boolean }) {
  const form = useRef<HTMLFormElement>(null);
  return (
    <form ref={form} action={setLocale} className={className}>
      <label className={cn("relative flex items-center", inverse ? "text-white" : "text-ink")}>
        <span className="sr-only">{label}</span>
        <Languages className="pointer-events-none absolute start-2.5 size-4" aria-hidden />
        <select key={locale} name="locale" defaultValue={locale} onChange={() => form.current?.requestSubmit()}
          className={cn("h-10 rounded-control border bg-transparent ps-8 pe-2 text-sm font-medium [&>option]:bg-surface [&>option]:text-ink", inverse ? "border-white/45" : "border-control/50")}>
          {LOCALES.map((l) => <option key={l} value={l} lang={l}>{LOCALE_NAMES[l]}</option>)}
        </select>
      </label>
    </form>
  );
}

export function DisplayPicker({ theme, text, t }: { theme: string; text: string; t: Messages["settings"] }) {
  const form = useRef<HTMLFormElement>(null);
  const groups = [
    { name: "theme", legend: t.appearance, value: theme, options: [["light", t.light], ["dark", t.dark], ["contrast", t.contrast]] },
    { name: "text", legend: t.textSize, value: text, options: [["standard", t.standard], ["large", t.large], ["larger", t.larger], ["largest", t.largest]] },
  ];
  return (
    <form ref={form} action={setDisplay} className="space-y-5">
      {groups.map((g) => (
        <fieldset key={g.name}>
          <legend className="mb-2 text-sm font-semibold">{g.legend}</legend>
          <div className="flex flex-wrap gap-2">
            {g.options.map(([value, label]) => (
              <label key={value} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-control border border-control/50 px-3 text-sm font-medium has-checked:border-primary has-checked:bg-primary-soft">
                <input type="radio" key={g.value} name={g.name} value={value} defaultChecked={g.value === value} onChange={() => form.current?.requestSubmit()} className="accent-primary" />{label}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </form>
  );
}
