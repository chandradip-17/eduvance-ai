import { ClipboardCheck, Download, SearchCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { saveRegister } from "@/actions/teaching";
import { ChartCard } from "@/components/charts";
import { DataTable } from "@/components/data-table";
import { Filters } from "@/components/filters";
import { ActionForm } from "@/components/form";
import { MarkRest } from "@/components/small";
import { buttonStyles } from "@/components/ui/button";
import { Badge, Card, CardHeader, EmptyState, Notice, PageHeader, Stat, StatusBadge, TabLinks } from "@/components/ui/primitives";
import { findPatterns } from "@/lib/attendance-patterns";
import { attendanceRate } from "@/lib/support-engine";
import { can } from "@/lib/permissions";
import { addDays, dayKey, formatDate, formatPercent, todayUtc } from "@/lib/utils";
import { dailyAttendance, visibleClasses } from "@/server/analytics";
import { db } from "@/server/db";
import { classScope, classSubjectScope, studentScope } from "@/server/scope";
import { weeklyAttendance } from "@/server/series";
import { requireMember, type Member } from "@/server/viewer";

export const metadata: Metadata = { title: "Attendance" };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const CHOICES = [["PRESENT", "Present"], ["LATE", "Late"], ["ABSENT", "Absent"], ["EXCUSED", "Excused"]] as const;

export default async function AttendancePage({ searchParams }: PageProps<"/attendance">) {
  const viewer = await requireMember("attendance.view");
  const query = await searchParams;
  if (!can(viewer.role, "attendance.mark")) return <LearnerAttendance viewer={viewer} studentId={one(query.student)} />;
  const view = ["register", "history", "patterns"].find((v) => v === one(query.view)) ?? "register";
  return (
    <>
      <PageHeader title="Attendance" description="Take registers, look back, and spot unusual patterns early."><a download className={buttonStyles({ variant: "secondary" })} href="/api/export/attendance"><Download aria-hidden />Export</a></PageHeader>
      <TabLinks label="Attendance views" current={view} tabs={[{ key: "register", label: "Take register", href: "/attendance" }, { key: "history", label: "History", href: "/attendance?view=history" }, { key: "patterns", label: "Patterns", href: "/attendance?view=patterns" }]} />
      {view === "register" ? <Register viewer={viewer} classId={one(query.class)} session={one(query.session)} date={one(query.date)} /> : view === "history" ? <History viewer={viewer} classId={one(query.class)} /> : <Patterns viewer={viewer} />}
    </>
  );
}

async function Register({ viewer, classId, session, date }: { viewer: Member; classId: string; session: string; date: string }) {
  const classes = await db.class.findMany({ where: classScope(viewer), include: { subjects: { where: classSubjectScope(viewer), include: { subject: true }, orderBy: { subject: { name: "asc" } } } }, orderBy: [{ grade: "asc" }, { section: "asc" }] });
  if (classes.length === 0) return <Card><EmptyState icon={ClipboardCheck} title="No classes yet">Registers appear once you are assigned to a class.</EmptyState></Card>;
  const cls = classes.find((c) => c.id === classId) ?? classes.find((c) => c.classTeacherId === viewer.teacherId) ?? classes[0];
  const daily = viewer.role === "INSTITUTION_ADMIN" || cls.classTeacherId === viewer.teacherId;
  const sessions = [...(daily ? [{ value: "DAILY", label: "Daily register" }] : []), ...cls.subjects.map((s) => ({ value: s.id, label: `${s.subject.name} lesson` }))];
  const current = sessions.find((s) => s.value === session)?.value ?? sessions[0]?.value ?? "";
  const today = todayUtc();
  const day = /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)) && new Date(date) <= today ? new Date(`${date}T00:00:00Z`) : today;
  const [students, marks] = await Promise.all([
    db.student.findMany({ where: { classId: cls.id, status: "ACTIVE" }, orderBy: [{ rollNo: "asc" }, { lastName: "asc" }] }),
    db.attendance.findMany({ where: { classId: cls.id, date: day, sessionKey: current } }),
  ]);
  const saved = new Map(marks.map((m) => [m.studentId, m]));
  const days = [...Array(14).keys()].map((i) => addDays(today, -i)).filter((d) => d.getUTCDay() % 6 !== 0);
  if (!days.some((d) => dayKey(d) === dayKey(day))) days.unshift(day);
  return (
    <Card>
      <div className="border-b border-line p-4"><Filters filters={[{ name: "class", label: "Class", value: cls.id, options: classes.map((c) => ({ value: c.id, label: c.name })) }, { name: "session", label: "Session", value: current, options: sessions }, { name: "date", label: "Date", value: dayKey(day), options: days.map((d) => ({ value: dayKey(d), label: dayKey(d) === dayKey(today) ? "Today" : formatDate(d, "en", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }) })) }]} /></div>
      {!current ? <EmptyState title="You do not teach a subject in this class" /> : students.length === 0 ? <EmptyState title="No active students in this class" /> : (
        <ActionForm key={`${cls.id}${current}${dayKey(day)}`} action={saveRegister} hidden={{ classId: cls.id, session: current, date: dayKey(day) }} submitLabel={marks.length ? "Update register" : "Save register"} className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted">{marks.length ? "This register is saved. Changes update it." : "Families of absent students are notified when you save."}</p><MarkRest /></div>
          <ul className="divide-y divide-line rounded-card border border-line">
            {students.map((s) => {
              const mark = saved.get(s.id);
              return (
                <li key={s.id} data-register-row className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-2.5">
                  <fieldset className="contents"><legend className="float-start min-w-44 flex-1 text-[0.9375rem] font-semibold"><span className="tabular me-3 font-normal text-muted">{s.rollNo ?? ""}</span>{s.firstName} {s.lastName}</legend>
                    <div className="flex flex-wrap gap-1">{CHOICES.map(([value, label]) => <label key={value} className="mark" data-mark={value}><input type="radio" name={`status:${s.id}`} value={value} defaultChecked={mark?.status === value} className="sr-only" />{label}</label>)}</div>
                    <label className="flex items-center gap-2 text-sm text-muted">Minutes late<input name={`late:${s.id}`} type="number" min={1} max={300} aria-label={`Minutes late for ${s.firstName} ${s.lastName}`} defaultValue={mark?.minutesLate ?? undefined} className="h-9 w-16 rounded-control border border-control/60 bg-surface px-2 text-ink" /></label>
                  </fieldset>
                </li>
              );
            })}
          </ul>
        </ActionForm>
      )}
    </Card>
  );
}

