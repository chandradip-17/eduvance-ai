import { FileText, Pencil, Plus } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { addGuardian, addStudentFee, deleteDocument, enrollStudent, removeGuardian, setStudentStatus, uploadDocument, withdrawEnrollment } from "@/actions/students";
import { ChartCard } from "@/components/charts";
import { ActionButton, FormDialog } from "@/components/form";
import { ButtonLink } from "@/components/ui/button";
import { Avatar, Card, CardHeader, DescriptionList, EmptyState, LevelBadge, StatusBadge, TabLinks } from "@/components/ui/primitives";
import { StudentStatus } from "@/generated/prisma/enums";
import { gradeFor } from "@/lib/grading";
import { can } from "@/lib/permissions";
import { assessSupport } from "@/lib/support-engine";
import { formatDate, formatMoney, formatPercent, titleCase } from "@/lib/utils";
import { loadSupportInputs } from "@/server/academics";
import { feeTotals } from "@/server/analytics";
import { db } from "@/server/db";
import { studentScope } from "@/server/scope";
import { requireMember } from "@/server/viewer";

export const metadata: Metadata = { title: "Student profile" };
const TABS = ["overview", "academics", "people", "documents"] as const;

export default async function StudentPage({ params, searchParams }: PageProps<"/students/[id]">) {
  const viewer = await requireMember("students.view");
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const student = await db.student.findFirst({
    where: { AND: [{ id }, studentScope(viewer)] },
    include: { class: true, guardians: { include: { guardian: true }, orderBy: { isPrimary: "desc" } }, enrollments: { include: { course: true }, orderBy: { createdAt: "desc" } }, files: { orderBy: { createdAt: "desc" } }, portfolio: { select: { id: true } } },
  });
  if (!student) notFound();
  const tab = TABS.find((t) => t === query.tab) ?? "overview";
  const manage = can(viewer.role, "students.manage");
  const [input, fees, courses] = await Promise.all([
    loadSupportInputs([id]).then((m) => m.get(id)), manage ? feeTotals({ studentId: id }) : null, manage ? db.course.findMany({ where: { institutionId: viewer.institutionId }, orderBy: { name: "asc" } }) : [],
  ]);
  const result = assessSupport(input ?? { attendance: [], exams: [], assignments: [] });
  const name = `${student.firstName} ${student.lastName}`;
  const latest = input?.exams.at(-1);
  return (
    <>
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4"><Avatar name={name} className="size-14 text-base" /><div><h1 className="text-2xl">{name}</h1><p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted"><span className="tabular">{student.studentNo}</span><span>{student.class ? `${student.class.name}${student.rollNo ? `, roll ${student.rollNo}` : ""}` : "Not placed in a class"}</span><StatusBadge status={student.status} /></p></div></div>
        <div className="no-print flex flex-wrap gap-2">
          <ButtonLink variant="secondary" href={`/report-card/${id}`}>Report card</ButtonLink><ButtonLink variant="secondary" href={`/success/${id}`}>Support view</ButtonLink>
          {student.portfolio && <ButtonLink variant="secondary" href={`/portfolio/${id}`}>Portfolio</ButtonLink>}
          {manage && <><FormDialog label="Status" triggerVariant="secondary" title="Change status" description="Students who are not active leave registers, billing and support lists. Their records stay." action={setStudentStatus} hidden={{ id }} submitLabel="Save status" fields={[{ name: "status", label: "Status", type: "select", required: true, defaultValue: student.status, options: Object.values(StudentStatus).map((s) => ({ value: s, label: titleCase(s) })) }]} /><ButtonLink href={`/students/${id}/edit`}><Pencil aria-hidden />Edit</ButtonLink></>}
        </div>
      </header>
      <TabLinks label="Profile sections" current={tab} tabs={TABS.map((t) => ({ key: t, label: { overview: "Overview", academics: "Academics", people: "Family", documents: "Documents" }[t], href: `/students/${id}${t === "overview" ? "" : `?tab=${t}`}` }))} />
      {tab === "overview" && (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Card className="p-5"><h2 className="text-base">Personal details</h2><DescriptionList className="mt-4" items={[["Date of birth", formatDate(student.dateOfBirth)], ["Admitted", formatDate(student.admittedAt)], ["Email", student.email], ["Phone", student.phone], ["Address", student.address], ...(manage ? [["Household income band", student.incomeBand ? String(student.incomeBand) : null] as [string, string | null]] : [])]} /></Card>
          <Card className="p-5"><h2 className="text-base">At a glance</h2><div className="mt-3"><LevelBadge level={result.level} /></div><dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between"><dt className="text-muted">Attendance, 30 school days</dt><dd className="font-semibold">{formatPercent(result.metrics.attendanceRate)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Latest exam average</dt><dd className="font-semibold">{formatPercent(result.metrics.latestAverage)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Assignments missed</dt><dd className="font-semibold">{result.metrics.missing} of {result.metrics.assignmentsDue}</dd></div>
            {fees && <div className="flex justify-between"><dt className="text-muted">Fees outstanding</dt><dd className="font-semibold">{formatMoney(fees.outstanding, viewer.institution.currency)}</dd></div>}
          </dl>{manage && <div className="mt-4"><FormDialog label="Add a fee" triggerVariant="secondary" triggerSize="sm" title={`Add a fee for ${student.firstName}`} action={addStudentFee} hidden={{ studentId: id }} submitLabel="Add fee" fields={[{ name: "title", label: "Title", required: true, maxLength: 80 }, { name: "amount", label: `Amount in ${viewer.institution.currency}`, type: "number", required: true, min: 0.01, step: 0.01, half: true }, { name: "dueDate", label: "Due date", type: "date", required: true, half: true }]} /></div>}</Card>
        </div>
      )}
      {tab === "academics" && (
        <div className="grid items-start gap-6 xl:grid-cols-2">
          <ChartCard kind="line" title="Exam averages" unit="%" domain={[0, 100]} series={[{ key: "average", label: "Average" }]} data={(input?.exams ?? []).map((e) => ({ label: e.name, average: Math.round(e.average) }))} />
          <Card><CardHeader title={latest ? latest.name : "Latest exam"} />{!latest ? <EmptyState title="No published results yet" /> : <ul className="mt-3 divide-y divide-line border-t border-line">{latest.subjects.map((s) => <li key={s.name} className="flex justify-between px-5 py-3 text-sm"><span className="font-semibold">{s.name}</span><span className="tabular">{Math.round(s.percent)}%, grade {gradeFor(s.percent)}</span></li>)}</ul>}</Card>
          <Card className="xl:col-span-2"><CardHeader title="Course enrolment" action={manage && courses.length > 0 && <FormDialog label="Enrol" icon={<Plus aria-hidden />} triggerSize="sm" title="Enrol in a course" action={enrollStudent} hidden={{ studentId: id }} submitLabel="Enrol" fields={[{ name: "courseId", label: "Course", type: "select", required: true, options: courses.map((c) => ({ value: c.id, label: c.name })) }]} />} />
            {student.enrollments.length === 0 ? <EmptyState title="Not enrolled in a course" /> : <ul className="mt-3 divide-y divide-line border-t border-line">{student.enrollments.map((e) => <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm"><span><span className="block font-semibold">{e.course.name}</span><span className="text-muted">{e.academicYear}</span></span><span className="flex items-center gap-3"><StatusBadge status={e.status} />{manage && e.status === "ACTIVE" && <ActionButton action={withdrawEnrollment} data={{ id: e.id }} label="Withdraw" confirm={{ title: `Withdraw from ${e.course.name}?`, description: "The enrolment is kept in the record as withdrawn.", label: "Withdraw" }} />}</span></li>)}</ul>}
          </Card>
        </div>
      )}
      {tab === "people" && (
        <Card><CardHeader title="Guardians" action={manage && <FormDialog label="Add guardian" icon={<Plus aria-hidden />} triggerSize="sm" title="Add a guardian" description="If the email is already on file, the same person is linked, so siblings share one guardian." action={addGuardian} hidden={{ studentId: id }} submitLabel="Add guardian" fields={[{ name: "name", label: "Full name", required: true }, { name: "relation", label: "Relationship", required: true, half: true, placeholder: "Mother" }, { name: "phone", label: "Phone", type: "tel", half: true }, { name: "email", label: "Email", type: "email", half: true }, { name: "occupation", label: "Occupation", half: true }, { name: "isPrimary", label: "Main contact for the school", type: "checkbox" }]} />} />
          {student.guardians.length === 0 ? <EmptyState title="No guardian linked">Add one so the school can reach home.</EmptyState> : <ul className="mt-3 divide-y divide-line border-t border-line">{student.guardians.map((g) => <li key={g.guardianId} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm"><span className="flex items-center gap-3"><Avatar name={g.guardian.name} /><span><span className="block font-semibold">{g.guardian.name}</span><span className="text-muted">{g.relation}{g.isPrimary ? ", main contact" : ""}</span></span></span><span className="text-muted">{[g.guardian.phone, g.guardian.email].filter(Boolean).join(", ") || "No contact details"}</span><span className="flex gap-2">{g.guardian.userId && <ButtonLink size="sm" variant="secondary" href={`/messages?to=${g.guardian.userId}&student=${id}`}>Message</ButtonLink>}{manage && <ActionButton action={removeGuardian} data={{ studentId: id, guardianId: g.guardianId }} label="Unlink" variant="ghost" confirm={{ title: `Unlink ${g.guardian.name}?`, description: `They will no longer see ${student.firstName}'s records.`, label: "Unlink" }} />}</span></li>)}</ul>}
        </Card>
      )}
      {tab === "documents" && (
        <Card><CardHeader title="Documents" description="Private files. Only administrators and this student's teachers can open them." action={manage && <FormDialog label="Upload" icon={<Plus aria-hidden />} triggerSize="sm" title="Upload a document" description="PDF, PNG, JPEG, Word or plain text, up to 4 MB." action={uploadDocument} hidden={{ studentId: id }} submitLabel="Upload" fields={[{ name: "label", label: "Document name", required: true, placeholder: "Birth certificate" }, { name: "file", label: "File", type: "file", required: true, accept: ".pdf,.png,.jpg,.jpeg,.docx,.txt" }]} />} />
          {student.files.length === 0 ? <EmptyState icon={FileText} title="No documents yet" /> : <ul className="mt-3 divide-y divide-line border-t border-line">{student.files.map((f) => <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm"><span><a download href={`/api/files/${f.id}`} className="font-semibold text-link hover:underline">{f.label ?? f.name}</a><span className="block text-muted">{f.name}, {Math.max(1, Math.round(f.size / 1024))} KB, added {formatDate(f.createdAt)}</span></span>{manage && <ActionButton action={deleteDocument} data={{ id: f.id }} label="Delete" variant="ghost" danger confirm={{ title: "Delete this document?", description: `${f.name} will be removed for good.`, label: "Delete" }} />}</li>)}</ul>}
        </Card>
      )}
    </>
  );
}
