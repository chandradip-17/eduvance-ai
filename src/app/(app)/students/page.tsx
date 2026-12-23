import { Download, GraduationCap, Plus, Upload } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { importStudents } from "@/actions/students";
import { DataTable, Pagination } from "@/components/data-table";
import { Filters } from "@/components/filters";
import { FormDialog } from "@/components/form";
import { ButtonLink, buttonStyles } from "@/components/ui/button";
import { Avatar, Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui/primitives";
import type { Prisma } from "@/generated/prisma/client";
import { StudentStatus } from "@/generated/prisma/enums";
import { PAGE_SIZE, readList } from "@/lib/list";
import { can } from "@/lib/permissions";
import { formatDate, titleCase } from "@/lib/utils";
import { visibleClasses } from "@/server/analytics";
import { db } from "@/server/db";
import { studentScope } from "@/server/scope";
import { requireMember } from "@/server/viewer";

export const metadata: Metadata = { title: "Students" };

export default async function StudentsPage({ searchParams }: PageProps<"/students">) {
  const viewer = await requireMember("students.view");
  const state = readList("/students", await searchParams, { sorts: ["lastName", "studentNo", "admittedAt"], filters: ["class", "status"] });
  const status = Object.values(StudentStatus).find((s) => s === state.filters.status);
  const words = state.q.split(/\s+/).filter(Boolean).slice(0, 4);
  const where: Prisma.StudentWhereInput = {
    AND: [
      studentScope(viewer),
      ...words.map((w) => ({ OR: [{ firstName: { contains: w, mode: "insensitive" as const } }, { lastName: { contains: w, mode: "insensitive" as const } }, { studentNo: { contains: w, mode: "insensitive" as const } }] })),
      state.filters.class ? { classId: state.filters.class } : {}, status ? { status } : {},
    ],
  };
  const [rows, total, classes] = await Promise.all([
    db.student.findMany({ where, include: { class: true, guardians: { where: { isPrimary: true }, include: { guardian: true } } }, orderBy: [{ [state.sort]: state.dir }, { firstName: "asc" }], skip: (state.page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    db.student.count({ where }), visibleClasses(viewer),
  ]);
  const manage = can(viewer.role, "students.manage");
  const query = new URLSearchParams(Object.entries({ q: state.q, ...state.filters }).filter(([, v]) => v));
  return (
    <>
      <PageHeader title="Students" description={manage ? "Every student record in your school." : "Students in the classes you teach."}>
        <a download className={buttonStyles({ variant: "secondary" })} href={`/api/export/students?${query}`}><Download aria-hidden />Export</a>
        {manage && <>
          <FormDialog label="Import" icon={<Upload aria-hidden />} triggerVariant="secondary" title="Import students from CSV" description="Columns: firstName, lastName, dateOfBirth (2011-04-30), and optionally email, phone, class. Rows with problems are skipped and listed." action={importStudents} submitLabel="Import" fields={[{ name: "file", label: "CSV file", type: "file", required: true, accept: ".csv,text/csv" }]} />
          <ButtonLink href="/students/new"><Plus aria-hidden />Register student</ButtonLink>
        </>}
      </PageHeader>
      <Card>
        <div className="border-b border-line p-4">
          <Filters q={state.q} searchLabel="Name or student number" keep={{ sort: state.sort, dir: state.dir }} filters={[
            { name: "class", label: "Class", value: state.filters.class, all: "All classes", options: classes.map((c) => ({ value: c.id, label: c.name })) },
            { name: "status", label: "Status", value: state.filters.status, all: "Any status", options: Object.values(StudentStatus).map((s) => ({ value: s, label: titleCase(s) })) },
          ]} />
        </div>
        <DataTable caption="Students" state={state} rows={rows} empty={<EmptyState icon={GraduationCap} title="No students found">Try another name, or clear a filter.</EmptyState>} columns={[
          { key: "lastName", header: "Student", sort: true, cell: (s) => <Link href={`/students/${s.id}`} className="flex items-center gap-3 font-semibold hover:underline"><Avatar name={`${s.firstName} ${s.lastName}`} />{s.firstName} {s.lastName}</Link> },
          { key: "studentNo", header: "Student number", sort: true, cell: (s) => <span className="tabular">{s.studentNo}</span> }, { key: "class", header: "Class", cell: (s) => s.class?.name ?? <span className="text-muted">Not placed</span> },
          { key: "guardian", header: "Primary guardian", cell: (s) => s.guardians[0]?.guardian.name ?? <span className="text-muted">None linked</span> }, { key: "admittedAt", header: "Admitted", sort: true, cell: (s) => formatDate(s.admittedAt) }, { key: "status", header: "Status", cell: (s) => <StatusBadge status={s.status} /> },
        ]} />
        <Pagination state={state} total={total} />
      </Card>
    </>
  );
}
