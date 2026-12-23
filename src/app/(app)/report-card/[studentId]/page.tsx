import { Download } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DataTable } from "@/components/data-table";
import { PrintButton } from "@/components/small";
import { buttonStyles } from "@/components/ui/button";
import { Card, EmptyState, PageHeader, TabLinks } from "@/components/ui/primitives";
import { GRADE_SCALE } from "@/lib/grading";
import { formatDate, formatPercent } from "@/lib/utils";
import { reportCard } from "@/server/report-card";
import { requireMember } from "@/server/viewer";

export const metadata: Metadata = { title: "Report card" };

export default async function ReportCardPage({ params, searchParams }: PageProps<"/report-card/[studentId]">) {
  const viewer = await requireMember("exams.view");
  const [{ studentId }, query] = await Promise.all([params, searchParams]);
  const data = await reportCard(viewer, studentId);
  if (!data) notFound();
  const { student, exams } = data;
  const exam = exams.find((e) => e.id === query.exam) ?? exams[0];
  const staff = viewer.role === "INSTITUTION_ADMIN" || viewer.role === "TEACHER";
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title={`Report card for ${student.firstName} ${student.lastName}`} description={`${student.class?.name ?? "No class"}. Student number ${student.studentNo}.`} back={staff ? { href: `/students/${student.id}`, label: "the profile" } : { href: `/exams?student=${student.id}`, label: "results" }}>
        {exam && <><PrintButton /><a download className={buttonStyles()} href={`/api/report-card/${student.id}?exam=${exam.id}`}><Download aria-hidden />Download PDF</a></>}
      </PageHeader>
      {!exam ? <Card><EmptyState title="No published results yet">A report card is ready as soon as the school publishes an exam.</EmptyState></Card> : (
        <>
          {exams.length > 1 && <TabLinks label="Exams" current={exam.id} tabs={exams.map((e) => ({ key: e.id, label: e.name, href: `/report-card/${student.id}?exam=${e.id}` }))} />}
          <Card>
            <div className="flex flex-wrap items-end justify-between gap-6 border-b border-line p-5 sm:p-6">
              <div><p className="font-display text-lg font-semibold">{viewer.institution.name}</p><p className="text-sm text-muted">{exam.name}, {exam.term}, {formatDate(exam.date)}</p></div>
              <dl className="flex gap-8 text-sm"><div><dt className="text-muted">Total</dt><dd className="tabular text-lg font-semibold">{exam.summary.total} of {exam.summary.max}</dd></div><div><dt className="text-muted">Average</dt><dd className="tabular text-lg font-semibold">{formatPercent(exam.summary.percent)}</dd></div><div><dt className="text-muted">Grade</dt><dd className="text-lg font-semibold">{exam.summary.grade}</dd></div></dl>
            </div>
            <DataTable caption={`Results for ${exam.name}`} rows={exam.rows.map((r) => ({ id: r.subject, ...r }))} empty={null} columns={[
              { key: "s", header: "Subject", cell: (r) => <span className="font-semibold">{r.subject}</span> }, { key: "m", header: "Marks", align: "end", cell: (r) => (r.absent ? "Absent" : r.marks === null ? "Pending" : `${r.marks} of ${r.maxMarks}`) }, { key: "p", header: "Percent", align: "end", cell: (r) => formatPercent(r.percent) }, { key: "g", header: "Grade", align: "end", cell: (r) => r.grade ?? "" }, { key: "r", header: "Remark", cell: (r) => r.remarks ?? <span className="text-muted">None</span> },
            ]} />
            <div className="border-t border-line p-5 text-sm text-muted"><p>{exam.summary.passed ? "Every paper is at or above its pass mark." : "At least one paper is below its pass mark. The class teacher can suggest next steps."}{student.class?.classTeacher ? ` Class teacher: ${student.class.classTeacher.user.name}.` : ""}</p><p className="mt-2">Grades: {GRADE_SCALE.map((g) => `${g.grade} from ${g.min}%`).join(", ")}.</p></div>
          </Card>
        </>
      )}
    </div>
  );
}
