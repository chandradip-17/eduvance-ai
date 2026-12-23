import type { AttendanceMark } from "./support-engine";

/** Rule-based detection of unusual attendance. Each finding states the numbers behind it. */

export type PatternRow = {
  studentId: string;
  studentName: string;
  classId: string;
  className: string;
  date: string; // yyyy-mm-dd
  session: "DAILY" | "SUBJECT";
  subject?: string;
  status: AttendanceMark;
};

export type PatternFinding = {
  kind: "class_day" | "weekday" | "streak" | "lateness" | "missed_lessons";
  title: string;
  detail: string;
  studentId?: string;
  classId: string;
  date: string;
  weight: number;
};

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = map.get(k);
    if (list) list.push(item);
    else map.set(k, [item]);
  }
  return map;
}

export function findPatterns(rows: PatternRow[]): PatternFinding[] {
  const findings: PatternFinding[] = [];
  const daily = rows.filter((r) => r.session === "DAILY");

  // 1. A class with far more absences than its own normal day (median and MAD, so one spike cannot hide itself).
  for (const [classId, classRows] of groupBy(daily, (r) => r.classId)) {
    const days = [...groupBy(classRows, (r) => r.date)].map(([date, list]) => ({
      date,
      total: list.length,
      absent: list.filter((r) => r.status === "ABSENT").length,
    }));
    if (days.length < 10) continue;
    const rates = days.map((d) => d.absent / d.total);
    const mid = median(rates);
    const spread = Math.max(median(rates.map((r) => Math.abs(r - mid))) * 1.4826, 0.06);
    for (const day of days) {
      const rate = day.absent / day.total;
      if (day.absent >= 3 && (rate - mid) / spread >= 3) {
        findings.push({
          kind: "class_day",
          classId,
          date: day.date,
          title: `${classRows[0].className}: unusual absence day`,
          detail: `${day.absent} of ${day.total} students were absent. A normal day for this class is ${Math.round(mid * day.total)}.`,
          weight: 60 + rate * 40,
        });
      }
    }
  }

  for (const [studentId, all] of groupBy(daily, (r) => r.studentId)) {
    const marks = [...all].sort((a, b) => a.date.localeCompare(b.date));
    const { studentName, classId, className } = marks[0];
    const base = { studentId, classId };
    const last = marks[marks.length - 1];

    // 2. Current run of absences.
    let run = 0;
    for (let i = marks.length - 1; i >= 0 && marks[i].status === "ABSENT"; i--) run++;
    if (run >= 3) {
      findings.push({
        ...base, kind: "streak", date: last.date, weight: 70 + run * 3,
        title: `${studentName}: absent ${run} school days in a row`,
        detail: `${className}. The run is still open as of the last register.`,
      });
    }

    // 3. Absences that cluster on one weekday.
    const absences = marks.filter((m) => m.status === "ABSENT");
    if (absences.length >= 4) {
      for (const [day, list] of groupBy(marks, (m) => String(new Date(`${m.date}T00:00:00Z`).getUTCDay()))) {
        const missed = list.filter((m) => m.status === "ABSENT").length;
        const others = (absences.length - missed) / Math.max(1, marks.length - list.length);
        if (missed >= 4 && missed / list.length >= 0.4 && missed / list.length >= others * 3) {
          findings.push({
            ...base, kind: "weekday", date: last.date, weight: 55 + missed,
            title: `${studentName}: absences cluster on ${WEEKDAYS[Number(day)]}s`,
            detail: `Missed ${missed} of ${list.length} ${WEEKDAYS[Number(day)]}s, but ${absences.length - missed} of ${marks.length - list.length} other days.`,
          });
        }
      }
    }

    // 4. Repeated lateness.
    const lately = marks.slice(-10);
    const late = lately.filter((m) => m.status === "LATE").length;
    if (late >= 4) {
      findings.push({
        ...base, kind: "lateness", date: last.date, weight: 45 + late,
        title: `${studentName}: late ${late} times in ${lately.length} school days`,
        detail: `${className}. Worth asking about travel or morning routine.`,
      });
    }
  }

  // 5. Present in the morning register but absent from lessons the same day.
  const presentDays = new Set(daily.filter((r) => r.status === "PRESENT" || r.status === "LATE").map((r) => `${r.studentId}|${r.date}`));
  const skipped = rows.filter((r) => r.session === "SUBJECT" && r.status === "ABSENT" && presentDays.has(`${r.studentId}|${r.date}`));
  for (const [studentId, list] of groupBy(skipped, (r) => r.studentId)) {
    if (list.length < 2) continue;
    const subjects = [...new Set(list.map((r) => r.subject).filter(Boolean))].join(", ");
    const date = list.map((r) => r.date).sort().at(-1) as string;
    findings.push({
      kind: "missed_lessons", studentId, classId: list[0].classId, date, weight: 65 + list.length,
      title: `${list[0].studentName}: in school but missing lessons`,
      detail: `Marked present in the morning, then absent from ${list.length} lessons (${subjects}).`,
    });
  }

  return findings.sort((a, b) => b.weight - a.weight || b.date.localeCompare(a.date));
}
