import { Check, Map, RefreshCw } from "lucide-react";
import type { Metadata } from "next";
import { createPlan, toggleTask } from "@/actions/ai";
import { ActionButton, ActionForm, FormDialog, type Field } from "@/components/form";
import { Card, EmptyState, Meter, PageHeader, SourceBadge, TabLinks } from "@/components/ui/primitives";
import { can } from "@/lib/permissions";
import { addDays, cn, daysBetween, formatDate, todayUtc } from "@/lib/utils";
import { db } from "@/server/db";
import { studentScope } from "@/server/scope";
import { requireMember } from "@/server/viewer";

export const metadata: Metadata = { title: "Learning roadmap" };

export default async function RoadmapPage({ searchParams }: PageProps<"/roadmap">) {
  const viewer = await requireMember("roadmap.view");
  const chosen = String((await searchParams).student ?? "");
  const edit = can(viewer.role, "roadmap.use");
  const students = edit || viewer.role === "GUARDIAN" ? await db.student.findMany({ where: studentScope(viewer), select: { id: true, firstName: true, classId: true }, orderBy: { firstName: "asc" } }) : await db.student.findMany({ where: { AND: [studentScope(viewer), { id: chosen }] }, select: { id: true, firstName: true, classId: true } });
  const student = students.find((s) => s.id === chosen) ?? students[0];
  if (!student) return <Card><EmptyState icon={Map} title="No roadmap to show">Open a student first, or ask the office to link your account.</EmptyState></Card>;
  const [plan, subjects] = await Promise.all([
    db.learningPlan.findFirst({ where: { studentId: student.id, status: "ACTIVE" }, include: { tasks: { include: { subject: true }, orderBy: [{ week: "asc" }, { position: "asc" }] } } }),
    db.classSubject.findMany({ where: { classId: student.classId ?? "" }, include: { subject: true }, orderBy: { subject: { name: "asc" } } }),
  ]);
  const fields: Field[] = [
    { name: "goal", label: "What do you want to reach?", required: true, maxLength: 200, placeholder: "Feel ready for the maths final", defaultValue: plan?.goal }, { name: "hoursPerWeek", label: "Hours a week outside class", type: "number", required: true, half: true, min: 1, max: 20, defaultValue: plan?.hoursPerWeek ?? 5 }, { name: "weeks", label: "Weeks", type: "number", required: true, half: true, min: 1, max: 8, defaultValue: plan?.weeks ?? 4 },
    { name: "focus[]", label: "Subjects to put first", type: "checkboxes", options: subjects.map((s) => ({ value: s.subjectId, label: s.subject.name })), help: "Leave empty to decide from your results." },
  ];
  const done = plan?.tasks.filter((t) => t.doneAt).length ?? 0;
  const week = plan ? Math.min(plan.weeks, Math.max(1, Math.floor(daysBetween(plan.startsOn, todayUtc()) / 7) + 1)) : 1;
  return (
    <>
      <PageHeader title="Learning roadmap" description={edit ? "A weekly plan from your own results, topics and exam dates." : `The study plan ${student.firstName} is working on.`}>
        {edit && plan && <FormDialog label="Update from latest results" icon={<RefreshCw aria-hidden />} title="Update your roadmap" description="Unfinished tasks from past weeks move to the front. The current plan is archived." action={createPlan} submitLabel="Update roadmap" fields={fields} />}
      </PageHeader>
      {students.length > 1 && <TabLinks label="Children" current={student.id} tabs={students.map((s) => ({ key: s.id, label: s.firstName, href: `/roadmap?student=${s.id}` }))} />}
      {!plan ? (edit ? <Card className="max-w-2xl p-5 sm:p-6"><h2 className="mb-4 text-lg">Plan your next weeks</h2><ActionForm action={createPlan} fields={fields} submitLabel="Create roadmap" /></Card> : <Card><EmptyState icon={Map} title={`${student.firstName} has no roadmap yet`}>Students create their own from their dashboard.</EmptyState></Card>) : (
        <div className="space-y-6">
          <Card className="grid gap-6 p-5 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <div><SourceBadge provider={plan.provider} /><h2 className="mt-3 text-xl">{plan.goal}</h2><p className="mt-2 text-[0.9375rem]">{plan.rationale}</p></div>
            <div className="self-end text-sm"><p className="flex justify-between font-semibold"><span>{done} of {plan.tasks.length} done</span><span>Week {week} of {plan.weeks}</span></p><Meter value={done} max={Math.max(1, plan.tasks.length)} label="Tasks done" tone="good" className="mt-2" /><p className="mt-2 text-muted">{plan.hoursPerWeek} hours a week, until {formatDate(addDays(plan.startsOn, plan.weeks * 7 - 1))}</p></div>
          </Card>
          <ol className="grid gap-6 xl:grid-cols-2">
            {Array.from({ length: plan.weeks }, (_, i) => i + 1).map((w) => (
              <li key={w}><Card className={cn("h-full", w === week && "border-primary/60")}>
                <h2 className="flex items-baseline justify-between px-5 pt-5 text-base">Week {w}<span className="text-sm font-normal text-muted">{w === week ? "This week" : `From ${formatDate(addDays(plan.startsOn, (w - 1) * 7), "en", { day: "numeric", month: "short", timeZone: "UTC" })}`}</span></h2>
                <ul className="mt-3 divide-y divide-line border-t border-line">{plan.tasks.filter((t) => t.week === w).map((t) => (
                  <li key={t.id} className="flex items-start gap-3 px-5 py-3.5 text-sm">
                    {edit ? <ActionButton action={toggleTask} data={{ id: t.id }} variant={t.doneAt ? "primary" : "secondary"} pressed={Boolean(t.doneAt)} ariaLabel={`${t.title}, done`} label="" icon={<Check aria-hidden className={t.doneAt ? "" : "opacity-25"} />} className="size-8 px-0" /> : <span className={cn("mt-0.5 inline-flex size-6 items-center justify-center rounded-full border border-line", t.doneAt && "border-good bg-good-soft text-good-ink")}>{t.doneAt && <Check className="size-4" aria-hidden />}<span className="sr-only">{t.doneAt ? "Done" : "Not done"}</span></span>}
                    <div className="min-w-0 flex-1"><p className={cn("font-semibold", t.doneAt && "text-muted line-through")}>{t.title}</p><p className="mt-0.5 text-muted">{t.detail}</p></div><span className="tabular shrink-0 text-muted">{t.minutes} min</span>
                  </li>
                ))}</ul>
              </Card></li>
            ))}
          </ol>
        </div>
      )}
    </>
  );
}
