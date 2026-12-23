import { Plus, Users } from "lucide-react";
import type { Metadata } from "next";
import { approveUser, createTeacher, rejectUser, setUserStatus } from "@/actions/admin";
import { DataTable, Pagination } from "@/components/data-table";
import { Filters } from "@/components/filters";
import { ActionButton, FormDialog, type Field } from "@/components/form";
import { Avatar, Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui/primitives";
import type { Prisma } from "@/generated/prisma/client";
import { RoleKey, UserStatus } from "@/generated/prisma/enums";
import { PAGE_SIZE, readList } from "@/lib/list";
import { ROLE_LABELS } from "@/lib/permissions";
import { formatDateTime, titleCase } from "@/lib/utils";
import { db } from "@/server/db";
import { requireMember } from "@/server/viewer";

export const metadata: Metadata = { title: "People" };

export default async function PeoplePage({ searchParams }: PageProps<"/people">) {
  const viewer = await requireMember("users.manage");
  const state = readList("/people", await searchParams, { sorts: ["name", "lastLoginAt"], filters: ["role", "status"] });
  const role = Object.values(RoleKey).find((r) => r === state.filters.role && r !== "SUPER_ADMIN");
  const status = Object.values(UserStatus).find((s) => s === state.filters.status);
  const where: Prisma.UserWhereInput = { institutionId: viewer.institutionId, ...(role ? { roleKey: role } : {}), ...(status ? { status } : {}), ...(state.q ? { OR: [{ name: { contains: state.q, mode: "insensitive" } }, { email: { contains: state.q, mode: "insensitive" } }] } : {}) };
  const [rows, total, pending, students] = await Promise.all([
    db.user.findMany({ where, include: { teacher: true }, orderBy: state.sort === "lastLoginAt" ? { lastLoginAt: { sort: state.dir, nulls: "last" } } : { name: state.dir }, skip: (state.page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    db.user.count({ where }),
    db.user.findMany({ where: { institutionId: viewer.institutionId, status: "PENDING" }, orderBy: { createdAt: "asc" } }),
    db.student.findMany({ where: { institutionId: viewer.institutionId, status: "ACTIVE" }, select: { id: true, firstName: true, lastName: true, studentNo: true, userId: true }, orderBy: { firstName: "asc" } }),
  ]);
  const options = (free: boolean) => students.filter((s) => !free || !s.userId).map((s) => ({ value: s.id, label: `${s.firstName} ${s.lastName}, ${s.studentNo}` }));
  const approval: Record<string, Field[]> = {
    STUDENT: [{ name: "studentId", label: "Student record", type: "select", required: true, options: options(true), help: "Check the name and number before you link." }],
    GUARDIAN: [{ name: "studentIds[]", label: "Children", type: "checkboxes", options: options(false) }, { name: "relation", label: "Relationship", placeholder: "Father" }],
    TEACHER: [{ name: "designation", label: "Job title", required: true, half: true }, { name: "department", label: "Department", required: true, half: true }],
  };
  return (
    <>
      <PageHeader title="People" description="Accounts for staff, students and families.">
        <FormDialog label="Add teacher" icon={<Plus aria-hidden />} title="Add a teacher" action={createTeacher} submitLabel="Add teacher" fields={[
          { name: "name", label: "Full name", required: true }, { name: "email", label: "Email", type: "email", required: true, half: true }, { name: "phone", label: "Phone", type: "tel", half: true }, { name: "designation", label: "Job title", required: true, half: true, placeholder: "Senior teacher" }, { name: "department", label: "Department", required: true, half: true, placeholder: "Science" },
          { name: "password", label: "First password", type: "password", required: true, minLength: 10, autoComplete: "new-password", help: "At least 10 characters with a number. Ask them to change it in Settings." },
        ]} />
      </PageHeader>
      {pending.length > 0 && (
        <Card className="mb-6 p-5"><h2 className="text-base">Waiting for approval</h2><p className="mt-1 text-sm text-muted">Anyone with the school code can ask for an account. Nothing is visible to them until you approve it.</p>
          <ul className="mt-3 divide-y divide-line">{pending.map((u) => <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"><span><span className="block font-semibold">{u.name}</span><span className="text-muted">{ROLE_LABELS[u.roleKey]}, {u.email}</span>{u.requestNote && <span className="mt-1 block">{u.requestNote}</span>}</span><span className="flex gap-2"><FormDialog label="Approve" triggerSize="sm" title={`Approve ${u.name}`} action={approveUser} hidden={{ id: u.id }} submitLabel="Approve account" fields={approval[u.roleKey] ?? []} /><ActionButton action={rejectUser} data={{ id: u.id }} label="Decline" danger confirm={{ title: `Decline ${u.name}?`, description: "The request is deleted. They can ask again.", label: "Decline" }} /></span></li>)}</ul>
        </Card>
      )}
      <Card>
        <div className="border-b border-line p-4"><Filters q={state.q} searchLabel="Name or email" keep={{ sort: state.sort, dir: state.dir }} filters={[{ name: "role", label: "Role", value: state.filters.role, all: "All roles", options: (["INSTITUTION_ADMIN", "TEACHER", "STUDENT", "GUARDIAN"] as const).map((r) => ({ value: r, label: ROLE_LABELS[r] })) }, { name: "status", label: "Status", value: state.filters.status, all: "Any status", options: Object.values(UserStatus).map((s) => ({ value: s, label: titleCase(s) })) }]} /></div>
        <DataTable caption="Accounts" state={state} rows={rows} empty={<EmptyState icon={Users} title="No accounts match">Try another name or clear a filter.</EmptyState>} columns={[
          { key: "name", header: "Person", sort: true, cell: (u) => <span className="flex min-w-0 items-center gap-3"><Avatar name={u.name} /><span className="min-w-0 wrap-anywhere"><span className="block font-semibold">{u.name}</span><span className="text-muted">{u.email}</span></span></span> },
          { key: "role", header: "Role", cell: (u) => <span>{ROLE_LABELS[u.roleKey]}{u.teacher && <span className="block text-muted">{u.teacher.designation}, {u.teacher.department}</span>}</span> },
          { key: "lastLoginAt", header: "Last sign-in", sort: true, cell: (u) => (u.lastLoginAt ? formatDateTime(u.lastLoginAt) : <span className="text-muted">Never</span>) }, { key: "status", header: "Status", cell: (u) => <StatusBadge status={u.status} /> },
          { key: "act", header: "Access", cell: (u) => u.id === viewer.id ? <span className="text-muted">You</span> : u.status === "ACTIVE" ? <ActionButton action={setUserStatus} data={{ id: u.id, status: "SUSPENDED" }} label="Suspend" danger confirm={{ title: `Suspend ${u.name}?`, description: "They are signed out at once. Their records stay as they are.", label: "Suspend" }} /> : u.status === "SUSPENDED" ? <ActionButton action={setUserStatus} data={{ id: u.id, status: "ACTIVE" }} label="Reactivate" /> : <span className="text-muted">See above</span> },
        ]} />
        <Pagination state={state} total={total} />
      </Card>
    </>
  );
}
