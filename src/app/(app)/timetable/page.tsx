import { CalendarDays, Plus, X } from "lucide-react";
import type { Metadata } from "next";
import { addEvent, addSlot, deleteEvent, deleteSlot } from "@/actions/teaching";
import { DataTable } from "@/components/data-table";
import { Filters } from "@/components/filters";
import { ActionButton, FormDialog } from "@/components/form";
import { PrintButton } from "@/components/small";
import { Badge, Card, EmptyState, Notice, PageHeader, TabLinks } from "@/components/ui/primitives";
import { EventType } from "@/generated/prisma/enums";
import { can } from "@/lib/permissions";
import { DAYS, findConflicts, formatMinute } from "@/lib/timetable";
import { addDays, dayKey, daysBetween, formatDate, titleCase, todayUtc } from "@/lib/utils";
import { visibleClasses } from "@/server/analytics";
import { db } from "@/server/db";
import { classSubjectScope } from "@/server/scope";
import { requireMember } from "@/server/viewer";

export const metadata: Metadata = { title: "Timetable" };

export default async function TimetablePage({ searchParams }: PageProps<"/timetable">) {
  const viewer = await requireMember("timetable.view");
  const query = await searchParams;
  const manage = can(viewer.role, "timetable.manage");
  const view = (["week", "exams", "calendar"] as const).find((v) => v === query.view) ?? "week";
  const links = manage ? await db.classSubject.findMany({ where: { institutionId: viewer.institutionId }, include: { class: true, subject: true }, orderBy: [{ class: { name: "asc" } }, { subject: { name: "asc" } }] }) : [];
  return (
    <>
      <PageHeader title="Timetable" description="Weekly lessons, exam papers and school events."><PrintButton />
        {manage && view === "week" && <FormDialog label="Add lesson" icon={<Plus aria-hidden />} title="Add a lesson" description="Clashes for the class, the teacher or the room are refused, with the reason." action={addSlot} submitLabel="Add lesson" fields={[{ name: "classSubjectId", label: "Class and subject", type: "select", required: true, options: links.map((l) => ({ value: l.id, label: `${l.class.name}, ${l.subject.name}` })) }, { name: "dayOfWeek", label: "Day", type: "select", required: true, half: true, options: DAYS.map((d, i) => ({ value: String(i + 1), label: d })) }, { name: "room", label: "Room", required: true, half: true, maxLength: 30 }, { name: "start", label: "Starts", type: "time", required: true, half: true }, { name: "end", label: "Ends", type: "time", required: true, half: true }]} />}
        {manage && view === "calendar" && <FormDialog label="Add event" icon={<Plus aria-hidden />} title="Add an event" description="Everyone in the school is notified." action={addEvent} submitLabel="Add event" fields={[{ name: "title", label: "Title", required: true, maxLength: 100 }, { name: "type", label: "Type", type: "select", required: true, half: true, options: Object.values(EventType).map((t) => ({ value: t, label: titleCase(t) })) }, { name: "date", label: "Date", type: "date", required: true, half: true }, { name: "description", label: "Details", type: "textarea", maxLength: 300 }]} />}
      </PageHeader>
      <TabLinks label="Timetable views" current={view} tabs={[{ key: "week", label: "Week", href: "/timetable" }, { key: "exams", label: "Exam papers", href: "/timetable?view=exams" }, { key: "calendar", label: "School calendar", href: "/timetable?view=calendar" }]} />
      {view === "week" ? <Week viewer={viewer} manage={manage} show={String(query.show ?? "")} /> : view === "exams" ? <Papers viewer={viewer} /> : <Calendar viewer={viewer} manage={manage} />}
    </>
  );
}

type V = Awaited<ReturnType<typeof requireMember>>;