async function History({ viewer, classId }: { viewer: Member; classId: string }) {
  const classes = await visibleClasses(viewer);
  const chosen = classes.filter((c) => !classId || c.id === classId);
  const ids = chosen.map((c) => c.id);
  const from = addDays(todayUtc(), -56);
  const [daily, students] = await Promise.all([
    dailyAttendance(ids, 56),
    db.student.findMany({ where: { AND: [studentScope(viewer), { classId: { in: ids }, status: "ACTIVE" }] }, select: { id: true, firstName: true, lastName: true, class: { select: { name: true } }, attendance: { where: { sessionKey: "DAILY", date: { gte: from } }, select: { status: true } } } }),
  ]);
  const dates = [...new Set(daily.map((d) => d.date))].reverse().slice(0, 15);
  const count = (list: { status: string; count: number }[], s: string) => list.filter((x) => x.status === s).reduce((n, x) => n + x.count, 0);
  const people = students.map((s) => ({ id: s.id, name: `${s.firstName} ${s.lastName}`, className: s.class?.name ?? "", rate: attendanceRate(s.attendance), absent: s.attendance.filter((a) => a.status === "ABSENT").length, late: s.attendance.filter((a) => a.status === "LATE").length })).sort((a, b) => (a.rate ?? 101) - (b.rate ?? 101));
  return (
    <div className="space-y-6">
      <Filters keep={{ view: "history" }} filters={[{ name: "class", label: "Class", value: classId, all: "All classes", options: classes.map((c) => ({ value: c.id, label: c.name })) }]} />
      <ChartCard kind="area" title="Weekly attendance" description="Last eight weeks of daily registers" unit="%" domain={[60, 100]} series={[{ key: "rate", label: "Attendance" }]} data={weeklyAttendance(daily)} />
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Card><CardHeader title="Day by day" /><div className="mt-3"><DataTable caption="Attendance by day" rows={dates.map((d) => ({ id: d, list: daily.filter((x) => x.date === d) }))} empty={<EmptyState title="No registers yet" />} columns={[{ key: "d", header: "Day", cell: (r) => <span className="font-semibold">{formatDate(r.id, "en", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })}</span> }, { key: "p", header: "Present", align: "end", cell: (r) => count(r.list, "PRESENT") }, { key: "l", header: "Late", align: "end", cell: (r) => count(r.list, "LATE") }, { key: "a", header: "Absent", align: "end", cell: (r) => count(r.list, "ABSENT") }, { key: "e", header: "Excused", align: "end", cell: (r) => count(r.list, "EXCUSED") }]} /></div></Card>
        <Card><CardHeader title="Student by student" description="Lowest attendance first" /><div className="mt-3"><DataTable caption="Attendance by student" rows={people.slice(0, 15)} empty={<EmptyState title="No students" />} columns={[{ key: "n", header: "Student", cell: (p) => <Link href={`/success/${p.id}`} className="font-semibold hover:underline">{p.name}<span className="block font-normal text-muted">{p.className}</span></Link> }, { key: "r", header: "Attendance", align: "end", cell: (p) => formatPercent(p.rate) }, { key: "a", header: "Absent", align: "end", cell: (p) => p.absent }, { key: "l", header: "Late", align: "end", cell: (p) => p.late }]} /></div></Card>
      </div>
    </div>
  );
}

