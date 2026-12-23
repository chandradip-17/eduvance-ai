import { Lightbulb } from "lucide-react";
import Link from "next/link";
import { ChartCard } from "@/components/charts";

import { Badge, Card, CardHeader, Delta, EmptyState, Stat } from "@/components/ui/primitives";
import { buildInsights } from "@/lib/ai/insights";
import { auditLabel, formatDateTime, formatMoney, formatPercent, keepWords } from "@/lib/utils";
import { classSummaries, dailyAttendance, examAverages, feeTotals, meanOf } from "@/server/analytics";
import { db } from "@/server/db";
import { insightInput } from "@/server/insights";
import { examTrend, weeklyAttendance } from "@/server/series";
import type { Member } from "@/server/viewer";
import { LatestAnnouncements, More, RecentNotifications, Row, Rows, UpcomingExams } from "./shared";

export async function AdminView({ viewer }: { viewer: Member }) {
  const institutionId = viewer.institutionId;
  const classes = await classSummaries(viewer);
  const ids = classes.map((c) => c.id);
  const [students, teachers, pending, exams, daily, fees, activity, input] = await Promise.all([
    db.student.count({ where: { institutionId, status: "ACTIVE" } }),
    db.teacher.count({ where: { institutionId, user: { status: "ACTIVE" } } }),
    db.user.count({ where: { institutionId, status: "PENDING" } }),
    examAverages(ids), dailyAttendance(ids, 84), feeTotals({ institutionId }),
    db.auditLog.findMany({ where: { institutionId }, include: { actor: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 6 }),
    insightInput(viewer, classes),
  ]);
  const insights = buildInsights(input).slice(0, 3);
  const trend = examTrend(exams);
  const examIds = [...new Set(exams.map((e) => e.examId))];
  const latest = meanOf(exams.filter((e) => e.examId === examIds.at(-1)));
  const previous = meanOf(exams.filter((e) => e.examId === examIds.at(-2)));
  const weeks = weeklyAttendance(daily);
  const nowRate = weeks.at(-1)?.rate as number | null | undefined;
  const checkIns = classes.reduce((sum, c) => sum + c.checkIns, 0);
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Stat label="Active students" value={students} detail={pending > 0 ? `${pending} account requests waiting` : `${classes.length} classes`} href={pending > 0 ? "/people?status=PENDING" : "/students"} />
        <Stat label="Teachers" value={teachers} detail={teachers > 0 ? `${Math.round(students / teachers)} students for each teacher` : "Add your first teacher"} href="/people?role=TEACHER" />
        <Stat label="Attendance this week" value={formatPercent(nowRate)} detail="Late counts as attended" href="/attendance" />
        <Stat label="Latest exam average" value={formatPercent(latest)} detail={<><Delta value={latest !== null && previous !== null ? latest - previous : null} /> since the exam before</>} href="/analytics" />
        <Stat label="Fees collected" value={formatPercent(fees.rate)} detail={`${formatMoney(fees.outstanding, viewer.institution.currency)} outstanding`} href="/fees" />
        <Stat label="Suggested check-ins" value={checkIns} detail="Students whose records have shifted" href="/success" />
      </div>
      <Card>
        <CardHeader title="What needs attention" description="Found by rules that run on class totals. Each one shows its evidence." action={<More href="/insights">All insights</More>} />
        {insights.length === 0 ? <EmptyState icon={Lightbulb} title="Nothing stands out">Insights appear when attendance, results, fees or workload move in an unusual way.</EmptyState> : (
          <ol className="mt-4 grid divide-y divide-line border-t border-line lg:grid-cols-3 lg:divide-x lg:divide-y-0">
            {insights.map((i) => (
              <li key={i.title} className="flex flex-col p-5"><Badge className="self-start">{i.area}</Badge><h3 className="mt-2 text-[0.9375rem]">{keepWords(i.title)}</h3><p className="mt-1 flex-1 text-sm text-muted">{i.evidence}</p><Link href={i.href} className="mt-3 text-sm font-semibold text-link hover:underline">Look into it</Link></li>
            ))}
          </ol>
        )}
      </Card>
      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard kind="line" title="Exam averages by class" description="Every published exam this year" unit="%" domain={[40, 100]} {...trend} />
        <ChartCard kind="area" title="Weekly attendance" description="All classes, last 12 weeks" unit="%" domain={[60, 100]} series={[{ key: "rate", label: "Attendance" }]} data={weeks} />
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <UpcomingExams viewer={viewer} />
        <RecentNotifications userId={viewer.id} />
        <Card>
          <CardHeader title="Recent activity" action={<More href="/audit">Audit log</More>} />
          {activity.length === 0 ? <EmptyState title="No activity yet" /> : <Rows>{activity.map((a) => <Row key={a.id}><span className="min-w-0"><span className="block font-semibold">{auditLabel(a.action)}</span><span className="text-muted">{a.actor?.name ?? "System"}</span></span><span className="shrink-0 text-muted">{formatDateTime(a.createdAt)}</span></Row>)}</Rows>}
        </Card>
      </div>
      <LatestAnnouncements viewer={viewer} />
    </div>
  );
}
