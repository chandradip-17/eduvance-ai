import "server-only";
import { gradeFor, summarizeMarks } from "@/lib/grading";
import { db } from "./db";
import { studentScope } from "./scope";
import type { Member } from "./viewer";

/** Published exams only. The scope decides which students a viewer may open. */
export async function reportCard(viewer: Member, studentId: string) {
  const student = await db.student.findFirst({
    where: { AND: [{ id: studentId }, studentScope(viewer)] },
    include: {
      class: { include: { classTeacher: { include: { user: { select: { name: true } } } } } },
      results: { where: { paper: { examination: { status: "PUBLISHED" } } }, include: { paper: { include: { examination: true, classSubject: { include: { subject: true } } } } } },
    },
  });
  if (!student) return null;
  const byExam = new Map<string, typeof student.results>();
  for (const r of student.results) byExam.set(r.paper.examinationId, [...(byExam.get(r.paper.examinationId) ?? []), r]);
  const exams = [...byExam.values()]
    .map((results) => {
      const exam = results[0].paper.examination;
      const rows = results
        .map((r) => {
          const marks = r.marks === null ? null : Number(r.marks);
          const percent = r.absent ? 0 : marks === null ? null : (marks / r.paper.maxMarks) * 100;
          return { subject: r.paper.classSubject.subject.name, marks, absent: r.absent, maxMarks: r.paper.maxMarks, passMarks: r.paper.passMarks, percent, grade: percent === null ? null : gradeFor(percent), remarks: r.remarks };
        })
        .sort((a, b) => a.subject.localeCompare(b.subject));
      return { id: exam.id, name: exam.name, term: exam.term, date: exam.startDate, publishedAt: exam.publishedAt, rows, summary: summarizeMarks(rows) };
    })
    .sort((a, b) => b.date.getTime() - a.date.getTime());
  return { student, exams };
}
