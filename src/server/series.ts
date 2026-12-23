import { addDays, dayKey, formatDate } from "@/lib/utils";
import { meanOf, rateOf, type ExamAverage, type dailyAttendance } from "./analytics";

type Row = { label: string } & Record<string, number | string | null>;
const round = (v: number | null) => (v === null ? null : Math.round(v * 10) / 10);

/** One line per class. Above four classes the lines merge into a single average, because more hues stop being readable. */
export function examTrend(rows: ExamAverage[]) {
  const exams = [...new Map(rows.map((r) => [r.examId, r.exam])).entries()];
  const classes = [...new Set(rows.map((r) => r.className))].sort();
  const split = classes.length > 1 && classes.length <= 4;
  const series = split ? classes.map((c, i) => ({ key: `c${i}`, label: c })) : [{ key: "all", label: classes.length === 1 ? classes[0] : "All classes" }];
  const data: Row[] = exams.map(([id, exam]) => {
    const own = rows.filter((r) => r.examId === id);
    const values = split ? Object.fromEntries(classes.map((c, i) => [`c${i}`, round(meanOf(own.filter((r) => r.className === c)))])) : { all: round(meanOf(own)) };
    return { label: exam, ...values };
  });
  return { series, data };
}

export function weeklyAttendance(rows: Awaited<ReturnType<typeof dailyAttendance>>): Row[] {
  const weeks = new Map<string, typeof rows>();
  for (const r of rows) {
    const date = new Date(`${r.date}T00:00:00Z`);
    const monday = dayKey(addDays(date, -((date.getUTCDay() + 6) % 7)));
    weeks.set(monday, [...(weeks.get(monday) ?? []), r]);
  }
  return [...weeks].sort(([a], [b]) => a.localeCompare(b)).map(([monday, list]) => ({ label: formatDate(monday, "en", { day: "numeric", month: "short", timeZone: "UTC" }), rate: round(rateOf(list)) }));
}

export function subjectBars(rows: ExamAverage[]): Row[] {
  const latest = rows.at(-1)?.examId;
  const own = rows.filter((r) => r.examId === latest);
  return [...new Set(own.map((r) => r.subject))].map((s) => ({ label: s, average: round(meanOf(own.filter((r) => r.subject === s))) })).sort((a, b) => (b.average ?? 0) - (a.average ?? 0));
}