async function Week({ viewer, manage, show }: { viewer: V; manage: boolean; show: string }) {
  const staff = viewer.role === "INSTITUTION_ADMIN" || viewer.role === "TEACHER";
  const [classes, teachers] = await Promise.all([visibleClasses(viewer), staff ? db.teacher.findMany({ where: { institutionId: viewer.institutionId }, include: { user: { select: { name: true } } }, orderBy: { user: { name: "asc" } } }) : []]);
  const options = [...(viewer.role === "TEACHER" ? [{ value: `t:${viewer.teacherId}`, label: "My lessons" }] : []), ...classes.map((c) => ({ value: `c:${c.id}`, label: c.name })), ...teachers.filter((t) => t.id !== viewer.teacherId).map((t) => ({ value: `t:${t.id}`, label: t.user.name }))];
  const current = options.find((o) => o.value === show)?.value ?? options[0]?.value;
  if (!current) return <Card><EmptyState icon={CalendarDays} title="No timetable yet">It appears once there is a class to show.</EmptyState></Card>;
  const id = current.slice(2);
  const all = await db.timetableSlot.findMany({ where: { institutionId: viewer.institutionId }, include: { classSubject: { include: { class: true, subject: true, teacher: { include: { user: { select: { name: true } } } } } } }, orderBy: [{ dayOfWeek: "asc" }, { startMinute: "asc" }] });
  const slots = all.filter((s) => (current.startsWith("c:") ? s.classSubject.classId === id : s.classSubject.teacherId === id));
  const conflicts = manage ? findConflicts(all.map((s) => ({ ...s, classId: s.classSubject.classId, className: s.classSubject.class.name, teacherId: s.classSubject.teacherId, teacherName: s.classSubject.teacher?.user.name ?? null, subjectName: s.classSubject.subject.name }))) : [];
  const days = DAYS.map((d, i) => ({ name: d, list: slots.filter((s) => s.dayOfWeek === i + 1), number: i + 1 })).filter((d) => d.number <= 5 || d.list.length > 0);
  const today = todayUtc().getUTCDay() || 7;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">{options.length > 1 ? <Filters filters={[{ name: "show", label: "Show timetable for", value: current, options }]} /> : <span />}{manage && conflicts.length === 0 && <Badge tone="good">No clashes in {all.length} lessons</Badge>}</div>
      {conflicts.length > 0 && <Notice tone="bad" title={`${conflicts.length} clashes to fix`}><ul className="list-disc ps-4">{conflicts.slice(0, 6).map((c) => <li key={c.slotIds.join()}>{c.message}</li>)}</ul></Notice>}
      <div className="grid gap-4 md:grid-cols-2 xl:auto-cols-fr xl:grid-flow-col xl:grid-cols-none">
        {days.map((d) => (
          <Card key={d.name} className={d.number === today ? "border-primary/60" : undefined}>
            <h2 className="flex items-center justify-between border-b border-line px-4 py-3 text-[0.9375rem]">{d.name}{d.number === today && <span className="text-sm font-normal text-link">Today</span>}</h2>
            {d.list.length === 0 ? <p className="p-4 text-sm text-muted">No lessons</p> : <ol className="divide-y divide-line">{d.list.map((s) => <li key={s.id} className="flex items-start justify-between gap-2 px-4 py-3 text-sm"><div className="min-w-0"><p className="tabular text-muted">{formatMinute(s.startMinute)} to {formatMinute(s.endMinute)}</p><p className="font-semibold break-words">{s.classSubject.subject.name}</p><p className="text-muted">{current.startsWith("c:") ? (s.classSubject.teacher?.user.name ?? "No teacher") : s.classSubject.class.name}, {s.room}</p></div>{manage && <ActionButton action={deleteSlot} data={{ id: s.id }} variant="ghost" className="-me-2 px-2" ariaLabel={`Remove ${s.classSubject.subject.name} on ${d.name} at ${formatMinute(s.startMinute)}`} label="" icon={<X aria-hidden />} confirm={{ title: "Remove this lesson?", description: `${s.classSubject.subject.name} for ${s.classSubject.class.name}, ${d.name} at ${formatMinute(s.startMinute)}.`, label: "Remove lesson" }} />}</li>)}</ol>}
          </Card>
        ))}
      </div>
    </div>
  );
}

