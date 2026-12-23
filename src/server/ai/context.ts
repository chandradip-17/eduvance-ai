import "server-only";
import { addDays, daysBetween, todayUtc } from "@/lib/utils";
import type { AssistantContext } from "@/lib/ai/offline";
import { assessStudents } from "../academics";
import { classSummaries, topicAverages } from "../analytics";
import { db } from "../db";
import { classSubjectScope } from "../scope";
import type { Member } from "../viewer";

/**
 * The facts the assistant may use, built from what this viewer can already see.
 * It holds no names, ids or contact details, so nothing that identifies a child
 * is sent to an AI provider.
 */
export async function assistantContext(viewer: Member): Promise<AssistantContext> {
  const today = todayUtc();
  const upcoming = await db.examPaper.findMany({
    where: { classSubject: classSubjectScope(viewer), date: { gte: today }, examination: { status: "SCHEDULED" } },
    select: { date: true, examination: { select: { name: true } }, classSubject: { select: { subject: { select: { name: true } }, class: { select: { name: true } } } } },
    orderBy: { date: "asc" },
    take: 8,
  });
  const exams = upcoming.map((p) => ({ exam: p.examination.name, subject: p.classSubject.subject.name, className: p.classSubject.class.name, inDays: daysBetween(today, p.date) }));

  if (viewer.role === "STUDENT" && viewer.studentId) {
    const [result, open] = await Promise.all([
      assessStudents([viewer.studentId]).then((m) => m.get(viewer.studentId ?? "")),
      db.assignment.findMany({
        where: { classSubject: classSubjectScope(viewer), status: "PUBLISHED", dueAt: { gte: new Date(), lte: addDays(today, 21) }, submissions: { none: { studentId: viewer.studentId } } },
        select: { title: true, dueAt: true, classSubject: { select: { subject: { select: { name: true } } } } },
        orderBy: { dueAt: "asc" },
        take: 6,
      }),
    ]);
    return {
      audience: "student", exams,
      student: {
        latestAverage: result?.metrics.latestAverage ?? null,
        attendanceRate: result?.metrics.attendanceRate ?? null,
        weakSubjects: result?.weakSubjects ?? [],
        weakTopics: result?.weakTopics ?? [],
        openAssignments: open.map((a) => ({ title: a.title, subject: a.classSubject.subject.name, inDays: Math.max(0, daysBetween(today, a.dueAt)) })),
      },
    };
  }

  const [classes, topics] = await Promise.all([classSummaries(viewer), topicAverages({ classSubject: classSubjectScope(viewer), status: { not: "DRAFT" } })]);
  return {
    audience: "educator", exams,
    classes: classes.map((c) => ({
      name: c.name, students: c.students, attendance: c.attendance, average: c.average, averageChange: c.averageChange, checkIns: c.checkIns,
      subjects: c.subjects.map((s) => ({ subject: s.subject, average: s.average, change: s.change })),
    })),
    topics: topics.slice(0, 6).map((t) => ({ ...t, percent: Math.round(t.percent) })),
  };
}
