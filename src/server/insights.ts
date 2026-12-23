import "server-only";
import type { InsightInput } from "@/lib/ai/insights";
import { todayUtc } from "@/lib/utils";
import { feeTotals, type ClassSummary } from "./analytics";
import { db } from "./db";
import type { Member } from "./viewer";

export async function insightInput(viewer: Member, classes: ClassSummary[]): Promise<InsightInput> {
  const { institutionId } = viewer;
  const overdue = { institutionId, status: { in: ["PENDING" as const, "PARTIAL" as const] }, dueDate: { lt: todayUtc() } };
  const [all, late, overdueCount, teachers] = await Promise.all([
    feeTotals({ institutionId }), feeTotals(overdue), db.fee.count({ where: overdue }),
    db.teacher.findMany({
      where: { institutionId, user: { status: "ACTIVE" } },
      select: { user: { select: { name: true } }, classSubjects: { select: { _count: { select: { slots: true } }, assignments: { select: { _count: { select: { submissions: { where: { status: { not: "GRADED" } } } } } } } } } },
    }),
  ]);
  return {
    classes,
    finance: { rate: all.rate, overdueCount, overdueAmount: late.outstanding, currency: viewer.institution.currency },
    workload: teachers.map((t) => ({
      teacher: t.user.name,
      periods: t.classSubjects.reduce((sum, c) => sum + c._count.slots, 0),
      ungraded: t.classSubjects.reduce((sum, c) => sum + c.assignments.reduce((n, a) => n + a._count.submissions, 0), 0),
    })),
  };
}
