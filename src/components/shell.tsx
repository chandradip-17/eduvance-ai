"use client";

import {
  Bell, BarChart3, BookOpenCheck, Building2, CalendarClock, ClipboardCheck, FileText, GraduationCap, HeartHandshake, LayoutDashboard, Lightbulb, LogOut, Map, Megaphone, Menu,
  MessageSquare, NotebookPen, School, ScrollText, Settings, Sparkles, UserRound, Users, WalletCards, Award, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { logout } from "@/actions/account";
import type { NavGroups, NavKey } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogTrigger } from "./ui/dialog";

const ICONS: Record<NavKey, LucideIcon> = {
  dashboard: LayoutDashboard, insights: Lightbulb, success: HeartHandshake, students: GraduationCap, people: Users, academics: School, attendance: ClipboardCheck, exams: BookOpenCheck,
  assignments: NotebookPen, timetable: CalendarClock, fees: WalletCards, scholarships: Award, analytics: BarChart3, assistant: Sparkles, roadmap: Map, portfolio: UserRound,
  messages: MessageSquare, announcements: Megaphone, notifications: Bell, audit: ScrollText, institutions: Building2, settings: Settings,
};

function NavList({ groups, label, onNavigate }: { groups: NavGroups; label: string; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="flex-1 space-y-5 px-3 py-4">
      {groups.map((g) => (
        <div key={g.label}>
          <p className="px-3 pb-1.5 text-[0.8125rem] text-rail-ink/75">{g.label}</p>
          <ul className="space-y-0.5">
            {g.items.map((item) => {
              const Icon = ICONS[item.key] ?? FileText;
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <li key={item.key}>
                  <Link href={item.href} onClick={onNavigate} aria-current={active ? "page" : undefined}
                    className={cn("flex min-h-10 items-center gap-3 rounded-control px-3 py-2 text-[0.9375rem] font-medium transition-colors", active ? "bg-rail-active text-white" : "text-rail-ink hover:bg-white/8 hover:text-white")}>
                    <Icon className="size-[1.125rem] shrink-0" aria-hidden />{item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

type Props = { groups: NavGroups; labels: { main: string; menu: string; signOut: string }; user: { name: string; role: string }; school: string };

function RailFooter({ user, labels }: Pick<Props, "user" | "labels">) {
  return (
    <div className="flex items-center justify-between gap-2 border-t border-white/12 p-3">
      <Link href="/settings" className="min-w-0 rounded-control px-2 py-1 hover:bg-white/8">
        <span className="block truncate text-sm font-semibold text-white">{user.name}</span>
        <span className="block truncate text-[0.8125rem] text-rail-ink">{user.role}</span>
      </Link>
      <form action={logout}>
        <Button type="submit" variant="ghost" size="icon" className="text-rail-ink hover:bg-white/10 hover:text-white" aria-label={labels.signOut} title={labels.signOut}><LogOut /></Button>
      </form>
    </div>
  );
}

export function Sidebar(props: Props) {
  return (
    <aside className="on-rail no-print sticky top-0 hidden h-dvh w-64 shrink-0 flex-col overflow-y-auto bg-rail lg:flex">
      <div className="px-5 pt-5"><Link href="/dashboard" className="inline-block"><Logo inverse /></Link><p className="mt-2 truncate text-sm text-rail-ink">{props.school}</p></div>
      <NavList groups={props.groups} label={props.labels.main} />
      <RailFooter {...props} />
    </aside>
  );
}

export function MobileNav(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="ghost" size="icon" className="lg:hidden" aria-label={props.labels.menu}><Menu /></Button></DialogTrigger>
      <DialogContent side title={props.labels.main}>
        <div className="flex min-h-full flex-col">
          <div className="px-5 pt-5"><Logo inverse /><p className="mt-2 text-sm text-rail-ink">{props.school}</p></div>
          <NavList groups={props.groups} label={props.labels.main} onNavigate={() => setOpen(false)} />
          <RailFooter {...props} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
