import type { Metadata } from "next";
import { createStudent } from "@/actions/students";
import { ActionForm } from "@/components/form";
import { Card, PageHeader } from "@/components/ui/primitives";
import { visibleClasses } from "@/server/analytics";
import { requireMember } from "@/server/viewer";
import { studentFields } from "../fields";

export const metadata: Metadata = { title: "Register a student" };

export default async function NewStudentPage() {
  const viewer = await requireMember("students.manage");
  return (
    <div className="max-w-3xl">
      <PageHeader title="Register a student" description="The student number is created when you save." back={{ href: "/students", label: "students" }} />
      <Card className="p-5 sm:p-6"><ActionForm action={createStudent} fields={studentFields(await visibleClasses(viewer))} submitLabel="Register student" /></Card>
    </div>
  );
}
