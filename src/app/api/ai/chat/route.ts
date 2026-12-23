import { z } from "zod";
import { INTENTS } from "@/lib/ai/offline";
import { can } from "@/lib/permissions";
import { assistantContext } from "@/server/ai/context";
import { streamReply, type Turn } from "@/server/ai/assistant";
import { recordInteraction } from "@/server/ai/provider";
import { db } from "@/server/db";
import { sameOrigin } from "@/server/http";
import { getLocale } from "@/server/locale";
import { hitLimit } from "@/server/rate-limit";
import { getViewer, isMember } from "@/server/viewer";

export const maxDuration = 90;

const Body = z.object({
  message: z.string().trim().min(1).max(6000),
  conversationId: z.string().max(40).optional(),
  intent: z.enum(INTENTS).optional(),
});

const problem = (status: number, error: string) => Response.json({ error }, { status });

/** Streams newline-delimited JSON: {conversationId}, then {text} pieces, then {done, id, provider, model}. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return problem(403, "This request came from another site.");
  const viewer = await getViewer();
  if (!viewer || !isMember(viewer)) return problem(401, "Your session has ended. Sign in again.");
  if (!can(viewer.role, "assistant.use")) return problem(403, "The assistant is not available for your role.");
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return problem(400, "Write a message of up to 6,000 characters.");
  if (await hitLimit(`ai:${viewer.id}`, 15, 60)) return problem(429, "That was a lot of questions. Wait a minute and try again.");

  const { message, intent } = parsed.data;
  const existing = parsed.data.conversationId
    ? await db.aIConversation.findFirst({
        where: { id: parsed.data.conversationId, userId: viewer.id },
        include: { interactions: { orderBy: { createdAt: "desc" }, take: 10, select: { prompt: true, response: true } } },
      })
    : null;
  if (parsed.data.conversationId && !existing) return problem(404, "That conversation no longer exists.");
  const conversation = existing ?? (await db.aIConversation.create({ data: { userId: viewer.id, title: message.replace(/\s+/g, " ").slice(0, 60) } }));
  const history: Turn[] = [...(existing?.interactions ?? [])].reverse().flatMap((i) => [
    { role: "user" as const, content: i.prompt },
    { role: "assistant" as const, content: i.response },
  ]);
  const [context, locale] = await Promise.all([assistantContext(viewer), getLocale()]);

  const encoder = new TextEncoder();
  const started = Date.now();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: object) => {
        if (!request.signal.aborted) controller.enqueue(encoder.encode(`${JSON.stringify(data)}\n`));
      };
      try {
        send({ conversationId: conversation.id });
        const reply = await streamReply({ history, message, context, locale, intent: intent ?? null, signal: request.signal, onText: (text) => send({ text }) });
        if (reply.text) {
          const saved = await recordInteraction({
            userId: viewer.id, kind: "CHAT", prompt: message, response: reply.text, provider: reply.provider, model: reply.model,
            inputTokens: reply.inputTokens, outputTokens: reply.outputTokens, latencyMs: Date.now() - started, conversationId: conversation.id,
          });
          await db.aIConversation.update({ where: { id: conversation.id }, data: { updatedAt: new Date() } });
          send({ done: true, id: saved.id, provider: reply.provider });
        }
      } catch (error) {
        console.error("Assistant stream failed", error);
        send({ error: "The reply was interrupted. Try again." });
      } finally {
        try { controller.close(); } catch { /* the browser already closed the stream */ }
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
