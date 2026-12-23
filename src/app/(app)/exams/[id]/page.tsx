import { CalendarPlus, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { addPaper, removePaper, saveMarks, setExamStatus } from "@/actions/teaching";
import { ChartCard } from "@/components/charts";
import { DataTable } from "@/components/data-table";
import { ActionButton, ActionForm, FormDialog } from "@/components/form";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader, EmptyState, Meter, PageHeader, StatusBadge } from "@/components/ui/primitives";
import { gradeFor } from "@/lib/grading";
import { can } from "@/lib/permissions";
import { formatMinute } from "@/lib/timetable";
import { average, dayKey, formatDate, formatPercent } from "@/lib/utils";
import { db } from "@/server/db";
import { classSubjectScope } from "@/server/scope";
import { requireMember } from "@/server/viewer";

export const metadata: Metadata = { title: "Exam" };
const cell = "h-9 rounded-control border border-control/60 bg-surface px-2 text-ink";

export default async function ExamPage({ params, searchParams }: PageProps<"/exams/[id]">) {
  const viewer = await requireMember("exams.mark");
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const manage = can(viewer.role, "exams.manage");
  const exam = await db.examination.findFirst({
    where: { id, institutionId: viewer.institutionId, ...(manage ? {} : { status: { not: "DRAFT" } }) },
    include: { papers: { where: { classSubject: classSubjectScope(viewer) }, include: { results: true, classSubject: { include: { subject: true, teacher: { include: { user: { select: { name: true } } } }, class: { include: { students: { where: { status: "ACTIVE" }, orderBy: [{ rollNo: "asc" }, { lastName: "asc" }] } } } } } }, orderBy: [{ date: "asc" }, { startMinute: "asc" }] } },
  });
  if (!exam) notFound();
  const planning = exam.status === "DRAFT" || exam.status === "SCHEDULED";
  const links = manage && planning ? await db.classSubject.findMany({ where: { institutionId: viewer.institutionId, papers: { none: { examinationId: id } } }, include: { class: true, subject: true }, orderBy: [{ class: { name: "asc" } }, { subject: { name: "asc" } }] }) : [];
  const done = (p: (typeof exam.papers)[number]) => p.classSubject.class.students.filter((s) => p.results.some((r) => r.studentId === s.id && (r.absent || r.marks !== null))).length;
  const open = exam.papers.find((p) => p.id === query.paper) ?? (exam.status === "MARKING" ? (exam.papers.find((p) => done(p) < p.classSubject.class.students.length) ?? exam.papers[0]) : undefined);
  const percents = (p: (typeof exam.papers)[number]) => p.results.filter((r) => r.absent || r.marks !== null).map((r) => (r.absent ? 0 : (Number(r.marks) / p.maxMarks) * 100));
  const stats = exam.papers.map((p) => { const list = percents(p); return { id: p.id, label: `${p.classSubject.subject.name}, ${p.classSubject.class.name}`, average: average(list), high: list.length ? Math.max(...list) : null, low: list.length ? Math.min(...list) : null, pass: list.length ? (p.results.filter((r) => !r.absent && Number(r.marks) >= p.passMarks).length / list.length) * 100 : null }; });
  const step = { DRAFT: { status: "SCHEDULED", label: "Schedule and notify", title: "Schedule this exam?", text: "Students and guardians are notified, and papers appear in their timetable." }, SCHEDULED: { status: "MARKING", label: "Open marks entry", title: "Open marks entry?", text: "Teachers can enter marks. Papers can no longer be changed." }, MARKING: { status: "PUBLISHED", label: "Publish results", title: "Publish these results?", text: "Students and guardians see marks and grades at once. Every mark must be in first." }, PUBLISHED: { status: "MARKING", label: "Reopen marks", title: "Reopen this exam?", text: "Results are hidden from families until you publish again." } }[exam.status];
  return (
    <>
      <PageHeader title={exam.name} description={<span className="flex flex-wrap items-center gap-2">{exam.term}, {formatDate(exam.startDate)} to {formatDate(exam.endDate)}<StatusBadge status={exam.status} /></span>} back={{ href: "/exams", label: "exams" }}>
        {links.length > 0 && <FormDialog label="Add paper" icon={<Plus aria-hidden />} triggerVariant="secondary" title="Add a paper" description="Clashes with the same class or room are refused." action={addPaper} hidden={{ examinationId: id }} submitLabel="Add paper" fields={[
          { name: "classSubjectId", label: "Class and subject", type: "select", required: true, options: links.map((l) => ({ value: l.id, label: `${l.class.name}, ${l.subject.name}` })) }, { name: "date", label: "Date", type: "date", required: true, half: true, min: dayKey(exam.startDate), max: dayKey(exam.endDate), defaultValue: dayKey(exam.startDate) }, { name: "start", label: "Starts at", type: "time", required: true, half: true, defaultValue: "09:00" },
          { name: "durationMin", label: "Minutes", type: "number", required: true, half: true, min: 15, max: 300, defaultValue: 90 }, { name: "room", label: "Room", half: true, maxLength: 30 }, { name: "maxMarks", label: "Maximum marks", type: "number", required: true, half: true, min: 1, max: 1000, defaultValue: 100 }, { name: "passMarks", label: "Pass mark", type: "number", required: true, half: true, min: 0, max: 1000, defaultValue: 40 },
        ]} />}
        {manage && exam.status === "SCHEDULED" && <ActionButton size="md" action={setExamStatus} data={{ id, status: "DRAFT" }} label="Back to draft" confirm={{ title: "Move back to draft?", description: "Papers leave the family timetable until you schedule again.", label: "Move to draft" }} />}
        {manage && exam.papers.length > 0 && <ActionButton size="md" variant={exam.status === "PUBLISHED" ? "secondary" : "primary"} action={setExamStatus} data={{ id, status: step.status }} label={step.label} confirm={{ title: step.title, description: step.text, label: step.label }} />}
      </PageHeader>
      <div className="space-y-6">
        <Card>
          <CardHeader title="Papers" description={manage ? undefined : "Only the papers you teach."} />
          <div className="mt-3"><DataTable caption="Papers" rows={exam.papers} empty={<EmptyState icon={CalendarPlus} title="No papers yet">{manage ? "Add one for each class and subject." : "You have no papers in this exam."}</EmptyState>} columns={[
            { key: "paper", header: "Paper", cell: (p) => <span className="font-semibold">{p.classSubject.subject.name}<span className="block font-normal text-muted">{p.classSubject.class.name}, {p.classSubject.teacher?.user.name ?? "no teacher"}</span></span> },
            { key: "when", header: "When", cell: (p) => <>{formatDate(p.date)}<span className="block text-muted">{formatMinute(p.startMinute)}, {p.durationMin} min{p.room ? `, ${p.room}` : ""}</span></> }, { key: "max", header: "Marks", align: "end", cell: (p) => <>{p.maxMarks}<span className="block text-muted">pass {p.passMarks}</span></> },
            ...(planning ? (manage ? [{ key: "rm", header: "Change", cell: (p: (typeof exam.papers)[number]) => <ActionButton action={removePaper} data={{ id: p.id }} label="Remove" variant="ghost" confirm={{ title: `Remove ${p.classSubject.subject.name} for ${p.classSubject.class.name}?`, description: "You can add it again while the exam is being planned.", label: "Remove paper" }} /> }] : [])
              : [{ key: "prog", header: "Marks in", cell: (p: (typeof exam.papers)[number]) => { const n = p.classSubject.class.students.length; return <span className="block min-w-28">{done(p)} of {n}<Meter value={done(p)} max={Math.max(1, n)} label={`Marks in for ${p.classSubject.subject.name}, ${p.classSubject.class.name}`} tone={done(p) === n ? "good" : "warn"} className="mt-1" /></span>; } }, { key: "go", header: "Open", cell: (p: (typeof exam.papers)[number]) => <Link href={`/exams/${id}?paper=${p.id}#marks`} className="font-semibold text-link hover:underline">{exam.status === "MARKING" ? "Enter marks" : "See marks"}</Link> }]),
          ]} /></div>
        </Card>
        {open && !planning && (
          <Card id="marks">
            <CardHeader title={`${open.classSubject.subject.name}, ${open.classSubject.class.name}`} description={exam.status === "MARKING" ? `Marks out of ${open.maxMarks}. Leave a box empty to finish later.` : `Marks out of ${open.maxMarks}. Reopen the exam to change them.`} />
            {exam.status === "MARKING" ? (
              <ActionForm key={open.id} action={saveMarks} hidden={{ paperId: open.id }} submitLabel="Save marks" className="p-5">
                <table role="table" className="stack w-full text-sm"><caption className="sr-only">Marks entry</caption><thead role="rowgroup"><tr role="row" className="border-b border-line text-muted">{["Student", "Marks", "Absent", "Remark"].map((h) => <th key={h} role="columnheader" scope="col" className="px-2 py-2 text-start font-semibold">{h}</th>)}</tr></thead>
                  <tbody role="rowgroup">{open.classSubject.class.students.map((s) => { const r = open.results.find((x) => x.studentId === s.id); const name = `${s.firstName} ${s.lastName}`; return (
                    <tr role="row" key={s.id} className="border-b border-line last:border-0"><td role="cell" className="px-2 py-2 font-semibold">{name}</td><td role="cell" data-label="Marks" className="px-2 py-2"><input name={`marks:${s.id}`} aria-label={`Marks for ${name}`} type="number" min={0} max={open.maxMarks} step={0.5} defaultValue={r?.marks == null ? undefined : Number(r.marks)} className={`${cell} w-24`} /></td><td role="cell" data-label="Absent" className="px-2 py-2"><input type="checkbox" name={`absent:${s.id}`} aria-label={`${name} was absent`} defaultChecked={r?.absent} className="size-4 accent-primary" /></td><td role="cell" data-label="Remark" className="px-2 py-2"><input name={`remarks:${s.id}`} aria-label={`Remark for ${name}`} maxLength={200} defaultValue={r?.remarks ?? undefined} className={`${cell} w-full max-w-md`} /></td></tr>
                  ); })}</tbody></table>
              </ActionForm>
            ) : <div className="mt-3"><DataTable caption="Marks" rows={open.results.map((r) => { const s = open.classSubject.class.students.find((x) => x.id === r.studentId); return { ...r, name: s ? `${s.firstName} ${s.lastName}` : "Former student", pct: r.absent ? 0 : r.marks === null ? null : (Number(r.marks) / open.maxMarks) * 100 }; }).sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1))} empty={<EmptyState title="No marks recorded" />} columns={[{ key: "n", header: "Student", cell: (r) => <span className="font-semibold">{r.name}</span> }, { key: "m", header: "Marks", align: "end", cell: (r) => (r.absent ? "Absent" : r.marks === null ? "Not entered" : Number(r.marks)) }, { key: "g", header: "Grade", align: "end", cell: (r) => (r.pct === null ? "" : gradeFor(r.pct)) }, { key: "r", header: "Remark", cell: (r) => r.remarks ?? "" }]} /></div>}
          </Card>
        )}
        {!planning && stats.some((s) => s.average !== null) && (
          <div className="grid items-start gap-6 xl:grid-cols-2">
            <ChartCard kind="rows" title="Average by paper" unit="%" series={[{ key: "average", label: "Average" }]} data={stats.filter((s) => s.average !== null).map((s) => ({ label: s.label, average: Math.round(s.average ?? 0) })).sort((a, b) => b.average - a.average).slice(0, 15)} />
            <Card><CardHeader title="Spread of marks" /><div className="mt-3"><DataTable caption="Spread of marks by paper" rows={stats} empty={null} columns={[{ key: "l", header: "Paper", cell: (s) => <span className="font-semibold">{s.label}</span> }, { key: "h", header: "Highest", align: "end", cell: (s) => formatPercent(s.high) }, { key: "w", header: "Lowest", align: "end", cell: (s) => formatPercent(s.low) }, { key: "p", header: "Passed", align: "end", cell: (s) => formatPercent(s.pass) }]} /></div></Card>
          </div>
        )}
        {exam.status === "PUBLISHED" && <p className="text-sm text-muted">Families see these results on each <Link href="/students" className="font-semibold text-link hover:underline">student&apos;s</Link> report card.</p>}
        {exam.papers.length === 0 && !manage && <ButtonLink href="/exams" variant="secondary">All exams</ButtonLink>}
      </div>
    </>
  );
}