async function Patterns({ viewer }: { viewer: Member }) {
  const rows = await db.attendance.findMany({ where: { class: classScope(viewer), student: { status: "ACTIVE" }, date: { gte: addDays(todayUtc(), -84) } }, select: { studentId: true, classId: true, date: true, status: true, sessionKey: true, student: { select: { firstName: true, lastName: true } }, class: { select: { name: true } }, classSubject: { select: { subject: { select: { name: true } } } } } });
  const findings = findPatterns(rows.map((r) => ({ studentId: r.studentId, studentName: `${r.student.firstName} ${r.student.lastName}`, classId: r.classId, className: r.class.name, date: dayKey(r.date), session: r.sessionKey === "DAILY" ? "DAILY" : "SUBJECT", subject: r.classSubject?.subject.name, status: r.status })));
  const LABEL = { class_day: "Whole class", weekday: "Weekday", streak: "In a row", lateness: "Lateness", missed_lessons: "Missed lessons" };
  return (
    <div className="space-y-4">
      <Notice title="A pattern is a question, not an answer">These rules compare registers from the last 12 weeks. There may be a good reason, such as a clinic visit or a late bus. Ask before you act.</Notice>
      <Card>{findings.length === 0 ? <EmptyState icon={SearchCheck} title="No unusual patterns">Registers from the last 12 weeks look normal.</EmptyState> : (
        <ul className="divide-y divide-line">{findings.slice(0, 20).map((f) => <li key={f.title + f.date} className="grid gap-x-5 gap-y-2 px-5 py-4 sm:grid-cols-[8.5rem_minmax(0,1fr)_auto] sm:items-start"><div><Badge tone={f.kind === "class_day" ? "info" : "warn"}>{LABEL[f.kind]}</Badge></div><div><h2 className="text-[0.9375rem]">{f.title}</h2><p className="mt-0.5 text-sm text-muted">{f.detail} Last seen {formatDate(f.date)}.</p></div><Link className="text-sm font-semibold text-link hover:underline" href={f.studentId ? `/success/${f.studentId}` : `/attendance?view=history&class=${f.classId}`}>{f.studentId ? "Open student" : "Open class"}</Link></li>)}</ul>
      )}</Card>
    </div>
  );
}

async function LearnerAttendance({ viewer, studentId }: { viewer: Member; studentId: string }) {
  const students = await db.student.findMany({ where: studentScope(viewer), orderBy: { firstName: "asc" }, include: { class: { include: { classTeacher: true } } } });
  const student = students.find((s) => s.id === studentId) ?? students[0];
  if (!student) return <EmptyState title="No student record linked yet">Ask the school office to link your account.</EmptyState>;
  const rows = await db.attendance.findMany({ where: { studentId: student.id, date: { gte: addDays(todayUtc(), -84) } }, include: { classSubject: { include: { subject: true } } }, orderBy: { date: "desc" } });
  const daily = rows.filter((r) => r.sessionKey === "DAILY");
  const count = (s: string) => daily.filter((r) => r.status === s).length;
  const notable = rows.filter((r) => r.status !== "PRESENT");
  const teacher = student.class?.classTeacher?.userId;
  return (
    <>
      <PageHeader title="Attendance" description={`${student.firstName} ${student.lastName}, last 12 weeks`}>{teacher && <Link className={buttonStyles({ variant: "secondary" })} href={`/messages?to=${teacher}&student=${student.id}`}>Message class teacher</Link>}</PageHeader>
      {students.length > 1 && <TabLinks label="Children" current={student.id} tabs={students.map((s) => ({ key: s.id, label: s.firstName, href: `/attendance?student=${s.id}` }))} />}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Attendance" value={formatPercent(attendanceRate(daily))} detail={`${daily.length} school days`} /><Stat label="Absent" value={count("ABSENT")} detail="Days" /><Stat label="Late" value={count("LATE")} detail="Counts as attended" /><Stat label="Excused" value={count("EXCUSED")} detail="Left out of the rate" /></div>
      <div className="mt-6 grid items-start gap-6 xl:grid-cols-2">
        <ChartCard kind="area" title="Week by week" unit="%" domain={[0, 100]} series={[{ key: "rate", label: "Attendance" }]} data={weeklyAttendance([...daily].reverse().map((d) => ({ date: dayKey(d.date), classId: d.classId, status: d.status, count: 1 })))} />
        <Card><CardHeader title="Absences and lateness" /><div className="mt-3"><DataTable caption="Absences and lateness" rows={notable.slice(0, 15)} empty={<EmptyState title="Nothing to show">Present every day in this period.</EmptyState>} columns={[{ key: "date", header: "Date", cell: (r) => <span className="font-semibold">{formatDate(r.date)}</span> }, { key: "session", header: "Session", cell: (r) => r.classSubject?.subject.name ?? "Daily register" }, { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} label={r.minutesLate ? `Late, ${r.minutesLate} min` : undefined} /> }]} /></div></Card>
      </div>
    </>
  );
}
