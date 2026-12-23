import { CalendarDays, Megaphone } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Badge, Card, CardHeader, EmptyState } from "@/components/ui/primitives";
import { formatMinute } from "@/lib/timetable";
import { formatDate, formatDateTime, todayUtc } from "@/lib/utils";
import { db } from "@/server/db";
import { announcementScope } from "@/server/feeds";
import { classSubjectScope } from "@/server/scope";
import type { Member } from "@/server/viewer";

export function More({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="text-sm font-semibold text-link hover:underline">{children}</Link>;
}
export function Rows({ children }: { children: ReactNode }) {
  return <ul className="mt-3 divide-y divide-line border-t border-line">{children}</ul>;
}
export function Row({ children }: { children: ReactNode }) {
  return <li className="flex items-center justify-between gap-3 px-5 py-3 text-sm">{children}</li>;
}

export async function UpcomingExams({ viewer }: { viewer: Member }) {
  const papers = await db.examPaper.findMany({
    where: { classSubject: classSubjectScope(viewer), date: { gte: todayUtc() }, examination: { status: "SCHEDULED" } },
    include: { examination: { select: { name: true } }, classSubject: { include: { subject: true, class: true } } }, orderBy: [{ date: "asc" }, { startMinute: "asc" }], take: 5,
  });
  return (
    <Card>
      <CardHeader title="Upcoming exams" action={<More href="/timetable?view=exams">Exam timetable</More>} />
      {papers.length === 0 ? <EmptyState icon={CalendarDays} title="No exams scheduled">Papers appear here once an exam is scheduled.</EmptyState> : (
        <Rows>{papers.map((p) => (
          <Row key={p.id}>
            <span className="min-w-0"><span className="block font-semibold">{p.classSubject.subject.name}, {p.classSubject.class.name}</span><span className="text-muted">{p.examination.name}{p.room ? `, ${p.room}` : ""}</span></span>
            <span className="tabular shrink-0 text-end">{formatDate(p.date, "en", { day: "numeric", month: "short", timeZone: "UTC" })}<span className="block text-muted">{formatMinute(p.startMinute)}</span></span>
          </Row>
        ))}</Rows>
      )}
    </Card>
  );
}

export async function LatestAnnouncements({ viewer }: { viewer: Member }) {
  const items = await db.announcement.findMany({ where: announcementScope(viewer), include: { author: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 3 });
  return (
    <Card>
      <CardHeader title="Announcements" action={<More href="/announcements">All announcements</More>} />
      {items.length === 0 ? <EmptyState icon={Megaphone} title="Nothing new">School news appears here.</EmptyState> : (
        <Rows>{items.map((a) => (
          <li key={a.id} className="px-5 py-3 text-sm"><p className="flex items-start justify-between gap-3 font-semibold">{a.title}{a.important && <Badge tone="warn">Important</Badge>}</p><p className="mt-0.5 line-clamp-2 text-muted">{a.body}</p></li>
        ))}</Rows>
      )}
    </Card>
  );
}

export async function RecentNotifications({ userId }: { userId: string }) {
  const items = await db.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 5 });
  return (
    <Card>
      <CardHeader title="Notifications" action={<More href="/notifications">All notifications</More>} />
      {items.length === 0 ? <EmptyState title="You are up to date" /> : (
        <Rows>{items.map((n) => (
          <li key={n.id} className="text-sm"><Link href={n.href ?? "/notifications"} className="block px-5 py-3 hover:bg-sunken/60"><span className="flex justify-between gap-3"><span className={n.readAt ? "" : "font-semibold"}>{n.title}{!n.readAt && <span className="sr-only"> (unread)</span>}</span><span className="shrink-0 text-muted">{formatDateTime(n.createdAt)}</span></span><span className="line-clamp-1 text-muted">{n.body}</span></Link></li>
        ))}</Rows>
      )}
    </Card>
  );
}