async function Papers({ viewer }: { viewer: V }) {
  const papers = await db.examPaper.findMany({ where: { classSubject: classSubjectScope(viewer), date: { gte: todayUtc() }, examination: { status: { not: "DRAFT" } } }, include: { examination: true, classSubject: { include: { subject: true, class: true } } }, orderBy: [{ date: "asc" }, { startMinute: "asc" }] });
  return <Card><DataTable caption="Upcoming exam papers" rows={papers} empty={<EmptyState icon={CalendarDays} title="No papers coming up">Scheduled papers show their date, time and room here.</EmptyState>} columns={[
    { key: "p", header: "Paper", cell: (p) => <span className="font-semibold">{p.classSubject.subject.name}<span className="block font-normal text-muted">{p.classSubject.class.name}</span></span> }, { key: "e", header: "Exam", cell: (p) => p.examination.name }, { key: "d", header: "Date", cell: (p) => formatDate(p.date, "en", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }) }, { key: "t", header: "Time", cell: (p) => `${formatMinute(p.startMinute)} to ${formatMinute(p.startMinute + p.durationMin)}` }, { key: "r", header: "Room", cell: (p) => p.room ?? "To be confirmed" }, { key: "in", header: "In", align: "end", cell: (p) => { const n = daysBetween(todayUtc(), p.date); return n === 0 ? "Today" : `${n} days`; } },
  ]} /></Card>;
}

async function Calendar({ viewer, manage }: { viewer: V; manage: boolean }) {
  const from = addDays(todayUtc(), -7);
  const [events, exams] = await Promise.all([db.calendarEvent.findMany({ where: { institutionId: viewer.institutionId, date: { gte: from } }, orderBy: { date: "asc" } }), db.examination.findMany({ where: { institutionId: viewer.institutionId, status: "SCHEDULED", endDate: { gte: from } } })]);
  const items = [...events.map((e) => ({ id: e.id, date: e.date, title: e.title, type: e.type as string, text: e.description, own: true })), ...exams.map((e) => ({ id: e.id, date: e.startDate, title: `${e.name} starts`, type: "EXAM", text: `Ends ${formatDate(e.endDate)}`, own: false }))].sort((a, b) => a.date.getTime() - b.date.getTime());
  const months = [...new Set(items.map((i) => dayKey(i.date).slice(0, 7)))];
  if (items.length === 0) return <Card><EmptyState icon={CalendarDays} title="Nothing on the calendar">Events, holidays and exam periods appear here.</EmptyState></Card>;
  return <div className="space-y-6">{months.map((m) => <Card key={m}><h2 className="px-5 pt-5 text-base">{formatDate(`${m}-01`, "en", { month: "long", year: "numeric", timeZone: "UTC" })}</h2><ul className="mt-3 divide-y divide-line border-t border-line">{items.filter((i) => dayKey(i.date).startsWith(m)).map((i) => <li key={i.id} className="flex items-start gap-5 px-5 py-4 text-sm"><span className="w-12 shrink-0 text-center"><span className="block font-display text-xl leading-none font-semibold">{i.date.getUTCDate()}</span><span className="text-muted">{formatDate(i.date, "en", { weekday: "short", timeZone: "UTC" })}</span></span><span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-2 font-semibold">{i.title}<Badge tone={i.type === "HOLIDAY" ? "good" : i.type === "EXAM" ? "warn" : "info"}>{titleCase(i.type)}</Badge></span>{i.text && <span className="text-muted">{i.text}</span>}</span>{manage && i.own && <ActionButton action={deleteEvent} data={{ id: i.id }} variant="ghost" label="Remove" confirm={{ title: `Remove ${i.title}?`, description: "It disappears from everyone's calendar.", label: "Remove event" }} />}</li>)}</ul></Card>)}</div>;
}
