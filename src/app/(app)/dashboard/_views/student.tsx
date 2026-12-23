import { CalendarClock, Check, Map, NotebookPen } from "lucide-react";
import Link from "next/link";
import { toggleTask } from "@/actions/ai";
import { ChartCard } from "@/components/charts";
import { ActionButton } from "@/components/form";
import { ButtonLink } from "@/components/ui/button";
import { Badge, Card, CardHeader, Delta, EmptyState, Stat } from "@/components/ui/primitives";
import { formatMinute } from "@/lib/timetable";
import { daysBetween, formatDate, formatPercent, todayUtc } from "@/lib/utils";
import { loadSupportInputs } from "@/server/academics";
import { assessSupport } from "@/lib/support-engine";
import { db } from "@/server/db";
import { classSubjectScope } from "@/server/scope";
import type { Member } from "@/server/viewer";
import { LatestAnnouncements, More, Row, Rows, UpcomingExams } from "./shared";

export async function StudentView({ viewer }: { viewer: Member }) {
  if (!viewer.studentId) return <EmptyState title="Your account is not linked yet">Ask the school office to link it to your student record.</EmptyState>;
  const studentId = viewer.studentId;
  const today = todayUtc();
  const scope = classSubjectScope(viewer);
  const [inputs, open, lessons, plan, nextPaper] = await Promise.all([
    loadSupportInputs([studentId]),
    db.assignment.findMany({ where: { classSubject: scope, status: "PUBLISHED", submissions: { none: { studentId } }, OR: [{ dueAt: { gte: new Date() } }, { allowLate: true }] }, include: { classSubject: { include: { subject: true } } }, orderBy: { dueAt: "asc" } }),
    db.timetableSlot.findMany({ where: { classSubject: scope, dayOfWeek: today.getUTCDay() || 7 }, include: { classSubject: { include: { subject: true } } }, orderBy: { startMinute: "asc" } }),
    db.learningPlan.findFirst({ where: { studentId, status: "ACTIVE" }, include: { tasks: { orderBy: [{ week: "asc" }, { position: "asc" }] } } }),
    db.examPaper.findFirst({ where: { classSubject: scope, date: { gte: today }, examination: { status: "SCHEDULED" } }, include: { classSubject: { include: { subject: true } } }, orderBy: { date: "asc" } }),
  ]);
  const input = inputs.get(studentId);
  const result = input && assessSupport(input);
  const tasks = plan?.tasks.filter((t) => !t.doneAt).slice(0, 4) ?? [];
  const late = open.filter((a) => a.dueAt < new Date()).length;
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Attendance" value={formatPercent(result?.metrics.attendanceRate)} detail="Last 30 school days" href="/attendance" />
        <Stat label="Latest exam average" value={formatPercent(result?.metrics.latestAverage)} detail={<><Delta value={result?.metrics.academicChange ?? null} /></>} href="/exams" />
        <Stat label="Work to hand in" value={open.length} detail={late ? `${late} past the due date` : "Nothing is late"} href="/assignments" />
        <Stat label="Next exam" value={nextPaper ? `${daysBetween(today, nextPaper.date)} days` : "None"} detail={nextPaper ? nextPaper.classSubject.subject.name : "Nothing scheduled"} href="/timetable?view=exams" />
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Next on your roadmap" description={plan?.goal} action={<More href="/roadmap">Open roadmap</More>} />
          {!plan ? <EmptyState icon={Map} title="Make a study roadmap" action={<ButtonLink href="/roadmap">Create roadmap</ButtonLink>}>It uses your results, topics and exam dates to plan each week.</EmptyState>
            : tasks.length === 0 ? <EmptyState icon={Check} title="Every task is done" action={<ButtonLink href="/roadmap">Plan the next weeks</ButtonLink>} /> : (
            <Rows>{tasks.map((t) => <Row key={t.id}><span className="min-w-0"><span className="block font-semibold">{t.title}</span><span className="text-muted">Week {t.week}, {t.minutes} minutes</span></span><ActionButton action={toggleTask} data={{ id: t.id }} label="Done" ariaLabel={`Mark done: ${t.title}`} icon={<Check aria-hidden />} /></Row>)}</Rows>
          )}
        </Card>
        <Card>
          <CardHeader title="To hand in" action={<More href="/assignments">All assignments</More>} />
          {open.length === 0 ? <EmptyState icon={NotebookPen} title="Nothing to hand in">New work shows up here with its due date.</EmptyState> : (
            <Rows>{open.slice(0, 5).map((a) => <li key={a.id}><Link href={`/assignments/${a.id}`} className="flex items-center justify-between gap-3 px-5 py-3 text-sm hover:bg-sunken/60"><span className="min-w-0"><span className="block font-semibold">{a.title}</span><span className="text-muted">{a.classSubject.subject.name}</span></span>{a.dueAt < new Date() ? <Badge tone="warn">Late, still accepted</Badge> : <span className="shrink-0 text-muted">Due {formatDate(a.dueAt)}</span>}</Link></li>)}</Rows>
          )}
        </Card>
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <ChartCard kind="line" title="Your exam averages" description="Each published exam" unit="%" domain={[0, 100]} series={[{ key: "average", label: "Your average" }]} data={(input?.exams ?? []).map((e) => ({ label: e.name, average: Math.round(e.average) }))} />
        <Card>
          <CardHeader title="Where effort pays off" description="Topics with the most room to grow in your graded work." />
          {!result?.weakTopics.length ? <EmptyState title="No topic stands out">Graded assignments will fill this in.</EmptyState> : <Rows>{result.weakTopics.slice(0, 4).map((t) => <Row key={`${t.subject}${t.topic}`}><span><span className="block font-semibold">{t.topic}</span><span className="text-muted">{t.subject}</span></span><span className="tabular text-muted">{Math.round(t.percent)}%</span></Row>)}</Rows>}
          <div className="border-t border-line p-4"><ButtonLink variant="ai" href="/assistant?prompt=weak">Ask the assistant for help</ButtonLink></div>
        </Card>
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader title="Lessons today" action={<More href="/timetable">Timetable</More>} />
          {lessons.length === 0 ? <EmptyState icon={CalendarClock} title="No lessons today" /> : <Rows>{lessons.map((l) => <Row key={l.id}><span><span className="block font-semibold">{l.classSubject.subject.name}</span><span className="text-muted">{l.room}</span></span><span className="tabular text-muted">{formatMinute(l.startMinute)}</span></Row>)}</Rows>}
        </Card>
        <UpcomingExams viewer={viewer} /><LatestAnnouncements viewer={viewer} />
      </div>
    </div>
  );
}
