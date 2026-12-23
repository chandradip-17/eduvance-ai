/**
 * Student support engine.
 *
 * A transparent, deterministic scoring model. It runs with no AI provider, and the
 * same code runs on the server, in tests and in the landing-page demo.
 *
 * The score answers one question: "how strongly do recent records suggest a check-in
 * would help?" It is not a grade, a prediction of failure or a label, and no part of
 * the product acts on it automatically.
 */

export type AttendanceMark = "PRESENT" | "LATE" | "ABSENT" | "EXCUSED";

export type SupportInput = {
  /** Daily register marks, oldest first. */
  attendance: { date: string; status: AttendanceMark }[];
  /** Published exams, oldest first. Percentages are 0 to 100. */
  exams: { name: string; date: string; average: number; subjects: { name: string; percent: number }[] }[];
  /** Assignments whose due date has passed, oldest first. */
  assignments: { subject: string; topic: string; submitted: boolean; late: boolean; percent: number | null }[];
};

export type FactorKey =
  | "attendance_level"
  | "attendance_change"
  | "academic_level"
  | "academic_change"
  | "coursework";

export type SupportLevelKey = "ON_TRACK" | "WATCH" | "SUPPORT" | "PRIORITY";

export type SupportFactor = {
  key: FactorKey;
  label: string;
  points: number;
  maxPoints: number;
  /** What the records show, in one sentence. */
  evidence: string;
  /** The exact rule that produced the points. */
  rule: string;
};

export type SupportResult = {
  score: number;
  level: SupportLevelKey;
  confidence: number;
  factors: SupportFactor[];
  strengths: string[];
  limitations: string[];
  weakSubjects: { name: string; percent: number; change: number | null }[];
  weakTopics: { subject: string; topic: string; percent: number }[];
  outlook: { low: number; high: number; exams: number } | null;
  metrics: {
    attendanceRate: number | null;
    attendanceChange: number | null;
    latestAverage: number | null;
    academicChange: number | null;
    missing: number;
    assignmentsDue: number;
  };
};

export const LEVELS: Record<SupportLevelKey, { label: string; meaning: string }> = {
  ON_TRACK: { label: "On track", meaning: "Recent records show no pattern that needs attention." },
  WATCH: { label: "Keep watching", meaning: "One or two signals have moved. Look again next week." },
  SUPPORT: { label: "Check in", meaning: "Several signals suggest a conversation would help." },
  PRIORITY: { label: "Check in first", meaning: "Signals are strong and recent. Start here this week." },
};

const WEIGHTS: Record<FactorKey, number> = {
  attendance_level: 25,
  attendance_change: 15,
  academic_level: 25,
  academic_change: 20,
  coursework: 15,
};

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;
const round = (n: number) => Math.round(n);

export function levelFor(score: number): SupportLevelKey {
  if (score >= 60) return "PRIORITY";
  if (score >= 40) return "SUPPORT";
  if (score >= 20) return "WATCH";
  return "ON_TRACK";
}

/** Share of sessions attended. Late counts as attended, excused absences are left out. */
export function attendanceRate(marks: { status: AttendanceMark }[]): number | null {
  const counted = marks.filter((m) => m.status !== "EXCUSED");
  if (counted.length === 0) return null;
  return (counted.filter((m) => m.status !== "ABSENT").length / counted.length) * 100;
}

/** Ordinary least squares over exam averages, widened by the fit error. Needs three exams. */
export function outlook(averages: number[]): SupportResult["outlook"] {
  if (averages.length < 3) return null;
  const n = averages.length;
  const xMean = (n - 1) / 2;
  const yMean = mean(averages);
  const sxx = averages.reduce((sum, _, i) => sum + (i - xMean) ** 2, 0);
  const slope = averages.reduce((sum, y, i) => sum + (i - xMean) * (y - yMean), 0) / sxx;
  const next = yMean + slope * (n - xMean);
  const residual = Math.sqrt(mean(averages.map((y, i) => (y - (yMean + slope * (i - xMean))) ** 2)));
  const margin = Math.max(6, residual * 2);
  const bound = (v: number) => round(Math.min(100, Math.max(0, v)));
  return { low: bound(next - margin), high: bound(next + margin), exams: n };
}

