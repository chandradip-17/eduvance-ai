import { Paperclip } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { gradeSubmission, setAssignmentStatus, submitAssignment } from "@/actions/teaching";
import { ActionButton, ActionForm, FormDialog } from "@/components/form";
import { Avatar, Card, CardHeader, DescriptionList, EmptyState, Notice, PageHeader, StatusBadge } from "@/components/ui/primitives";
import { can } from "@/lib/permissions";
import { formatDateTime } from "@/lib/utils";
import { db } from "@/server/db";
import { classSubjectScope } from "@/server/scope";
import { requireMember } from "@/server/viewer";

export const metadata: Metadata = { title: "Assignment" };

function Files({ files }: { files: { id: string; name: string }[] }) {
  if (files.length === 0) return null;
  return <ul className="mt-2 flex flex-wrap gap-2">{files.map((f) => <li key={f.id}><a download href={`/api/files/${f.id}`} className="inline-flex items-center gap-1.5 rounded-control border border-line px-2.5 py-1 text-sm font-medium text-link hover:bg-sunken"><Paperclip className="size-4" aria-hidden />{f.name}</a></li>)}</ul>;
}

export default async function AssignmentPage({ params, searchParams }: PageProps<"/assignments/[id]">) {
  const viewer = await requireMember("assignments.view");
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const learner = viewer.role === "STUDENT" || viewer.role === "GUARDIAN";
  const own = viewer.role === "STUDENT" ? viewer.studentId : viewer.childIds.find((c) => c === query.student) ?? viewer.childIds[0];
  const assignment = await db.assignment.findFirst({
    where: { AND: [{ id }, { classSubject: classSubjectScope(viewer) }, learner ? { status: { not: "DRAFT" } } : {}] },
    include: { files: true, classSubject: { include: { subject: true, teacher: { include: { user: { select: { name: true } } } }, class: { include: { students: { where: { status: "ACTIVE", ...(learner ? { id: own ?? "" } : {}) }, orderBy: { lastName: "asc" }, select: { id: true, firstName: true, lastName: true } } } } } }, submissions: { where: learner ? { studentId: own ?? "" } : {}, include: { files: true }, orderBy: { submittedAt: "asc" } } },
  });
  if (!assignment) notFound();
  const mine = assignment.submissions[0];
  const teach = can(viewer.role, "assignments.manage");
  const past = assignment.dueAt < new Date();
  const canSubmit = viewer.role === "STUDENT" && assignment.status === "PUBLISHED" && mine?.status !== "GRADED" && (!past || assignment.allowLate);
  return (
    <>
      <PageHeader title={assignment.title} description={`${assignment.classSubject.subject.name}, ${assignment.classSubject.class.name}`} back={{ href: "/assignments", label: "assignments" }}>
        {teach && (assignment.status === "CLOSED" ? <ActionButton size="md" action={setAssignmentStatus} data={{ id, status: "PUBLISHED" }} label="Reopen" /> : <ActionButton size="md" action={setAssignmentStatus} data={{ id, status: "CLOSED" }} label="Close assignment" confirm={{ title: "Close this assignment?", description: "Nobody can hand in work until you reopen it. You can still grade.", label: "Close assignment" }} />)}
      </PageHeader>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Card className="p-5">
          <DescriptionList className="sm:grid-cols-2 xl:grid-cols-1" items={[["Due", formatDateTime(assignment.dueAt)], ["Points", String(assignment.maxPoints)], ["Topic", assignment.topic], ["Teacher", assignment.classSubject.teacher?.user.name], ["Late work", assignment.allowLate ? "Accepted, marked as late" : "Not accepted"]]} />
          <h2 className="mt-6 border-t border-line pt-4 text-base">Instructions</h2><p className="mt-2 text-[0.9375rem] whitespace-pre-wrap">{assignment.instructions}</p><Files files={assignment.files} />
        </Card>
        {learner ? (
          <Card className="p-5">
            <h2 className="flex items-center gap-2 text-base">{viewer.role === "STUDENT" ? "Your work" : "Handed-in work"}{mine && <StatusBadge status={mine.status} label={{ LATE: "Handed in late", SUBMITTED: "Handed in", GRADED: "Graded" }[mine.status]} />}</h2>
            {mine?.status === "GRADED" && <Notice tone="good" className="mt-4" title={`${Number(mine.points)} of ${assignment.maxPoints} points`}>{mine.feedback ?? "No written feedback."}</Notice>}
            {mine && <div className="mt-4 border-t border-line pt-4"><p className="text-sm text-muted">Handed in {formatDateTime(mine.submittedAt)}</p><p className="mt-2 text-[0.9375rem] whitespace-pre-wrap">{mine.content}</p><Files files={mine.files} /></div>}
            {canSubmit ? <div className="mt-5 border-t border-line pt-5"><ActionForm action={submitAssignment} hidden={{ assignmentId: id }} submitLabel={mine ? "Replace my answer" : past ? "Hand in late" : "Hand in"} fields={[{ name: "content", label: "Your answer", type: "textarea", rows: 8, maxLength: 10000, defaultValue: mine?.content }, { name: "file", label: "File", type: "file", accept: ".pdf,.png,.jpg,.jpeg,.docx,.txt", help: "PDF, image, Word or text file, up to 4 MB." }]} /></div>
              : !mine && <EmptyState title={assignment.status === "CLOSED" ? "This assignment is closed" : past && !assignment.allowLate ? "The deadline has passed" : "Nothing handed in yet"} />}
          </Card>
        ) : (
          <Card>
            <CardHeader title="Submissions" description={`${assignment.submissions.length} of ${assignment.classSubject.class.students.length} handed in, ${assignment.submissions.filter((s) => s.status === "GRADED").length} graded`} />
            <ul className="mt-4 divide-y divide-line border-t border-line">
              {assignment.classSubject.class.students.map((s) => ({ s, sub: assignment.submissions.find((x) => x.studentId === s.id) })).sort((a, b) => Number(!a.sub) - Number(!b.sub) || Number(a.sub?.status === "GRADED") - Number(b.sub?.status === "GRADED")).map(({ s, sub }) => (
                <li key={s.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-3"><span className="flex items-center gap-3 text-sm font-semibold"><Avatar name={`${s.firstName} ${s.lastName}`} />{s.firstName} {s.lastName}</span>
                    <span className="flex items-center gap-3 text-sm">{sub?.status === "GRADED" && <span className="tabular font-semibold">{Number(sub.points)} of {assignment.maxPoints}</span>}<StatusBadge status={sub?.status ?? (past ? "MISSING" : "PENDING")} label={sub ? { LATE: "Late", SUBMITTED: "Handed in", GRADED: "Graded" }[sub.status] : past ? "Not handed in" : "Not yet"} />
                      {teach && sub && <FormDialog label={sub.status === "GRADED" ? "Change" : "Grade"} triggerSize="sm" triggerVariant={sub.status === "GRADED" ? "ghost" : "primary"} title={`Grade ${s.firstName}'s work`} action={gradeSubmission} hidden={{ id: sub.id }} submitLabel="Save grade" fields={[{ name: "points", label: `Points out of ${assignment.maxPoints}`, type: "number", required: true, min: 0, max: assignment.maxPoints, step: 0.5, defaultValue: sub.points == null ? undefined : Number(sub.points) }, { name: "feedback", label: "Feedback", type: "textarea", maxLength: 2000, defaultValue: sub.feedback }]} />}</span></div>
                  {sub && <div className="mt-3 text-sm sm:ps-12"><p className="text-muted">{formatDateTime(sub.submittedAt)}</p><p className="mt-1 whitespace-pre-wrap">{sub.content}</p><Files files={sub.files} />{sub.feedback && <p className="mt-2 border-t border-line pt-2"><span className="font-semibold">Feedback.</span> {sub.feedback}</p>}</div>}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </>
  );
}
