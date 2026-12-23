import { Prisma } from "@/generated/prisma/client";
import { attendanceRate, type AttendanceMark } from "@/lib/support-engine";
import { addDays, average, dayKey, todayUtc } from "@/lib/utils";
import { db } from "./db";
import { classScope } from "./scope";
import type { Member } from "./viewer";

/** Aggregates for dashboards, analytics, insights and AI context. Everything is limited to the classes the viewer can see. */

export type ExamAverage = {
  examId: string; exam: string; date: string; classId: string; className: string; grade: number;
  subjectId: string; subject: string; average: number; passed: number; entries: number;
};

export async function visibleClasses(viewer: Member) {
  return db.class.findMany({
    where: classScope(viewer),
    select: { id: true, name: true, grade: true, _count: { select: { students: { where: { status: "ACTIVE" } } } } },
    orderBy: [{ grade: "asc" }, { section: "asc" }],
  });
}

export async function examAverages(classIds: string[]): Promise<ExamAverage[]> {
  if (classIds.length === 0) return [];
  const rows = await db.$queryRaw<(Omit<ExamAverage, "date"> & { date: Date })[]>`
    SELECT e."id" AS "examId", e."name" AS "exam", e."startDate" AS "date", c."id" AS "classId", c."name" AS "className", c."grade",
           s."id" AS "subjectId", s."name" AS "subject",
           AVG(CASE WHEN r."absent" THEN 0 ELSE r."marks" / p."maxMarks" * 100 END)::float8 AS "average",
           COUNT(*) FILTER (WHERE NOT r."absent" AND r."marks" >= p."passMarks")::int AS "passed",
           COUNT(*)::int AS "entries"
    FROM "Result" r
    JOIN "ExamPaper" p ON p."id" = r."paperId"
    JOIN "Examination" e ON e."id" = p."examinationId"
    JOIN "ClassSubject" cs ON cs."id" = p."classSubjectId"
    JOIN "Class" c ON c."id" = cs."classId"
    JOIN "Subject" s ON s."id" = cs."subjectId"
    WHERE e."status" = 'PUBLISHED' AND c."id" IN (${Prisma.join(classIds)}) AND (r."absent" OR r."marks" IS NOT NULL)
    GROUP BY e."id", c."id", s."id"
    ORDER BY e."startDate", c."name", s."name"`;
  return rows.map((r) => ({ ...r, date: dayKey(r.date) }));
}

/** Weighted mean over any subset of rows. */
export function meanOf(rows: ExamAverage[]): number | null {
  const entries = rows.reduce((sum, r) => sum + r.entries, 0);
  return entries === 0 ? null : rows.reduce((sum, r) => sum + r.average * r.entries, 0) / entries;
}

export async function dailyAttendance(classIds: string[], days = 60) {
  const rows = await db.attendance.groupBy({
    by: ["date", "classId", "status"],
    where: { classId: { in: classIds }, sessionKey: "DAILY", date: { gte: addDays(todayUtc(), -days) } },
    _count: { _all: true },
    orderBy: { date: "asc" },
  });
  return rows.map((r) => ({ date: dayKey(r.date), classId: r.classId, status: r.status as AttendanceMark, count: r._count._all }));
}

export function rateOf(rows: { status: AttendanceMark; count: number }[]): number | null {
  return attendanceRate(rows.flatMap((r) => Array.from({ length: r.count }, () => ({ status: r.status }))));
}

export async function topicAverages(where: Prisma.AssignmentWhereInput) {
  const assignments = await db.assignment.findMany({
    where,
    select: {
      topic: true, maxPoints: true,
      classSubject: { select: { subject: { select: { name: true } }, class: { select: { name: true } } } },
      submissions: { where: { points: { not: null } }, select: { points: true } },
    },
  });
  return assignments
    .map((a) => ({
      topic: a.topic, subject: a.classSubject.subject.name, className: a.classSubject.class.name,
      percent: average(a.submissions.map((s) => (Number(s.points) / a.maxPoints) * 100)),
    }))
    .filter((t): t is typeof t & { percent: number } => t.percent !== null)
    .sort((a, b) => a.percent - b.percent);
}

export type ClassSummary = {
  id: string; name: string; students: number;
  attendance: number | null; attendanceChange: number | null;
  average: number | null; averageChange: number | null;
  subjects: { subject: string; average: number; change: number | null; passRate: number }[];
  checkIns: number;
};

export async function classSummaries(viewer: Member): Promise<ClassSummary[]> {
  const classes = await visibleClasses(viewer);
  const ids = classes.map((c) => c.id);
  const [exams, attendance, snapshots] = await Promise.all([
    examAverages(ids),
    dailyAttendance(ids, 42),
    latestSnapshots(ids),
  ]);
  const split = dayKey(addDays(todayUtc(), -14));
  return classes.map((c) => {
    const own = exams.filter((e) => e.classId === c.id);
    const order = [...new Set(own.map((e) => e.examId))];
    const latest = own.filter((e) => e.examId === order.at(-1));
    const previous = own.filter((e) => e.examId === order.at(-2));
    const marks = attendance.filter((a) => a.classId === c.id);
    const recent = rateOf(marks.filter((m) => m.date >= split));
    const earlier = rateOf(marks.filter((m) => m.date < split));
    const now = meanOf(latest);
    const before = meanOf(previous);
    return {
      id: c.id, name: c.name, students: c._count.students,
      attendance: recent, attendanceChange: recent !== null && earlier !== null ? recent - earlier : null,
      average: now, averageChange: now !== null && before !== null ? now - before : null,
      subjects: latest
        .map((s) => {
          const p = previous.find((x) => x.subjectId === s.subjectId);
          return { subject: s.subject, average: s.average, change: p ? s.average - p.average : null, passRate: (s.passed / s.entries) * 100 };
        })
        .sort((a, b) => a.average - b.average),
      checkIns: snapshots.filter((s) => s.classId === c.id && (s.level === "SUPPORT" || s.level === "PRIORITY")).length,
    };
  });
}

export async function latestSnapshots(classIds: string[]) {
  const rows = await db.supportSnapshot.findMany({
    where: { student: { classId: { in: classIds }, status: "ACTIVE" }, date: { gte: addDays(todayUtc(), -21) } },
    orderBy: { date: "desc" },
    distinct: ["studentId"],
    select: { studentId: true, score: true, level: true, confidence: true, date: true, student: { select: { classId: true, firstName: true, lastName: true, class: { select: { name: true } } } } },
  });
  return rows.map(({ student, ...r }) => ({ ...r, classId: student.classId, name: `${student.firstName} ${student.lastName}`, className: student.class?.name ?? "" }));
}

export async function feeTotals(where: Prisma.FeeWhereInput) {
  const [fees, paid] = await Promise.all([
    db.fee.aggregate({ where: { ...where, status: { not: "WAIVED" } }, _sum: { amount: true, discount: true } }),
    db.payment.aggregate({ where: { fee: { ...where, status: { not: "WAIVED" } } }, _sum: { amount: true } }),
  ]);
  const billed = Number(fees._sum.amount ?? 0) - Number(fees._sum.discount ?? 0);
  const collected = Number(paid._sum.amount ?? 0);
  return { billed, collected, outstanding: billed - collected, rate: billed === 0 ? null : (collected / billed) * 100 };
}
