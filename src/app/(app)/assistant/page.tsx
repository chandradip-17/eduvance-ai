import type { Metadata } from "next";
import { INTENTS, type Intent } from "@/lib/ai/offline";
import { aiConfigured } from "@/server/ai/provider";
import { db } from "@/server/db";
import { getMessages } from "@/server/locale";
import { requireMember } from "@/server/viewer";
import { Chat } from "./chat";

export const metadata: Metadata = { title: "AI assistant" };
const STUDENT: Intent[] = ["weak", "plan", "exam", "explain", "practice", "summarize"];
const STAFF: Intent[] = ["classes", "interventions", "lesson", "quiz", "assignment", "summarize"];

export default async function AssistantPage({ searchParams }: PageProps<"/assistant">) {
  const viewer = await requireMember("assistant.use");
  const [query, t] = await Promise.all([searchParams, getMessages()]);
  const chats = await db.aIConversation.findMany({ where: { userId: viewer.id }, orderBy: { updatedAt: "desc" }, take: 30, select: { id: true, title: true } });
  const open = typeof query.chat === "string" ? await db.aIConversation.findFirst({ where: { id: query.chat, userId: viewer.id }, include: { interactions: { orderBy: { createdAt: "asc" } } } }) : null;
  const student = viewer.role === "STUDENT";
  const start = INTENTS.find((i) => i === query.prompt);
  return (
    <Chat key={open?.id ?? "new"} t={t.assistant} online={aiConfigured()} student={student} chats={chats} conversationId={open?.id ?? null} draft={start ? t.assistant.prompts[start] : ""}
      initial={(open?.interactions ?? []).flatMap((i) => [{ id: `${i.id}-q`, role: "user" as const, text: i.prompt }, { id: i.id, role: "assistant" as const, text: i.response, provider: i.provider, saved: true, helpful: i.helpful }])}
      prompts={(student ? STUDENT : STAFF).map((intent) => ({ intent, text: t.assistant.prompts[intent] }))} />
  );
}
