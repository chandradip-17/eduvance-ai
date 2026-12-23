import { assessSupport, type SupportInput, type SupportResult } from "@/lib/support-engine";
import { average, dayKey, todayUtc } from "@/lib/utils";
import { db } from "./db";

/**
 * Collects the records the support engine reads, for many students in three queries.
 * `asOf` rebuilds the picture on an earlier date, using only what was known by then.
 */
export async function loadSupportInputs(studentIds: string[], asOf: Date = todayUtc()): Promise<Map<string, SupportInput>> {
  const cutoff = new Date(asOf.getTime() + 86_400_000 - 1);
  const [attendance, results, students] = await Promise.all([
    db.attendance.findMany({
      where: { studentId: { in: studentIds }, sessionKey: "DAILY", date: { lte: asOf, gte: new Date(asOf.getTime() - 70 * 86_400_000) } },
      select: { studentId: true, date: true, status: true },
      orderBy: { date: "asc" },
    }),
    db.result.findMany({
      where: { studentId: { in: studentIds }, paper: { examination: { status: "PUBLISHED", publishedAt: { lte: cutoff } } } },
      select: {
        studentId: true, marks: true, absent: true,
        paper: {
          select: {
            maxMarks: true,
            examination: { select: { id: true, name: true, startDate: true } },
            classSubject: { select: { subject: { select: { name: true } } } },
          },
        },
      },
      orderBy: { paper: { examination: { startDate: "asc" } } },
    }),
    db.student.findMany({
      where: { id: { in: studentIds } },
      select: {
        id: true,
        admittedAt: true,
        class: {
          select: {
            subjects: {
              select: {
                subject: { select: { name: true } },
                assignments: {
                  where: { status: { not: "DRAFT" }, dueAt: { lte: cutoff } },
                  select: { id: true, topic: true, dueAt: true, maxPoints: true },
                },
              },
            },
          },
        },
        submissions: { where: { submittedAt: { lte: cutoff } }, select: { assignmentId: true, points: true, submittedAt: true } },
      },
    }),
  ]);

  const out = new Map<string, SupportInput>(studentIds.map((id) => [id, { attendance: [], exams: [], assignments: [] }]));
  for (const a of attendance) out.get(a.studentId)?.attendance.push({ date: dayKey(a.date), status: a.status });

  const exams = new Map<string, Map<string, SupportInput["exams"][number]>>();
  for (const r of results) {
    if (!r.absent && r.marks === null) continue;
    const perStudent = exams.get(r.studentId) ?? new Map();
    exams.set(r.studentId, perStudent);
    const { examination, classSubject, maxMarks } = r.paper;
    const exam = perStudent.get(examination.id) ?? { name: examination.name, date: dayKey(examination.startDate), average: 0, subjects: [] };
    perStudent.set(examination.id, exam);
    exam.subjects.push({ name: classSubject.subject.name, percent: r.absent ? 0 : (Number(r.marks) / maxMarks) * 100 });
  }
  for (const [studentId, perStudent] of exams) {
    for (const exam of perStudent.values()) {
      exam.average = average(exam.subjects.map((s) => s.percent)) ?? 0;
      out.get(studentId)?.exams.push(exam);
    }
  }

  for (const s of students) {
    const submissions = new Map(s.submissions.map((x) => [x.assignmentId, x]));
    const due = (s.class?.subjects ?? [])
      .flatMap((cs) => cs.assignments.map((a) => ({ ...a, subject: cs.subject.name })))
      .filter((a) => a.dueAt >= s.admittedAt)
      .sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime());
    out.get(s.id)?.assignments.push(
      ...due.map((a) => {
        const sub = submissions.get(a.id);
        return {
          subject: a.subject, topic: a.topic, submitted: Boolean(sub),
          late: Boolean(sub && sub.submittedAt > a.dueAt),
          percent: sub?.points == null ? null : (Number(sub.points) / a.maxPoints) * 100,
        };
      }),
    );
  }
  return out;
}

export async function assessStudents(studentIds: string[], asOf?: Date): Promise<Map<string, SupportResult>> {
  const inputs = await loadSupportInputs(studentIds, asOf);
  return new Map([...inputs].map(([id, input]) => [id, assessSupport(input)]));
}

/** Stores one snapshot per student per day so educators can see whether support is working. */
export async function saveSnapshots(results: Map<string, SupportResult>, date: Date = todayUtc()) {
  const rows = [...results].map(([studentId, r]) => ({
    studentId, date, score: r.score, level: r.level, confidence: r.confidence,
    factors: r.factors.map((f) => ({ key: f.key, points: f.points, maxPoints: f.maxPoints })),
  }));
  await db.$transaction([
    db.supportSnapshot.deleteMany({ where: { date, studentId: { in: rows.map((r) => r.studentId) } } }),
    db.supportSnapshot.createMany({ data: rows, skipDuplicates: true }),
  ]);
}
