import type { ReactNode } from "react";
import { db } from "@/server/db";
import { requireMember } from "@/server/viewer";
import { ThreadList } from "./thread-list";

export default async function MessagesLayout({ children }: { children: ReactNode }) {
  const viewer = await requireMember("messages.use");
  const threads = await db.conversation.findMany({ where: { participants: { some: { userId: viewer.id } } }, include: { participants: { include: { user: { select: { id: true, name: true } } } }, messages: { orderBy: { createdAt: "desc" }, take: 1 }, student: { select: { firstName: true, lastName: true } } }, orderBy: { updatedAt: "desc" }, take: 50 });
  return (
    <div className="grid gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <ThreadList threads={threads.map((t) => { const last = t.messages[0]; const read = t.participants.find((p) => p.userId === viewer.id)?.lastReadAt; return { id: t.id, subject: t.subject, people: t.participants.filter((p) => p.userId !== viewer.id).map((p) => p.user.name).join(", ") || "No one else", about: t.student ? `${t.student.firstName} ${t.student.lastName}` : null, preview: last?.body ?? "", unread: Boolean(last && last.senderId !== viewer.id && (!read || last.createdAt > read)) }; })} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
