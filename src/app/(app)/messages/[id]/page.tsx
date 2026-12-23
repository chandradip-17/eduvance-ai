import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { sendMessage } from "@/actions/community";
import { ActionForm } from "@/components/form";
import { ReadMarker } from "@/components/small";
import { Card } from "@/components/ui/primitives";
import { cn, formatDateTime } from "@/lib/utils";
import { db } from "@/server/db";
import { requireMember } from "@/server/viewer";

export const metadata: Metadata = { title: "Conversation" };

export default async function ConversationPage({ params }: PageProps<"/messages/[id]">) {
  const viewer = await requireMember("messages.use");
  const { id } = await params;
  const thread = await db.conversation.findFirst({ where: { id, participants: { some: { userId: viewer.id } } }, include: { participants: { include: { user: { select: { name: true } } } }, student: { select: { firstName: true, lastName: true } }, messages: { include: { sender: { select: { name: true } } }, orderBy: { createdAt: "asc" }, take: -200 } } });
  if (!thread) notFound();
  const read = thread.participants.find((p) => p.userId === viewer.id)?.lastReadAt;
  const last = thread.messages.at(-1);
  return (
    <Card className="flex flex-col lg:h-[calc(100dvh-8rem)]">
      <header className="border-b border-line px-5 py-4"><Link href="/messages" className="mb-1 inline-block text-sm font-medium text-link hover:underline lg:hidden">All conversations</Link><h1 className="text-lg">{thread.subject}</h1><p className="text-sm text-muted">With {thread.participants.filter((p) => p.userId !== viewer.id).map((p) => p.user.name).join(", ")}{thread.student ? `, about ${thread.student.firstName} ${thread.student.lastName}` : ""}</p></header>
      <ol className="flex-1 space-y-4 overflow-y-auto px-5 py-5" tabIndex={0} aria-label="Messages">
        {thread.messages.map((m) => { const mine = m.senderId === viewer.id; return <li key={m.id} className={cn("flex flex-col", mine ? "items-end" : "items-start")}><div className={cn("max-w-[85%] rounded-card px-4 py-2.5 text-[0.9375rem] break-words whitespace-pre-wrap", mine ? "rounded-ee-sm bg-primary-soft" : "rounded-es-sm bg-sunken")}>{m.body}</div><p className="mt-1 text-[0.8125rem] text-muted">{mine ? "You" : (m.sender?.name ?? "Former member")}, {formatDateTime(m.createdAt)}</p></li>; })}
        <li><ReadMarker id={id} latest={last?.id ?? ""} unread={Boolean(last && last.senderId !== viewer.id && (!read || last.createdAt > read))} /></li>
      </ol>
      <div className="border-t border-line p-4"><ActionForm action={sendMessage} hidden={{ conversationId: id }} submitLabel="Send" resetOnSuccess fields={[{ name: "body", label: "Reply", type: "textarea", required: true, rows: 2, maxLength: 4000 }]} /></div>
    </Card>
  );
}
