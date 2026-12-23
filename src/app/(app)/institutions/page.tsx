import { Building2, Plus } from "lucide-react";
import type { Metadata } from "next";
import { createInstitution, setInstitutionStatus } from "@/actions/admin";
import { DataTable, Pagination } from "@/components/data-table";
import { Filters } from "@/components/filters";
import { ActionButton, FormDialog } from "@/components/form";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui/primitives";
import { PAGE_SIZE, readList } from "@/lib/list";
import { formatDate } from "@/lib/utils";
import { db } from "@/server/db";
import { requirePermission } from "@/server/viewer";

export const metadata: Metadata = { title: "Institutions" };

export default async function InstitutionsPage({ searchParams }: PageProps<"/institutions">) {
  await requirePermission("platform.manage");
  const state = readList("/institutions", await searchParams, { sorts: ["name", "createdAt"] });
  const where = state.q ? { OR: [{ name: { contains: state.q, mode: "insensitive" as const } }, { code: { contains: state.q, mode: "insensitive" as const } }] } : {};
  const [rows, total] = await Promise.all([
    db.institution.findMany({ where, orderBy: { [state.sort]: state.dir }, skip: (state.page - 1) * PAGE_SIZE, take: PAGE_SIZE, include: { _count: { select: { students: true, users: true } } } }),
    db.institution.count({ where }),
  ]);
  return (
    <>
      <PageHeader title="Institutions" description="Each school's data is separate. You manage access, not records.">
        <FormDialog label="Add institution" icon={<Plus aria-hidden />} title="Add an institution" description="This also creates its first administrator." action={createInstitution} submitLabel="Create institution" fields={[
          { name: "name", label: "Name", required: true }, { name: "code", label: "School code", required: true, half: true, help: "People enter this when they request an account." }, { name: "type", label: "Type", required: true, half: true, placeholder: "Secondary school" },
          { name: "city", label: "City", required: true, half: true }, { name: "country", label: "Country", required: true, half: true }, { name: "currency", label: "Currency", required: true, half: true, defaultValue: "USD", maxLength: 3 }, { name: "academicYear", label: "Academic year", required: true, half: true, placeholder: "2026-27" },
          { name: "adminName", label: "Administrator's name", required: true }, { name: "adminEmail", label: "Administrator's email", type: "email", required: true }, { name: "adminPassword", label: "First password", type: "password", required: true, minLength: 10, autoComplete: "new-password", help: "At least 10 characters with a number. Ask them to change it." },
        ]} />
      </PageHeader>
      <Card>
        <div className="border-b border-line p-4"><Filters q={state.q} searchLabel="Search by name or code" /></div>
        <DataTable caption="Institutions" state={state} rows={rows} empty={<EmptyState icon={Building2} title="No institutions found" />} columns={[
          { key: "name", header: "Institution", sort: true, cell: (i) => <span className="font-semibold">{i.name}<span className="block font-normal text-muted">{i.city}, {i.country}</span></span> }, { key: "code", header: "Code", cell: (i) => i.code },
          { key: "students", header: "Students", align: "end", cell: (i) => i._count.students }, { key: "users", header: "Accounts", align: "end", cell: (i) => i._count.users }, { key: "createdAt", header: "Added", sort: true, cell: (i) => formatDate(i.createdAt) }, { key: "status", header: "Status", cell: (i) => <StatusBadge status={i.status} /> },
          { key: "act", header: "Access", cell: (i) => i.status === "ACTIVE"
            ? <ActionButton action={setInstitutionStatus} data={{ id: i.id, status: "SUSPENDED" }} label="Suspend" danger confirm={{ title: `Suspend ${i.name}?`, description: "Everyone at this school is signed out at once and cannot sign in until you reactivate it. No data is deleted.", label: "Suspend" }} />
            : <ActionButton action={setInstitutionStatus} data={{ id: i.id, status: "ACTIVE" }} label="Reactivate" /> },
        ]} />
        <Pagination state={state} total={total} />
      </Card>
    </>
  );
}
