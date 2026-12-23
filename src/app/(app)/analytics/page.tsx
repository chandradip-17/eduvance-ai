import { Download } from "lucide-react";
import type { Metadata } from "next";
import { ChartCard } from "@/components/charts";
import { DataTable } from "@/components/data-table";
import { Filters } from "@/components/filters";
import { PrintButton } from "@/components/small";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui/primitives";
import { buttonStyles } from "@/components/ui/button";
import { can } from "@/lib/permissions";
import { readList } from "@/lib/list";
import { LEVELS } from "@/lib/support-engine";
import { formatPercent } from "@/lib/utils";
import { dailyAttendance, examAverages, latestSnapshots, meanOf, rateOf, topicAverages, visibleClasses } from "@/server/analytics";
import { classSubjectScope } from "@/server/scope";
import { examTrend, subjectBars, weeklyAttendance } from "@/server/series";
import { requireMember } from "@/server/viewer";

export const metadata: Metadata = { title: "Analytics" };

export default async function AnalyticsPage({ searchParams }: PageProps<"/analytics">) {
  const viewer = await requireMember("analytics.view");
  const state = readList("/analytics", await searchParams, { sorts: ["name"], filters: ["class", "weeks"] });
  const classes = await visibleClasses(viewer);
  const chosen = classes.filter((c) => !state.filters.class || c.id === state.filters.class);
  const ids = chosen.map((c) => c.id);
  const weeks = [4, 8, 12].includes(Number(state.filters.weeks)) ? Number(state.filters.weeks) : 12;
  const [exams, daily, topics, snapshots] = await Promise.all([
    examAverages(ids), dailyAttendance(ids, weeks * 7), topicAverages({ classSubject: { AND: [classSubjectScope(viewer), { classId: { in: ids } }] }, status: { not: "DRAFT" } }), latestSnapshots(ids),
  ]);
  const subjects = [...new Set(exams.map((e) => e.subject))].sort();
  const latest = exams.filter((e) => e.examId === exams.at(-1)?.examId);
  const matrix = subjects.map((subject) => ({ id: subject, subject, cells: chosen.map((c) => latest.find((e) => e.subject === subject && e.classId === c.id)?.average ?? null) }));
  const compare = chosen.map((c) => {
    const own = latest.filter((e) => e.classId === c.id);
    const entries = own.reduce((s, e) => s + e.entries, 0);
    return { id: c.id, name: c.name, students: c._count.students, average: meanOf(own), pass: entries ? (own.reduce((s, e) => s + e.passed, 0) / entries) * 100 : null, attendance: rateOf(daily.filter((d) => d.classId === c.id)), checkIns: snapshots.filter((s) => s.classId === c.id && (s.level === "SUPPORT" || s.level === "PRIORITY")).length };
  });
  const exportLink = (type: string, label: string) => <a download key={type} href={`/api/export/${type}${state.filters.class ? `?class=${state.filters.class}` : ""}`} className={buttonStyles({ variant: "secondary", size: "sm" })}><Download aria-hidden />{label}</a>;
  return (
    <>
      <PageHeader title="Analytics" description="Attendance, results and coursework for the classes you can see."><PrintButton label="Print report" /></PageHeader>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <Filters filters={[
          { name: "class", label: "Class", value: state.filters.class, all: "All classes", options: classes.map((c) => ({ value: c.id, label: c.name })) },
          { name: "weeks", label: "Attendance period", value: String(weeks), options: [4, 8, 12].map((w) => ({ value: String(w), label: `Last ${w} weeks` })) },
        ]} />
        <div className="no-print flex flex-wrap gap-2">{exportLink("results", "Results")}{exportLink("attendance", "Attendance")}{can(viewer.role, "students.view") && exportLink("students", "Students")}</div>
      </div>
      <div className="space-y-6">
        <div className="grid gap-6 xl:grid-cols-2">
          <ChartCard kind="line" title="Exam averages" description="Average of all papers, by published exam" unit="%" domain={[40, 100]} {...examTrend(exams)} />
          <ChartCard kind="area" title="Weekly attendance" description={`Last ${weeks} weeks`} unit="%" domain={[60, 100]} series={[{ key: "rate", label: "Attendance" }]} data={weeklyAttendance(daily)} />
          <ChartCard kind="rows" title="Subjects in the latest exam" description={exams.at(-1)?.exam ?? "No published exam"} unit="%" series={[{ key: "average", label: "Average" }]} data={subjectBars(exams)} />
          <ChartCard kind="bars" title="Support suggestions" description="Students at each level, from this week's records" series={[{ key: "count", label: "Students" }]} data={(["ON_TRACK", "WATCH", "SUPPORT", "PRIORITY"] as const).map((l) => ({ label: LEVELS[l].label, count: snapshots.filter((s) => s.level === l).length }))} />
        </div>
        <Card><CardHeader title="Class comparison" description={`Latest exam and the last ${weeks} weeks of attendance`} /><div className="mt-3"><DataTable caption="Class comparison" rows={compare} empty={<EmptyState title="No classes to compare" />} columns={[
          { key: "name", header: "Class", cell: (c) => <span className="font-semibold">{c.name}</span> }, { key: "students", header: "Students", align: "end", cell: (c) => c.students }, { key: "avg", header: "Exam average", align: "end", cell: (c) => formatPercent(c.average) },
          { key: "pass", header: "Papers passed", align: "end", cell: (c) => formatPercent(c.pass) }, { key: "att", header: "Attendance", align: "end", cell: (c) => formatPercent(c.attendance) }, { key: "chk", header: "Check-ins", align: "end", cell: (c) => c.checkIns },
        ]} /></div></Card>
        <Card><CardHeader title="Subject by class" description="Average in the latest published exam" /><div className="mt-3"><DataTable caption="Subject averages by class" rows={matrix} empty={<EmptyState title="No published results yet" />} columns={[
          { key: "subject", header: "Subject", cell: (r) => <span className="font-semibold">{r.subject}</span> }, ...chosen.map((c, i) => ({ key: c.id, header: c.name, align: "end" as const, cell: (r: (typeof matrix)[number]) => formatPercent(r.cells[i]) })),
        ]} /></div></Card>
        <Card><CardHeader title="Hardest topics" description="Lowest averages in graded assignments. Good candidates for re-teaching." /><div className="mt-3"><DataTable caption="Hardest topics" rows={topics.slice(0, 8).map((t) => ({ id: `${t.className}-${t.subject}-${t.topic}`, ...t }))} empty={<EmptyState title="No graded assignments yet" />} columns={[
          { key: "topic", header: "Topic", cell: (t) => <span className="font-semibold">{t.topic}</span> }, { key: "subject", header: "Subject", cell: (t) => t.subject }, { key: "class", header: "Class", cell: (t) => t.className }, { key: "pct", header: "Average", align: "end", cell: (t) => formatPercent(t.percent) },
        ]} /></div></Card>
      </div>
    </>
  );
}
