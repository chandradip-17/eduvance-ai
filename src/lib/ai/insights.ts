import type { ClassSummary } from "@/server/analytics";

/** Rule-based institutional findings. Inputs are class-level aggregates, never individual students. */

export type InsightInput = {
  classes: ClassSummary[];
  finance: { rate: number | null; overdueCount: number; overdueAmount: number; currency: string } | null;
  workload: { teacher: string; periods: number; ungraded: number }[];
};
export type Insight = {
  area: "Attendance" | "Learning" | "Support" | "Finance" | "Workload";
  title: string;
  evidence: string;
  action: string;
  href: string;
  weight: number;
};

const n = Math.round;

export function buildInsights({ classes, finance, workload }: InsightInput): Insight[] {
  const out: Insight[] = [];

  for (const c of classes) {
    if (c.attendance !== null && c.attendanceChange !== null && c.attendanceChange <= -3) {
      out.push({
        area: "Attendance", title: `Attendance in ${c.name} is down ${n(-c.attendanceChange)} points`,
        evidence: `${n(c.attendance)}% over the last two weeks, against ${n(c.attendance - c.attendanceChange)}% in the four weeks before.`,
        action: "Open the attendance patterns for this class and ask the class teacher what changed.",
        href: "/attendance?view=patterns", weight: 60 + -c.attendanceChange * 2,
      });
    }
    const drop = c.subjects.filter((s) => s.change !== null && s.change <= -4).sort((a, b) => (a.change ?? 0) - (b.change ?? 0))[0];
    if (drop) {
      out.push({
        area: "Learning", title: `${drop.subject} results fell in ${c.name}`,
        evidence: `The class average is ${n(drop.average)}%, ${n(-(drop.change ?? 0))} points below the previous exam. ${n(drop.passRate)}% passed.`,
        action: "Review the paper with the subject teacher and plan one re-teaching session before the next exam.",
        href: "/analytics", weight: 55 + -(drop.change ?? 0) * 2,
      });
    }
    if (c.checkIns >= 2) {
      out.push({
        area: "Support", title: `${c.checkIns} students in ${c.name} would benefit from a check-in`,
        evidence: `That is ${n((c.checkIns / Math.max(1, c.students)) * 100)}% of the class, based on this week's support indicators.`,
        action: "Agree with the class teacher who will talk to each student this week.",
        href: "/success", weight: 58 + c.checkIns * 4,
      });
    }
  }

  const rated = classes.filter((c) => c.average !== null).sort((a, b) => (b.average ?? 0) - (a.average ?? 0));
  const best = rated[0];
  const last = rated.at(-1);
  if (best && last && best.id !== last.id && (best.average ?? 0) - (last.average ?? 0) >= 5) {
    out.push({
      area: "Learning", title: `${best.name} and ${last.name} are ${n((best.average ?? 0) - (last.average ?? 0))} points apart`,
      evidence: `Latest exam averages are ${n(best.average ?? 0)}% and ${n(last.average ?? 0)}%.`,
      action: `Pair the teaching teams for one planning session and compare how ${best.name} was prepared.`,
      href: "/analytics", weight: 40,
    });
  }

  if (finance && finance.overdueCount > 0) {
    out.push({
      area: "Finance", title: `${finance.overdueCount} fees are past their due date`,
      evidence: `${new Intl.NumberFormat("en", { style: "currency", currency: finance.currency, maximumFractionDigits: 0 }).format(finance.overdueAmount)} is outstanding. ${finance.rate === null ? "" : `${n(finance.rate)}% of billed fees are collected.`}`.trim(),
      action: "Send a reminder that offers instalments and points families to the open bursaries.",
      href: "/fees?status=OVERDUE", weight: 45 + Math.min(20, finance.overdueCount),
    });
  }

  const busiest = [...workload].sort((a, b) => b.ungraded - a.ungraded)[0];
  if (busiest && busiest.ungraded >= 8) {
    out.push({
      area: "Workload", title: `${busiest.ungraded} submissions are waiting for ${busiest.teacher}`,
      evidence: `This is the largest marking queue in the school, next to ${busiest.periods} lessons a week.`,
      action: "Offer cover for one lesson, or agree which work gets a quick check instead of full marking.",
      href: "/assignments", weight: 42 + busiest.ungraded / 2,
    });
  }

  return out.sort((a, b) => b.weight - a.weight).slice(0, 6);
}
