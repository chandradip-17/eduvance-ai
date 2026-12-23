"use client";

import { Loader2, Sparkles } from "lucide-react";
import { startTransition, useActionState } from "react";
import type { ActionState, FormAction } from "@/lib/action-state";
import { Button } from "./ui/button";
import { Notice, SourceBadge } from "./ui/primitives";

/** Runs an AI action and shows its lines with a badge saying where they came from. */
export function AiPanel({ action, data = {}, title, description, label }: { action: FormAction; data?: Record<string, string>; title: string; description: string; label: string }) {
  const [state, dispatch, pending] = useActionState<ActionState, FormData>(action, null);
  const run = () => {
    const form = new FormData();
    for (const [k, v] of Object.entries(data)) form.set(k, v);
    startTransition(() => dispatch(form));
  };
  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-60"><h2 className="text-base">{title}</h2><p className="mt-1 text-sm text-muted">{description}</p></div>
        <Button variant="ai" onClick={run} aria-disabled={pending || undefined}>{pending ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />}{pending ? "Working on it" : state?.ok ? "Try again" : label}</Button>
      </div>
      <div aria-live="polite">
        {state && !state.ok && <Notice tone="bad" className="mt-4">{state.message}</Notice>}
        {state?.ok && state.details && (
          <div className="mt-4 border-t border-line pt-4">
            <SourceBadge provider={state.message} />
            <ul className="mt-3 space-y-2.5 text-[0.9375rem]">
              {state.details.map((line) => {
                const [lead, ...rest] = line.split(": ");
                return <li key={line} className="flex gap-2"><span className="w-14 shrink-0 font-semibold text-ai-ink">{lead}</span><span>{rest.join(": ")}</span></li>;
              })}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
