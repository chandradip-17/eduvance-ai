import type { Metadata } from "next";
import { startConversation } from "@/actions/community";
import { ActionForm } from "@/components/form";
import { Card, EmptyState } from "@/components/ui/primitives";
import { ROLE_LABELS } from "@/lib/permissions";
import { db } from "@/server/db";
import { contactScope, studentScope } from "@/server/scope";
import { requireMember } from "@/server/viewer";

export const metadata: Metadata = { title: "Messages" };

export default async function MessagesPage({ searchParams }: PageProps<"/messages">) {
  const viewer = await requireMember("messages.use");
  const query = await searchParams;
  const [contacts, students] = await Promise.all([
    db.user.findMany({ where: contactScope(viewer), select: { id: true, name: true, roleKey: true, teacher: { select: { department: true } }, guardian: { select: { students: { where: { student: studentScope(viewer) }, select: { student: { select: { firstName: true } } } } } } }, orderBy: [{ roleKey: "asc" }, { name: "asc" }] }),
    viewer.role === "STUDENT" ? [] : db.student.findMany({ where: { AND: [studentScope(viewer), { status: "ACTIVE" }] }, select: { id: true, firstName: true, lastName: true }, orderBy: { firstName: "asc" } }),
  ]);
  const to = contacts.find((c) => c.id === query.to)?.id;
  const about = students.find((s) => s.id === query.student)?.id;
  const describe = (c: (typeof contacts)[number]) => c.teacher ? `Teacher, ${c.teacher.department}` : c.guardian?.students.length ? `Guardian of ${c.guardian.students.map((s) => s.student.firstName).join(" and ")}` : ROLE_LABELS[c.roleKey];
  return (
    <Card id="new" className="scroll-mt-20 p-5 sm:p-6">
      <h1 className="text-xl">New message</h1>
      <p className="mt-1 mb-5 text-sm text-muted">{viewer.role === "GUARDIAN" ? "You can write to your children's teachers and the school office." : viewer.role === "STUDENT" ? "You can write to your teachers and the school office." : viewer.role === "TEACHER" ? "You can write to colleagues, your students and their guardians." : "You can write to anyone with an active account in your school."}</p>
      {contacts.length === 0 ? <EmptyState title="No one to message yet">Contacts appear when your account is linked to a class.</EmptyState> : (
        <ActionForm key={`${to}${about}`} action={startConversation} submitLabel="Send message" fields={[
          { name: "recipientId", label: "To", type: "select", required: true, half: students.length > 0, defaultValue: to, options: contacts.map((c) => ({ value: c.id, label: `${c.name}, ${describe(c)}` })) },
          ...(students.length > 0 ? [{ name: "studentId", label: "About", type: "select" as const, half: true, placeholder: "No one in particular", defaultValue: about, options: students.map((s) => ({ value: s.id, label: `${s.firstName} ${s.lastName}` })) }] : []),
          { name: "subject", label: "Subject", required: true, maxLength: 120 }, { name: "body", label: "Message", type: "textarea", required: true, rows: 7, maxLength: 4000 },
        ]} />
      )}
    </Card>
  );
}
