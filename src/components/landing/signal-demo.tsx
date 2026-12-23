"use client";

import { motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, CircleDot } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { assessSupport, LEVELS, suggestInterventions, type AttendanceMark, type SupportInput } from "@/lib/support-engine";
import { cn } from "@/lib/utils";

/** An invented student, scored live by the same engine the product runs. */
const WEEKS = ["PPPPP", "PPPPP", "PPLPP", "PPPPP", "PPPPP", "PPPLP", "PPPPP", "PAPPP", "PPALP", "APPAP", "PAAPL", "APAAP"];
const EXAMS = [{ week: 3, name: "Unit test 1", average: 79 }, { week: 7, name: "Mid-term", average: 74 }, { week: 11, name: "Unit test 2", average: 63 }];
const WORK = [1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 0, 0]; // one assignment due each week, 1 = handed in
const MARK: Record<string, AttendanceMark> = { P: "PRESENT", L: "LATE", A: "ABSENT" };

function inputAt(week: number): SupportInput {
  return {
    attendance: WEEKS.slice(0, week).flatMap((w, i) => [...w].map((c, d) => ({ date: `${i}-${d}`, status: MARK[c] }))),
    exams: EXAMS.filter((e) => e.week <= week).map((e) => ({ name: e.name, date: String(e.week), average: e.average, subjects: [] })),
    assignments: WORK.slice(0, week).map((done) => ({ subject: "", topic: "", submitted: done === 1, late: false, percent: null })),
  };
}

export function SignalDemo() {
  const [week, setWeek] = useState(10);
  const id = useId();
  const result = useMemo(() => assessSupport(inputAt(week)), [week]);
  const next = suggestInterventions(result)[0];
  const level = LEVELS[result.level];
  const Icon = result.level === "ON_TRACK" ? CheckCircle2 : result.level === "WATCH" ? CircleDot : AlertTriangle;
  const tone = { ON_TRACK: "text-good-ink", WATCH: "text-link", SUPPORT: "text-warn-ink", PRIORITY: "text-bad-ink" }[result.level];

  return (
    <section aria-label="Live example of the support engine" className="rounded-card bg-surface p-5 text-ink shadow-card sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-display text-lg font-semibold">One student, week {week} of term</p>
          <p className="text-sm text-muted">Invented records, scored live by the real engine</p>
        </div>
        <p aria-live="polite" className={cn("flex items-center gap-1.5 font-display text-lg font-semibold", tone)}><Icon className="size-5" aria-hidden />{level.label}</p>
      </div>

      <div className="mt-5 grid grid-cols-12 gap-1" aria-hidden>
        {WEEKS.map((days, w) => (
          <div key={w} className="space-y-1">
            {[...days].map((c, d) => <div key={d} className={cn("h-3.5 rounded-[3px] transition-opacity", w >= week && "opacity-20", c === "P" && "bg-primary/25", c === "L" && "bg-warn", c === "A" && "bg-bad")} />)}
            <p className="tabular h-5 pt-0.5 text-center text-xs font-semibold">{w < week && EXAMS.find((e) => e.week === w + 1) ? `${EXAMS.find((e) => e.week === w + 1)?.average}%` : ""}</p>
          </div>
        ))}
      </div>
      <label htmlFor={id} className="sr-only">Week of term</label>
      <input id={id} type="range" min={3} max={12} value={week} onChange={(e) => setWeek(Number(e.target.value))} aria-valuetext={`Week ${week}, ${level.label}`} className="h-8 w-full cursor-pointer accent-primary" />
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[0.8125rem] text-muted">
        <li className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-[3px] bg-primary/25" />Present</li>
        <li className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-[3px] bg-warn" />Late</li>
        <li className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-[3px] bg-bad" />Absent</li>
        <li className="ms-auto">Drag to move through the term</li>
      </ul>

      <ul className="mt-5 space-y-2.5 border-t border-line pt-4">
        {[...result.factors].sort((a, b) => a.key.localeCompare(b.key)).map((f) => (
          <li key={f.key} className="grid grid-cols-[minmax(0,1fr)_4.5rem_2rem] items-center gap-3 text-sm">
            <span className={f.points > 0 ? "" : "text-muted"}>{f.evidence}</span>
            <span aria-hidden className="h-2 overflow-hidden rounded-full bg-sunken">
              <motion.span className="block h-full origin-left rounded-full bg-ai" initial={false} animate={{ scaleX: f.points / f.maxPoints }} transition={{ duration: 0.25 }} />
            </span>
            <span className="tabular text-end font-semibold">+{f.points}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 min-h-[3.25rem] rounded-control bg-ai-soft px-3.5 py-2.5 text-sm">
        {next ? <><strong className="text-ai-ink">{next.title}.</strong> {next.description.split(". ")[0]}.</> : "No action suggested. The engine keeps watching."}
      </p>
    </section>
  );
}