export function assessSupport(input: SupportInput): SupportResult {
  const factors: SupportFactor[] = [];
  const strengths: string[] = [];
  const limitations: string[] = [];
  const add = (key: FactorKey, label: string, share: number, evidence: string, rule: string) =>
    factors.push({ key, label, points: round(clamp01(share) * WEIGHTS[key]), maxPoints: WEIGHTS[key], evidence, rule });

  // Attendance
  const recent = input.attendance.slice(-30);
  const rate = attendanceRate(recent);
  let attendanceChange: number | null = null;
  if (rate !== null && recent.length >= 5) {
    add(
      "attendance_level",
      "Attendance level",
      (95 - rate) / 25,
      `Attended ${round(rate)}% of the last ${recent.length} school days.`,
      "0 points at 95% or above, rising to 25 at 70% or below.",
    );
    if (rate >= 95) strengths.push(`Attendance is strong at ${round(rate)}%.`);
  } else {
    limitations.push("Too few attendance records to judge attendance.");
  }
  if (recent.length >= 20) {
    const last = attendanceRate(recent.slice(-10));
    const before = attendanceRate(recent.slice(0, -10));
    if (last !== null && before !== null) {
      attendanceChange = last - before;
      const drop = -attendanceChange;
      add(
        "attendance_change",
        "Attendance change",
        drop <= 3 ? 0 : drop / 25,
        drop > 3
          ? `Attendance fell ${round(drop)} points in the last 10 school days.`
          : drop < -3
            ? `Attendance rose ${round(-drop)} points in the last 10 school days.`
            : "Attendance is steady over the last 10 school days.",
        "Last 10 school days against the 20 before. A 25-point fall scores 15. Falls of 3 or less are ignored.",
      );
      if (drop < -5) strengths.push("Attendance is improving.");
    }
  }

  // Academic results
  const exams = input.exams.slice(-4);
  const latest = exams.at(-1);
  let academicChange: number | null = null;
  if (latest) {
    add(
      "academic_level",
      "Latest results",
      (75 - latest.average) / 35,
      `Averaged ${round(latest.average)}% in ${latest.name}.`,
      "0 points at 75% or above, rising to 25 at 40% or below.",
    );
    if (latest.average >= 80) strengths.push(`Results are strong: ${round(latest.average)}% in ${latest.name}.`);
    const earlier = exams.slice(0, -1);
    if (earlier.length > 0) {
      academicChange = latest.average - mean(earlier.map((e) => e.average));
      const drop = -academicChange;
      add(
        "academic_change",
        "Change in results",
        drop <= 2 ? 0 : drop / 15,
        drop > 2
          ? `Latest average is ${round(drop)} points below earlier exams.`
          : drop < -2
            ? `Latest average is ${round(-drop)} points above earlier exams.`
            : "Results are steady across exams.",
        "Latest exam against the average of earlier ones. A 15-point fall scores 20. Falls of 2 or less are ignored.",
      );
      if (drop < -4) strengths.push(`Results improved by ${round(-drop)} points.`);
    } else {
      limitations.push("Only one published exam, so change over time is unknown.");
    }
  } else {
    limitations.push("No published exam results yet.");
  }

  // Coursework
  const due = input.assignments.slice(-8);
  const missing = due.filter((a) => !a.submitted).length;
  const late = due.filter((a) => a.submitted && a.late).length;
  if (due.length >= 2) {
    add(
      "coursework",
      "Coursework",
      (missing + late * 0.5) / (due.length * 0.6),
      missing + late === 0
        ? `All of the last ${due.length} assignments were handed in on time.`
        : `${missing} missing and ${late} late out of the last ${due.length} assignments.`,
      "Missing work counts once, late work counts half. 60% of assignments affected scores 15.",
    );
    if (missing + late === 0) strengths.push("Every recent assignment was handed in on time.");
  } else {
    limitations.push("Too few assignments are due to judge coursework.");
  }

  const available = factors.reduce((sum, f) => sum + f.maxPoints, 0);
  const earned = factors.reduce((sum, f) => sum + f.points, 0);
  const score = available === 0 ? 0 : round((earned / available) * 100);

  const confidence = round(
    40 * clamp01(recent.length / 30) + 40 * clamp01(exams.length / 3) + 20 * clamp01(due.length / 6),
  );
  if (available > 0 && available < 100) {
    limitations.push("Missing signals were left out and the score was scaled to the signals available.");
  }
  limitations.push("School records cannot show health, family or wellbeing reasons. Ask before you conclude.");

  const previous = exams.at(-2);
  const weakSubjects = (latest?.subjects ?? [])
    .map((s) => {
      const before = previous?.subjects.find((p) => p.name === s.name);
      return { name: s.name, percent: round(s.percent), change: before ? round(s.percent - before.percent) : null };
    })
    .filter((s) => s.percent < 65 || (s.change !== null && s.change <= -10))
    .sort((a, b) => a.percent - b.percent);

  const topics = new Map<string, { subject: string; topic: string; scores: number[] }>();
  for (const a of input.assignments) {
    if (a.percent === null) continue;
    const key = `${a.subject}|${a.topic}`;
    const entry = topics.get(key) ?? { subject: a.subject, topic: a.topic, scores: [] };
    entry.scores.push(a.percent);
    topics.set(key, entry);
  }
  const weakTopics = [...topics.values()]
    .map((t) => ({ subject: t.subject, topic: t.topic, percent: round(mean(t.scores)) }))
    .filter((t) => t.percent < 65)
    .sort((a, b) => a.percent - b.percent)
    .slice(0, 5);

  return {
    score,
    level: levelFor(score),
    confidence,
    factors: factors.sort((a, b) => b.points - a.points),
    strengths,
    limitations,
    weakSubjects,
    weakTopics,
    outlook: outlook(exams.map((e) => e.average)),
    metrics: {
      attendanceRate: rate === null ? null : round(rate),
      attendanceChange: attendanceChange === null ? null : round(attendanceChange),
      latestAverage: latest ? round(latest.average) : null,
      academicChange: academicChange === null ? null : round(academicChange),
      missing,
      assignmentsDue: due.length,
    },
  };
}

