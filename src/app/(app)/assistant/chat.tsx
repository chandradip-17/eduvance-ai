"use client";

import { ArrowUp, MessageSquarePlus, Square, ThumbsDown, ThumbsUp, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { deleteChat, rateReply } from "@/actions/ai";
import { ActionButton, controlStyles } from "@/components/form";
import { Button, buttonStyles } from "@/components/ui/button";
import { Notice, SourceBadge } from "@/components/ui/primitives";
import type { Intent } from "@/lib/ai/offline";
import type { Messages } from "@/lib/i18n/messages";
import { cn } from "@/lib/utils";

type Item = { id: string; role: "user" | "assistant"; text: string; provider?: string; saved?: boolean; helpful?: boolean | null };

export function Chat({ t, online, student, chats, conversationId, initial, prompts, draft }: {
  t: Messages["assistant"]; online: boolean; student: boolean; chats: { id: string; title: string }[]; conversationId: string | null; initial: Item[]; prompts: { intent: Intent; text: string }[]; draft: string;
}) {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>(initial);
  const [text, setText] = useState(draft);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<{ message: string; retry: string } | null>(null);
  const chat = useRef(conversationId);
  const abort = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (items.length) end.current?.scrollIntoView({ block: "end" }); }, [items]);
  useEffect(() => () => abort.current?.abort(), []);

  async function ask(message: string, intent?: Intent) {
    const question = message.trim();
    if (!question || busy) return;
    const replyId = `r${items.length}-${question.length}`;
    setFailed(null); setText(""); setBusy(true);
    setItems((list) => [...list, { id: `${replyId}-q`, role: "user", text: question }, { id: replyId, role: "assistant", text: "" }]);
    const change = (patch: (item: Item) => Item) => setItems((list) => list.map((i) => (i.id === replyId ? patch(i) : i)));
    const drop = () => setItems((list) => list.filter((i) => i.id !== replyId && i.id !== `${replyId}-q`));
    const controller = new AbortController();
    abort.current = controller;
    let received = false;
    try {
      const response = await fetch("/api/ai/chat", { method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal, body: JSON.stringify({ message: question, conversationId: chat.current ?? undefined, intent }) });
      if (!response.ok || !response.body) throw new Error(((await response.json().catch(() => null)) as { error?: string } | null)?.error ?? "The assistant did not answer. Try again.");
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          const event = JSON.parse(line) as { conversationId?: string; text?: string; done?: boolean; id?: string; provider?: string; error?: string };
          if (event.error) throw new Error(event.error);
          if (event.conversationId) chat.current = event.conversationId;
          if (event.text) { received = true; change((i) => ({ ...i, text: i.text + event.text })); }
          if (event.done) change((i) => ({ ...i, provider: event.provider, id: event.id ?? i.id, saved: true }));
        }
      }
      if (!conversationId && chat.current) router.replace(`/assistant?chat=${chat.current}`, { scroll: false });
      else router.refresh();
    } catch (error) {
      if (!received) drop();
      if (!controller.signal.aborted) setFailed({ message: error instanceof Error ? error.message : "The assistant did not answer. Try again.", retry: question });
      else if (!received) setText(question);
    } finally {
      setBusy(false);
      box.current?.focus();
    }
  }

  const pick = (p: { intent: Intent; text: string }) => {
    // Summarizing needs the reader's own text, so that prompt only fills the box.
    if (p.intent === "summarize") { setText(`${p.text}\n`); box.current?.focus(); } else void ask(p.text, p.intent);
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_16rem]">
      <section aria-label={t.title} className="card flex min-h-[34rem] flex-col lg:h-[calc(100dvh-8rem)]">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4"><h1 className="text-lg">{t.title}</h1>{items.length > 0 && <Link href="/assistant" className={buttonStyles({ variant: "secondary", size: "sm" })}><MessageSquarePlus aria-hidden />{t.newChat}</Link>}</header>
        <div className="flex-1 overflow-y-auto px-5 py-5" tabIndex={0} role="log" aria-label={t.title} aria-busy={busy}>
          {items.length === 0 ? (
            <div className="mx-auto flex h-full max-w-2xl flex-col justify-center py-6">
              <h2 className="text-2xl">{student ? t.emptyStudent : t.emptyTeacher}</h2>
              <ul className="mt-5 grid gap-2 sm:grid-cols-2">{prompts.map((p) => <li key={p.intent}><button type="button" onClick={() => pick(p)} className="h-full w-full rounded-card border border-line px-4 py-3 text-start text-[0.9375rem] font-medium transition-colors hover:border-ai/60 hover:bg-ai-soft">{p.text}</button></li>)}</ul>
            </div>
          ) : (
            <ol className="mx-auto max-w-3xl space-y-6">
              {items.map((item) => item.role === "user" ? (
                <li key={item.id} className="flex justify-end"><p className="max-w-[85%] rounded-card rounded-ee-sm bg-primary-soft px-4 py-2.5 text-[0.9375rem] break-words whitespace-pre-wrap">{item.text}</p></li>
              ) : (
                <li key={item.id}>
                  {item.text ? <div className="prose-chat text-[0.9375rem]"><Markdown remarkPlugins={[remarkGfm]} disallowedElements={["img"]}>{item.text}</Markdown></div> : <p className="animate-wait text-sm text-muted">{t.thinking}…</p>}
                  {item.saved && item.provider && (
                    <div className="mt-3 flex flex-wrap items-center gap-2"><SourceBadge provider={item.provider} />
                      <ActionButton action={rateReply} data={{ id: item.id, helpful: "yes" }} variant="ghost" pressed={item.helpful === true} className={cn("px-2", item.helpful === true && "bg-sunken")} ariaLabel={t.helpful} label="" icon={<ThumbsUp aria-hidden />} /><ActionButton action={rateReply} data={{ id: item.id, helpful: "no" }} variant="ghost" pressed={item.helpful === false} className={cn("px-2", item.helpful === false && "bg-sunken")} ariaLabel={t.notHelpful} label="" icon={<ThumbsDown aria-hidden />} />
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
          {failed && <Notice tone="bad" className="mx-auto mt-5 max-w-3xl"><p role="alert">{failed.message}</p><Button size="sm" variant="secondary" className="mt-2" onClick={() => void ask(failed.retry)}>{t.retry}</Button></Notice>}
          <div ref={end} />
        </div>
        <form className="border-t border-line p-4" onSubmit={(e) => { e.preventDefault(); void ask(text); }}>
          <div className="mx-auto flex max-w-3xl items-end gap-2">
            <label htmlFor="ask" className="sr-only">{t.placeholder}</label>
            <textarea id="ask" ref={box} rows={Math.min(6, Math.max(1, text.split("\n").length))} maxLength={6000} value={text} placeholder={t.placeholder} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void ask(text); } }} className={cn(controlStyles, "resize-none py-2.5 placeholder:whitespace-nowrap")} />
            {busy ? <Button size="icon" variant="secondary" aria-label={t.stop} onClick={() => abort.current?.abort()}><Square /></Button> : <Button type="submit" size="icon" aria-label={t.send} aria-disabled={!text.trim() || undefined}><ArrowUp /></Button>}
          </div>
          <p className="mx-auto mt-2 max-w-3xl text-[0.8125rem] text-muted">{online ? `${t.online} ${t.privacy}` : t.offline}</p>
        </form>
      </section>
      <aside className="card h-fit p-4 lg:max-h-[calc(100dvh-8rem)] lg:overflow-y-auto">
        <h2 className="text-[0.9375rem]">{t.history}</h2>
        {chats.length === 0 ? <p className="mt-2 text-sm text-muted">Your chats are saved here. Only you can see them.</p> : (
          <ul className="mt-2 space-y-0.5">{chats.map((c) => <li key={c.id} className={cn("flex items-center rounded-control", c.id === conversationId && "bg-sunken")}><Link href={`/assistant?chat=${c.id}`} aria-current={c.id === conversationId ? "page" : undefined} className="min-w-0 flex-1 truncate px-2 py-2 text-sm hover:underline">{c.title}</Link><ActionButton action={deleteChat} data={{ id: c.id }} variant="ghost" className="px-2" ariaLabel={`Delete chat: ${c.title}`} label="" icon={<Trash2 aria-hidden />} danger confirm={{ title: "Delete this chat?", description: "It is removed for good.", label: "Delete chat" }} /></li>)}</ul>
        )}
      </aside>
    </div>
  );
}
