import { NotebookPen, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { createAssignment } from "@/actions/teaching";
import { DataTable, Pagination } from "@/components/data-table";
import { Filters } from "@/components/filters";
import { FormDialog } from "@/components/form";
import { Card, EmptyState, Meter, PageHeader, StatusBadge, TabLinks } from "@/components/ui/primitives";
import type { Prisma } from "@/generated/prisma/client";
import { PAGE_SIZE, readList } from "@/lib/list";
import { can } from "@/lib/permissions";
import { addDays, dayKey, formatDateTime, todayUtc } from "@/lib/utils";
import { db } from "@/server/db";
import { classSubjectScope, studentScope } from "@/server/scope";
import { requireMember } from "@/server/viewer";

export const metadata: Metadata = { title: "Assignments" };

export default async function AssignmentsPage({ searchParams }: PageProps<"/assignments">) {
  const viewer = await requireMember("assignments.view");
  const params = await searchParams;
  const state = readList("/assignments", params, { sorts: ["dueAt", "title"], dir: "desc", filters: ["subject", "student", "state"] });
  const teach = can(viewer.role, "assignments.manage");
  const learner = viewer.role === "STUDENT" || viewer.role === "GUARDIAN";
  const [links, children] = await Promise.all([
    db.classSubject.findMany({ where: classSubjectScope(viewer), include: { class: true, subject: true }, orderBy: [{ class: { name: "asc" } }, { subject: { name: "asc" } }] }),
    learner ? db.student.findMany({ where: studentScope(viewer), select: { id: true, firstName: true, classId: true }, orderBy: { firstName: "asc" } }) : [],
  ]);
  const child = children.find((c) => c.id === state.filters.student) ?? children[0];
  const none = { submissions: { none: { studentId: child?.id ?? "" } } };
  const where: Prisma.AssignmentWhereInput = {
    AND: [
      { classSubject: classSubjectScope(viewer) }, learner ? { status: { not: "DRAFT" }, classSubject: { classId: child?.classId ?? "" } } : {},
      state.q ? { OR: [{ title: { contains: state.q, mode: "insensitive" } }, { topic: { contains: state.q, mode: "insensitive" } }] } : {}, state.filters.subject ? { classSubject: { subjectId: state.filters.subject } } : {},
      state.filters.state === "open" ? (learner ? { status: "PUBLISHED", ...none } : { status: "PUBLISHED", dueAt: { gte: new Date() } }) : state.filters.state === "waiting" ? (learner ? { submissions: { some: { studentId: child?.id ?? "", status: { not: "GRADED" } } } } : { submissions: { some: { status: { not: "GRADED" } } } }) : state.filters.state === "graded" ? { submissions: { some: { status: "GRADED", ...(learner ? { studentId: child?.id ?? "" } : {}) } } } : {},
    ],
  };
  const [rows, total] = await Promise.all([
    db.assignment.findMany({ where, orderBy: { [state.sort]: state.dir }, skip: (state.page - 1) * PAGE_SIZE, take: PAGE_SIZE, include: { classSubject: { include: { subject: true, class: { include: { _count: { select: { students: { where: { status: "ACTIVE" } } } } } } } }, submissions: { where: learner ? { studentId: child?.id ?? "" } : {}, select: { status: true, points: true } } } }),
    db.assignment.count({ where }),
  ]);
  type Item = (typeof rows)[number];
  const subjects = [...new Map(links.map((l) => [l.subjectId, l.subject.name])).entries()];
  const statusOf = (a: Item) => a.submissions[0]?.status ?? (a.dueAt < new Date() ? "MISSING" : "PENDING");
  return (
    <>
      <PageHeader title="Assignments" description={teach ? "Set work, read submissions, give feedback." : learner ? "Work that is set, handed in and graded." : "Work set across the school."}>
        {teach && links.length > 0 && <FormDialog label="New assignment" icon={<Plus aria-hidden />} title="New assignment" description="Students are notified when you publish." action={createAssignment} submitLabel="Publish" fields={[
          { name: "classSubjectId", label: "Class and subject", type: "select", required: true, options: links.map((l) => ({ value: l.id, label: `${l.class.name}, ${l.subject.name}` })) }, { name: "title", label: "Title", required: true, maxLength: 120 }, { name: "topic", label: "Topic", required: true, maxLength: 60, help: "Used to show which topics need re-teaching." }, { name: "instructions", label: "Instructions", type: "textarea", required: true, rows: 5, maxLength: 4000 },
          { name: "dueAt", label: "Due", type: "datetime-local", required: true, half: true, defaultValue: `${dayKey(addDays(todayUtc(), 7))}T16:00` }, { name: "maxPoints", label: "Points", type: "number", required: true, half: true, min: 1, max: 1000, defaultValue: 20 }, { name: "file", label: "Attachment", type: "file", accept: ".pdf,.png,.jpg,.jpeg,.docx,.txt", help: "Up to 4 MB." }, { name: "allowLate", label: "Accept late work", type: "checkbox", defaultValue: "on" },
        ]} />}
      </PageHeader>
      {children.length > 1 && child && <TabLinks label="Children" current={child.id} tabs={children.map((c) => ({ key: c.id, label: c.firstName, href: `/assignments?student=${c.id}` }))} />}
      <Card>
        <div className="border-b border-line p-4"><Filters q={state.q} searchLabel="Title or topic" keep={{ sort: state.sort, dir: state.dir, ...(state.filters.student ? { student: state.filters.student } : {}) }} filters={[{ name: "subject", label: "Subject", value: state.filters.subject, all: "All subjects", options: subjects.map(([value, label]) => ({ value, label })) }, { name: "state", label: "State", value: state.filters.state, all: "Any state", options: learner ? [{ value: "open", label: "Not handed in" }, { value: "waiting", label: "Waiting for a grade" }, { value: "graded", label: "Graded" }] : [{ value: "open", label: "Still open" }, { value: "waiting", label: "Has work to grade" }, { value: "graded", label: "Has graded work" }] }]} /></div>
        <DataTable caption="Assignments" state={state} rows={rows} empty={<EmptyState icon={NotebookPen} title="No assignments here">{teach ? "Set one, or clear a filter." : "Clear a filter to see more."}</EmptyState>} columns={[
          { key: "title", header: "Assignment", sort: true, cell: (a) => <Link href={`/assignments/${a.id}${viewer.role === "GUARDIAN" && child ? `?student=${child.id}` : ""}`} className="font-semibold hover:underline">{a.title}<span className="block font-normal text-muted">{a.topic}</span></Link> }, { key: "subject", header: "Subject", cell: (a) => <>{a.classSubject.subject.name}{!learner && <span className="block text-muted">{a.classSubject.class.name}</span>}</> }, { key: "dueAt", header: "Due", sort: true, cell: (a) => formatDateTime(a.dueAt) },
          ...(learner ? [{ key: "st", header: "Status", cell: (a: Item) => { const s = statusOf(a); return <StatusBadge status={s} label={{ MISSING: "Not handed in", PENDING: "To do", LATE: "Handed in late", SUBMITTED: "Handed in", GRADED: "Graded" }[s]} />; } }, { key: "pt", header: "Points", align: "end" as const, cell: (a: Item) => (a.submissions[0]?.points == null ? <span className="text-muted">None yet</span> : `${Number(a.submissions[0].points)} of ${a.maxPoints}`) }]
            : [{ key: "in", header: "Handed in", cell: (a: Item) => { const n = a.classSubject.class._count.students; return <span className="block min-w-28">{a.submissions.length} of {n}<Meter value={a.submissions.length} max={Math.max(1, n)} label={`Handed in for ${a.title}`} className="mt-1" /></span>; } }, { key: "gr", header: "To grade", align: "end" as const, cell: (a: Item) => a.submissions.filter((s) => s.status !== "GRADED").length }, { key: "st", header: "Status", cell: (a: Item) => <StatusBadge status={a.status} label={a.status === "PUBLISHED" ? "Open" : undefined} /> }]),
        ]} />
        <Pagination state={state} total={total} />
      </Card>
    </>
  );
}