export type SuggestedIntervention = { factor: FactorKey; title: string; description: string; reviewInDays: number };

const SUGGESTIONS: Record<FactorKey, Omit<SuggestedIntervention, "factor">> = {
  attendance_level: {
    title: "Contact home about attendance",
    description:
      "Call or message a guardian. Ask what is making mornings or travel hard, and agree one change to try for two weeks.",
    reviewInDays: 14,
  },
  attendance_change: {
    title: "Hold a 10-minute check-in",
    description:
      "Something changed recently. Meet the student privately, ask an open question, and involve the counsellor if they raise a wellbeing concern.",
    reviewInDays: 7,
  },
  academic_level: {
    title: "Start small-group practice",
    description:
      "Offer two 30-minute sessions a week on the lowest subject, starting from the last skill the student got right.",
    reviewInDays: 21,
  },
  academic_change: {
    title: "Review the last exam together",
    description:
      "Go through the paper with the student and sort lost marks into gaps in understanding, timing and careless errors. Target the largest group.",
    reviewInDays: 14,
  },
  coursework: {
    title: "Agree a catch-up plan for missing work",
    description:
      "Pick the two assignments that matter most, set new dates with the student, and drop the rest so the backlog feels possible.",
    reviewInDays: 10,
  },
};

/** One suggestion per contributing factor, strongest first. */
export function suggestInterventions(result: SupportResult): SuggestedIntervention[] {
  return result.factors
    .filter((f) => f.points >= Math.max(3, f.maxPoints * 0.2))
    .slice(0, 3)
    .map((f) => ({ factor: f.key, ...SUGGESTIONS[f.key] }));
}
