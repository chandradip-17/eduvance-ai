import { CheckCircle2 } from "lucide-react";
import type { Metadata } from "next";
import { institutionBrief } from "@/actions/ai";
import { AiPanel } from "@/components/ai-panel";
import { DataTable } from "@/components/data-table";
import { ButtonLink } from "@/components/ui/button";
import { Badge, Card, CardHeader, Delta, EmptyState, PageHeader } from "@/components/ui/primitives";
import { buildInsights } from "@/lib/ai/insights";
import { formatPercent, keepWords } from "@/lib/utils";
import { classSummaries } from "@/server/analytics";
import { insightInput } from "@/server/insights";
import { requireMember } from "@/server/viewer";

export const metadata: Metadata = { title: "Institution insights" };

export default async function InsightsPage() {
  const viewer = await requireMember("insights.view");
  const classes = await classSummaries(viewer);
  const input = await insightInput(viewer, classes);
  const insights = buildInsights(input);
  return (
    <>
      <PageHeader title="Institution insights" description="Findings from class totals across attendance, results, fees and workload. No individual student is named here." />
      <div className="space-y-6">
        <Card>
          <CardHeader title="Findings" description="Strongest first. Each finding is a rule, so the same data always gives the same answer." />
          {insights.length === 0 ? <EmptyState icon={CheckCircle2} title="Nothing stands out">Findings appear when a number moves further than its rule allows.</EmptyState> : (
            <ol className="mt-4 divide-y divide-line border-t border-line">
              {insights.map((i) => (
                <li key={i.title} className="grid gap-x-6 gap-y-2 p-5 md:grid-cols-[7rem_minmax(0,1fr)_auto] md:items-start">
                  <div><Badge>{i.area}</Badge></div>
                  <div className="max-w-2xl"><h3 className="text-base">{keepWords(i.title)}</h3><p className="mt-1 text-sm text-muted">{i.evidence}</p><p className="mt-2 text-sm"><span className="font-semibold">Next step.</span> {i.action}</p></div>
                  <ButtonLink href={i.href} size="sm" variant="secondary">Open</ButtonLink>
                </li>
              ))}
            </ol>
          )}
        </Card>
        <AiPanel action={institutionBrief} title="Leadership brief" description="Turns the class totals below into talking points for your next staff meeting." label="Write a brief" />
        <Card>
          <CardHeader title="Class by class" description="The figures behind the findings. Changes compare the latest exam or two weeks with the period before." />
          <div className="mt-3">
            <DataTable caption="Class summary" rows={classes} empty={<EmptyState title="No classes yet" />} columns={[
              { key: "name", header: "Class", cell: (c) => <span className="font-semibold">{c.name}</span> },
              { key: "students", header: "Students", align: "end", cell: (c) => c.students },
              { key: "attendance", header: "Attendance", align: "end", cell: (c) => <>{formatPercent(c.attendance)} <span className="block text-xs"><Delta value={c.attendanceChange} /></span></> },
              { key: "average", header: "Exam average", align: "end", cell: (c) => <>{formatPercent(c.average)} <span className="block text-xs"><Delta value={c.averageChange} /></span></> },
              { key: "low", header: "Lowest subject", cell: (c) => (c.subjects[0] ? `${c.subjects[0].subject}, ${formatPercent(c.subjects[0].average)}` : "No results") },
              { key: "check", header: "Check-ins", align: "end", cell: (c) => c.checkIns },
            ]} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Teaching load" description="Lessons a week and work waiting for a grade." />
          <div className="mt-3"><DataTable caption="Teaching load" rows={input.workload.map((w) => ({ id: w.teacher, ...w }))} empty={<EmptyState title="No teachers yet" />} columns={[
            { key: "teacher", header: "Teacher", cell: (w) => <span className="font-semibold">{w.teacher}</span> }, { key: "periods", header: "Lessons a week", align: "end", cell: (w) => w.periods }, { key: "ungraded", header: "Waiting for a grade", align: "end", cell: (w) => w.ungraded },
          ]} /></div>
        </Card>
      </div>
    </>
  );
}
