import { BookOpenCheck, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { createExam } from "@/actions/teaching";
import { ChartCard } from "@/components/charts";
import { FormDialog } from "@/components/form";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader, EmptyState, PageHeader, StatusBadge, TabLinks } from "@/components/ui/primitives";
import { ExamType } from "@/generated/prisma/enums";
import { can } from "@/lib/permissions";
import { formatDate, formatPercent, titleCase } from "@/lib/utils";
import { examAverages, meanOf, visibleClasses } from "@/server/analytics";
import { db } from "@/server/db";
import { reportCard } from "@/server/report-card";
import { classSubjectScope, studentScope } from "@/server/scope";
import { requireMember, type Member } from "@/server/viewer";

export const metadata: Metadata = { title: "Exams and results" };

export default async function ExamsPage({ searchParams }: PageProps<"/exams">) {
  const viewer = await requireMember("exams.view");
  if (!can(viewer.role, "exams.mark")) return <LearnerExams viewer={viewer} chosen={String((await searchParams).student ?? "")} />;
  const manage = can(viewer.role, "exams.manage");
  const classes = await visibleClasses(viewer);
  const [exams, averages] = await Promise.all([
    db.examination.findMany({ where: { institutionId: viewer.institutionId, ...(manage ? {} : { status: { not: "DRAFT" }, papers: { some: { classSubject: { classId: { in: classes.map((c) => c.id) } } } } }) }, include: { papers: { where: { classSubject: classSubjectScope(viewer) }, select: { classSubject: { select: { class: { select: { _count: { select: { students: { where: { status: "ACTIVE" } } } } } } } }, results: { where: { OR: [{ absent: true }, { marks: { not: null } }] }, select: { id: true } } } } }, orderBy: { startDate: "desc" } }),
    examAverages(classes.map((c) => c.id)),
  ]);
  return (
    <>
      <PageHeader title="Exams and results" description={manage ? "Plan papers, collect marks, then publish to families." : "Enter marks for your papers and see how classes did."}>
        {manage && <FormDialog label="Create exam" icon={<Plus aria-hidden />} title="Create an exam" action={createExam} submitLabel="Create exam" fields={[
          { name: "name", label: "Name", required: true, maxLength: 80, placeholder: "Term 2 midterm" }, { name: "type", label: "Type", type: "select", required: true, half: true, options: Object.values(ExamType).map((t) => ({ value: t, label: titleCase(t) })) }, { name: "term", label: "Term", required: true, half: true, maxLength: 30, placeholder: "Term 2" },
          { name: "startDate", label: "First day", type: "date", required: true, half: true }, { name: "endDate", label: "Last day", type: "date", required: true, half: true },
        ]} />}
      </PageHeader>
      <Card>
        {exams.length === 0 ? <EmptyState icon={BookOpenCheck} title="No exams yet">{manage ? "Create one, then add a paper for each class and subject." : "Exams appear here once the office schedules them."}</EmptyState> : (
          <ul className="divide-y divide-line">
            {exams.map((e) => {
              const expected = e.papers.reduce((n, p) => n + p.classSubject.class._count.students, 0);
              const entered = e.papers.reduce((n, p) => n + p.results.length, 0);
              const mean = meanOf(averages.filter((a) => a.examId === e.id));
              return (
                <li key={e.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
                  <div className="min-w-0 flex-1 basis-60"><Link href={`/exams/${e.id}`} className="font-display text-base font-semibold hover:underline">{e.name}</Link><p className="text-sm text-muted">{e.term}, {formatDate(e.startDate)} to {formatDate(e.endDate)}</p></div>
                  <p className="text-sm text-muted">{e.status === "PUBLISHED" ? <>Average <strong className="text-ink">{formatPercent(mean)}</strong></> : e.status === "MARKING" ? <><strong className="text-ink">{entered} of {expected}</strong> marks in{manage ? "" : " for your papers"}</> : `${e.papers.length} ${manage ? "papers" : "of your papers"}`}</p>
                  <StatusBadge status={e.status} /><ButtonLink href={`/exams/${e.id}`} size="sm" variant="secondary">{e.status === "MARKING" ? "Enter marks" : "Open"}</ButtonLink>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}

async function LearnerExams({ viewer, chosen }: { viewer: Member; chosen: string }) {
  const students = await db.student.findMany({ where: studentScope(viewer), orderBy: { firstName: "asc" }, select: { id: true, firstName: true } });
  const id = students.find((s) => s.id === chosen)?.id ?? students[0]?.id;
  const card = id ? await reportCard(viewer, id) : null;
  if (!card) return <EmptyState title="No student record linked yet">Ask the school office to link your account.</EmptyState>;
  const [latest, before] = card.exams;
  return (
    <>
      <PageHeader title="Exams and results" description={`Published results for ${card.student.firstName}.`}><ButtonLink variant="secondary" href="/timetable?view=exams">Upcoming papers</ButtonLink><ButtonLink href={`/report-card/${card.student.id}`}>Report card</ButtonLink></PageHeader>
      {students.length > 1 && <TabLinks label="Children" current={card.student.id} tabs={students.map((s) => ({ key: s.id, label: s.firstName, href: `/exams?student=${s.id}` }))} />}
      {!latest ? <Card><EmptyState icon={BookOpenCheck} title="No published results yet">Results appear here when the school publishes them.</EmptyState></Card> : (
        <div className="grid items-start gap-6 xl:grid-cols-2">
          <ChartCard kind="line" title="Overall average" description="Each published exam" unit="%" domain={[0, 100]} series={[{ key: "average", label: "Average" }]} data={[...card.exams].reverse().map((e) => ({ label: e.name, average: e.summary.percent === null ? null : Math.round(e.summary.percent) }))} />
          <ChartCard kind="bars" title={latest.name} description={before ? `Compared with ${before.name}` : "By subject"} unit="%" series={[...(before ? [{ key: "before", label: before.name, color: 2 as const }] : []), { key: "now", label: latest.name, color: 1 as const }]} data={latest.rows.map((r) => ({ label: r.subject, now: r.percent === null ? null : Math.round(r.percent), ...(before ? { before: Math.round(before.rows.find((b) => b.subject === r.subject)?.percent ?? 0) } : {}) }))} />
          <Card className="xl:col-span-2"><CardHeader title="All exams" /><ul className="mt-3 divide-y divide-line border-t border-line">{card.exams.map((e) => <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm"><span><span className="block font-semibold">{e.name}</span><span className="text-muted">{e.term}, {formatDate(e.date)}</span></span><span className="tabular">{formatPercent(e.summary.percent)}, grade {e.summary.grade}</span></li>)}</ul></Card>
        </div>
      )}
    </>
  );
}
