import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { updateStudent } from "@/actions/students";
import { ActionForm } from "@/components/form";
import { Card, PageHeader } from "@/components/ui/primitives";
import { visibleClasses } from "@/server/analytics";
import { db } from "@/server/db";
import { studentScope } from "@/server/scope";
import { requireMember } from "@/server/viewer";
import { studentFields } from "../../fields";

export const metadata: Metadata = { title: "Edit student" };

export default async function EditStudentPage({ params }: PageProps<"/students/[id]/edit">) {
  const viewer = await requireMember("students.manage");
  const { id } = await params;
  const student = await db.student.findFirst({ where: { AND: [{ id }, studentScope(viewer)] } });
  if (!student) notFound();
  return (
    <div className="max-w-3xl">
      <PageHeader title={`Edit ${student.firstName} ${student.lastName}`} description={student.studentNo} back={{ href: `/students/${id}`, label: "the profile" }} />
      <Card className="p-5 sm:p-6"><ActionForm action={updateStudent} hidden={{ id }} fields={studentFields(await visibleClasses(viewer), student)} submitLabel="Save changes" /></Card>
    </div>
  );
}
