"use client";

import { PenLine } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Thread = { id: string; subject: string; people: string; about: string | null; preview: string; unread: boolean };

export function ThreadList({ threads }: { threads: Thread[] }) {
  const pathname = usePathname();
  const reading = pathname !== "/messages";
  return (
    <nav aria-label="Conversations" className={cn("card h-fit overflow-hidden lg:max-h-[calc(100dvh-8rem)] lg:overflow-y-auto", reading && "hidden lg:block")}>
      <div className="flex items-center justify-between border-b border-line p-4"><h2 className="text-base">Conversations</h2><ButtonLink href="/messages#new" size="sm"><PenLine aria-hidden />New</ButtonLink></div>
      {threads.length === 0 ? <p className="p-5 text-sm text-muted">No conversations yet.</p> : (
        <ul className="divide-y divide-line">{threads.map((t) => {
          const active = pathname === `/messages/${t.id}`;
          return <li key={t.id}><Link href={`/messages/${t.id}`} aria-current={active ? "page" : undefined} className={cn("block px-4 py-3 text-sm hover:bg-sunken/60", active && "bg-primary-soft")}><span className="flex justify-between gap-2"><span className={cn("truncate", t.unread && "font-bold")}>{t.people}</span>{t.unread && <span className="shrink-0 font-semibold text-link">New</span>}</span><span className="block truncate font-medium">{t.subject}</span><span className="block truncate text-muted">{t.about ? `About ${t.about}. ` : ""}{t.preview}</span></Link></li>;
        })}</ul>
      )}
    </nav>
  );
}
