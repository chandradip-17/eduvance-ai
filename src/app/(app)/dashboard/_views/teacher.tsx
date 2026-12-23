import { CalendarClock, CheckCircle2, HeartHandshake } from "lucide-react";
import Link from "next/link";
import { ChartCard } from "@/components/charts";
import { ButtonLink } from "@/components/ui/button";
import { Avatar, Card, CardHeader, EmptyState, LevelBadge, Stat } from "@/components/ui/primitives";
import { formatMinute } from "@/lib/timetable";
import { formatPercent, todayUtc } from "@/lib/utils";
import { classSummaries, examAverages, latestSnapshots } from "@/server/analytics";
import { db } from "@/server/db";
import { classSubjectScope } from "@/server/scope";
import { subjectBars, examTrend } from "@/server/series";
import type { Member } from "@/server/viewer";
import { LatestAnnouncements, More, Row, Rows, UpcomingExams } from "./shared";

export async function TeacherView({ viewer }: { viewer: Member }) {
  const today = todayUtc();
  const weekday = today.getUTCDay() || 7;
  const classes = await classSummaries(viewer);
  const ids = classes.map((c) => c.id);
  const mine = classSubjectScope(viewer);
  const [snapshots, led, lessons, toGrade, marking, exams] = await Promise.all([
    latestSnapshots(ids),
    db.class.findMany({ where: { classTeacherId: viewer.teacherId ?? "" }, select: { id: true, name: true, attendance: { where: { date: today, sessionKey: "DAILY" }, select: { id: true }, take: 1 } } }),
    db.timetableSlot.findMany({ where: { classSubject: mine, dayOfWeek: weekday }, include: { classSubject: { include: { class: true, subject: true } } }, orderBy: { startMinute: "asc" } }),
    db.submission.count({ where: { status: { not: "GRADED" }, assignment: { classSubject: mine } } }),
    db.examPaper.count({ where: { classSubject: mine, examination: { status: "MARKING" } } }),
    examAverages(ids),
  ]);
  const checkIns = snapshots.filter((s) => s.level === "PRIORITY" || s.level === "SUPPORT").sort((a, b) => b.score - a.score);
  const open = led.filter((c) => c.attendance.length === 0);
  const attendance = classes.filter((c) => c.attendance !== null);
  const average = attendance.length ? attendance.reduce((sum, c) => sum + (c.attendance ?? 0) * c.students, 0) / attendance.reduce((sum, c) => sum + c.students, 0) : null;
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Students to check in with" value={checkIns.length} detail="Across your classes" href="/success" />
        <Stat label="Submissions to grade" value={toGrade} detail="Oldest first in each assignment" href="/assignments" />
        <Stat label="Papers open for marks" value={marking} detail={marking ? "Marks entry is open" : "Nothing waiting"} href="/exams" />
        <Stat label="Attendance, last two weeks" value={formatPercent(average)} detail="All your classes" href="/attendance" />
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card>
          <CardHeader title="Start with these students" description="Ordered by how strongly recent records suggest a conversation would help." action={<More href="/success">All students</More>} />
          {checkIns.length === 0 ? <EmptyState icon={HeartHandshake} title="No check-ins suggested">Recent records show no pattern that needs attention.</EmptyState> : (
            <Rows>{checkIns.slice(0, 5).map((s) => (
              <li key={s.studentId}><Link href={`/success/${s.studentId}`} className="flex items-center gap-3 px-5 py-3 text-sm hover:bg-sunken/60"><Avatar name={s.name} /><span className="min-w-0 flex-1"><span className="block font-semibold">{s.name}</span><span className="text-muted">{s.className}</span></span><LevelBadge level={s.level} /></Link></li>
            ))}</Rows>
          )}
        </Card>
        <Card>
          <CardHeader title="Today" action={<More href="/timetable">Full timetable</More>} />
          {open.length > 0 && weekday <= 5 && (
            <div className="mx-5 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-control bg-warn-soft px-4 py-3 text-sm"><span>The daily register for {open.map((c) => c.name).join(" and ")} is still open.</span><ButtonLink size="sm" href={`/attendance?class=${open[0].id}`}>Take register</ButtonLink></div>
          )}
          {lessons.length === 0 ? <EmptyState icon={weekday > 5 ? CheckCircle2 : CalendarClock} title="No lessons today">Your next lessons are in the timetable.</EmptyState> : (
            <Rows>{lessons.map((l) => <Row key={l.id}><span><span className="block font-semibold">{l.classSubject.subject.name}</span><span className="text-muted">{l.classSubject.class.name}, {l.room}</span></span><span className="tabular text-muted">{formatMinute(l.startMinute)} to {formatMinute(l.endMinute)}</span></Row>)}</Rows>
          )}
        </Card>
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard kind="line" title="Exam averages" description="All subjects in your classes" unit="%" domain={[40, 100]} {...examTrend(exams)} />
        <ChartCard kind="rows" title="Latest exam by subject" description="Average across your classes" unit="%" series={[{ key: "average", label: "Average" }]} data={subjectBars(exams)} />
      </div>
      <div className="grid gap-6 xl:grid-cols-2"><UpcomingExams viewer={viewer} /><LatestAnnouncements viewer={viewer} /></div>
    </div>
  );
}
