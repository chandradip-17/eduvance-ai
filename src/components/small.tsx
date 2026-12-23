"use client";

import { CheckCheck, Printer } from "lucide-react";
import { useEffect, useRef } from "react";
import { markConversationRead } from "@/actions/community";
import { Button } from "./ui/button";

export function PrintButton({ label = "Print" }: { label?: string }) {
  return <Button variant="secondary" onClick={() => window.print()}><Printer aria-hidden />{label}</Button>;
}

/** Ticks "present" for every student who has no mark yet. */
export function MarkRest() {
  return (
    <Button variant="secondary" size="sm" onClick={(event) => {
      const form = event.currentTarget.closest("form");
      form?.querySelectorAll<HTMLElement>("[data-register-row]").forEach((row) => {
        if (!row.querySelector("input[type=radio]:checked")) row.querySelector<HTMLInputElement>("input[value=PRESENT]")?.click();
      });
    }}><CheckCheck aria-hidden />Mark the rest present</Button>
  );
}

/** Clears the unread state once a conversation is on screen, and keeps the newest message in view. */
export function ReadMarker({ id, unread, latest }: { id: string; unread: boolean; latest: string }) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [latest]);
  useEffect(() => {
    if (!unread) return;
    const form = new FormData();
    form.set("id", id);
    void markConversationRead(null, form);
  }, [id, unread]);
  return <div ref={end} />;
}
