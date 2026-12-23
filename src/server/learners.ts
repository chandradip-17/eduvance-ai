import "server-only";
import type { LearnerFacts } from "@/lib/scholarships";
import { assessStudents } from "./academics";
import { db } from "./db";

/** The few facts scholarship rules may look at. */
export async function learnerFacts(studentIds: string[]): Promise<Map<string, LearnerFacts>> {
  const [students, results] = await Promise.all([
    db.student.findMany({ where: { id: { in: studentIds } }, select: { id: true, incomeBand: true, class: { select: { grade: true } } } }),
    assessStudents(studentIds),
  ]);
  return new Map(students.map((s) => [s.id, { average: results.get(s.id)?.metrics.latestAverage ?? null, attendance: results.get(s.id)?.metrics.attendanceRate ?? null, incomeBand: s.incomeBand, grade: s.class?.grade ?? null }]));
}
