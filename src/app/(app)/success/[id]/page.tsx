import { HeartHandshake } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { closeIntervention, createIntervention, extendIntervention } from "@/actions/teaching";
import { supportIdeas } from "@/actions/ai";
import { AiPanel } from "@/components/ai-panel";
import { ChartCard } from "@/components/charts";
import { ActionButton, FormDialog } from "@/components/form";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader, EmptyState, LevelBadge, Meter, Notice, PageHeader, StatusBadge } from "@/components/ui/primitives";
import { assessSupport, LEVELS, suggestInterventions } from "@/lib/support-engine";
import { addDays, dayKey, formatDate, todayUtc } from "@/lib/utils";
import { loadSupportInputs } from "@/server/academics";
import { db } from "@/server/db";
import { studentScope } from "@/server/scope";
import { requireMember } from "@/server/viewer";

export const metadata: Metadata = { title: "Support view" };
const short = (d: Date) => formatDate(d, "en", { day: "numeric", month: "short", timeZone: "UTC" });

export default async function StudentSuccessPage({ params }: PageProps<"/success/[id]">) {
  const viewer = await requireMember("success.view");
  const { id } = await params;
  const student = await db.student.findFirst({
    where: { AND: [{ id }, studentScope(viewer)] },
    include: { class: true, snapshots: { orderBy: { date: "asc" }, where: { date: { gte: addDays(todayUtc(), -120) } } }, interventions: { orderBy: { createdAt: "desc" }, include: { createdBy: { select: { name: true } } } }, guardians: { where: { isPrimary: true }, include: { guardian: true } } },
  });
  if (!student) notFound();
  const input = (await loadSupportInputs([student.id])).get(student.id);
  if (!input) notFound();
  const result = assessSupport(input);
  const name = `${student.firstName} ${student.lastName}`;
  const taken = new Set(student.interventions.filter((i) => i.status === "ACTIVE" || i.status === "PLANNED").map((i) => i.factor));
  const ideas = suggestInterventions(result).filter((s) => !taken.has(s.factor));
  const fields = (d?: { title: string; description: string; reviewInDays: number }) => [
    { name: "title", label: "What will you do?", required: true, maxLength: 120, defaultValue: d?.title }, { name: "description", label: "Details", type: "textarea" as const, required: true, maxLength: 1000, defaultValue: d?.description },
    { name: "reviewAt", label: "Review on", type: "date" as const, required: true, min: dayKey(addDays(todayUtc(), 1)), defaultValue: dayKey(addDays(todayUtc(), d?.reviewInDays ?? 14)) },
  ];
  const history = student.snapshots.map((s) => ({ label: short(s.date), score: s.score }));
  const guardian = student.guardians[0]?.guardian;
  return (
    <>
      <PageHeader title={name} description={`${student.class?.name ?? "No class"}. Student number ${student.studentNo}.`} back={{ href: "/success", label: "student success" }}>
        <ButtonLink variant="secondary" href={`/students/${student.id}`}>Full profile</ButtonLink>
        {guardian?.userId && <ButtonLink variant="secondary" href={`/messages?to=${guardian.userId}&student=${student.id}`}>Message guardian</ButtonLink>}
      </PageHeader>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Card className="p-5">
          <h2 className="text-base">This week</h2>
          <p className="mt-3 font-display text-5xl font-semibold">{result.score}<span className="text-lg text-muted"> of 100</span></p>
          <div className="mt-2"><LevelBadge level={result.level} /></div>
          <p className="mt-3 text-sm text-muted">{LEVELS[result.level].meaning} A higher score means more recent signals, not a worse student.</p>
          <div className="mt-5 border-t border-line pt-4 text-sm">
            <div className="flex justify-between font-semibold"><span>Confidence</span><span>{result.confidence}%</span></div>
            <Meter value={result.confidence} label="Confidence" className="mt-2" />
            <p className="mt-2 text-muted">How much record there is to judge from. It says nothing about the student.</p>
          </div>
          {result.outlook && <div className="mt-5 border-t border-line pt-4 text-sm"><p className="font-semibold">If nothing changes</p><p className="mt-1">The next exam average would land between <strong>{result.outlook.low}%</strong> and <strong>{result.outlook.high}%</strong>.</p><p className="mt-1 text-muted">A straight line through {result.outlook.exams} exams, widened by how far results stray from it. It is an estimate.</p></div>}
        </Card>
        <Card>
          <CardHeader title="Why the score is what it is" description="Every point comes from one of these rules." />
          <ul className="mt-4 divide-y divide-line border-t border-line">
            {result.factors.map((f) => (
              <li key={f.key} className="px-5 py-4">
                <div className="flex items-baseline justify-between gap-4"><h3 className="text-[0.9375rem]">{f.label}</h3><span className="tabular text-sm font-semibold">{f.points} of {f.maxPoints}</span></div>
                <Meter value={f.points} max={f.maxPoints} label={f.label} tone={f.points / f.maxPoints >= 0.6 ? "bad" : f.points / f.maxPoints >= 0.25 ? "warn" : "good"} className="mt-2" />
                <p className="mt-2 text-sm">{f.evidence}</p><p className="mt-0.5 text-sm text-muted">Rule: {f.rule}</p>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card className="p-5">
          <h2 className="text-base">Start from strengths</h2>
          {result.strengths.length ? <ul className="mt-3 list-disc space-y-1.5 ps-5 text-sm">{result.strengths.map((s) => <li key={s}>{s}</li>)}</ul> : <p className="mt-3 text-sm text-muted">Records show no clear strength yet. Ask what is going well.</p>}
          {result.weakTopics.length > 0 && <><h3 className="mt-5 text-[0.9375rem]">Topics to work on</h3><ul className="mt-2 space-y-1 text-sm">{result.weakTopics.slice(0, 4).map((t) => <li key={t.subject + t.topic} className="flex justify-between gap-3"><span>{t.topic} <span className="text-muted">in {t.subject}</span></span><span className="tabular text-muted">{Math.round(t.percent)}%</span></li>)}</ul></>}
        </Card>
        <Notice title="What this cannot tell you"><ul className="mt-1 list-disc space-y-1 ps-4">{result.limitations.map((l) => <li key={l}>{l}</li>)}</ul></Notice>
      </div>
      <div className="mt-6"><ChartCard kind="line" title="Score over time" description="Lower is better. Lines show how the score moved, week by week." domain={[0, 100]} series={[{ key: "score", label: "Support score" }]} data={history} reference={{ value: 40, label: "Check in from" }} /></div>
      <div className="mt-6"><AiPanel action={supportIdeas} data={{ studentId: student.id }} title="Prepare the conversation" description="Drafts an opening and questions from the evidence above. The student's name is never sent to an AI provider." label="Draft talking points" /></div>
      <Card className="mt-6" id="support">
        <CardHeader title="Support" description="Record what you try, then see whether it helped." action={<FormDialog label="Add support" title={`Support for ${student.firstName}`} description="The current score is saved as the starting point." action={createIntervention} hidden={{ studentId: student.id, source: "EDUCATOR" }} fields={fields()} submitLabel="Start support" />} />
        {ideas.length > 0 && (
          <div className="mx-5 mt-4 rounded-control bg-sunken p-4">
            <h3 className="text-[0.9375rem]">Suggested for these signals</h3>
            <ul className="mt-2 divide-y divide-line">{ideas.map((s) => <li key={s.factor} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"><div className="min-w-0 flex-1 basis-72"><p className="font-semibold">{s.title}</p><p className="text-muted">{s.description}</p></div><FormDialog label="Use this" triggerVariant="secondary" triggerSize="sm" title={s.title} description="Change anything before you start." action={createIntervention} hidden={{ studentId: student.id, factor: s.factor, source: "ENGINE" }} fields={fields(s)} submitLabel="Start support" /></li>)}</ul>
          </div>
        )}
        {student.interventions.length === 0 ? <EmptyState icon={HeartHandshake} title="No support recorded yet">Start with one small step and a review date.</EmptyState> : (
          <ul className="mt-4 divide-y divide-line border-t border-line">
            {student.interventions.map((i) => {
              const active = i.status === "ACTIVE" || i.status === "PLANNED";
              const now = active ? result.score : i.outcomeScore;
              return (
                <li key={i.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 max-w-2xl flex-1 basis-72"><p className="flex flex-wrap items-center gap-2 font-semibold">{i.title}<StatusBadge status={i.status} label={active ? "In progress" : i.status === "COMPLETED" ? "Completed" : "Stopped"} /></p><p className="mt-1 text-sm">{i.description}</p>{i.outcomeNote && <p className="mt-1 text-sm"><span className="font-semibold">Outcome.</span> {i.outcomeNote}</p>}<p className="mt-1 text-sm text-muted">Started by {i.createdBy?.name ?? "a former colleague"} on {formatDate(i.createdAt)}. {active ? `Review on ${formatDate(i.reviewAt)}.` : `Closed ${i.closedAt ? formatDate(i.closedAt) : ""}.`}</p></div>
                    <div className="text-sm"><p className="tabular font-semibold">{i.baselineScore} to {now ?? "unknown"}</p><p className="text-muted">Score, start to {active ? "now" : "close"}</p></div>
                  </div>
                  {active && <div className="mt-3 flex flex-wrap gap-2"><FormDialog label="Close and record outcome" triggerVariant="secondary" triggerSize="sm" title="How did it go?" action={closeIntervention} hidden={{ id: i.id }} submitLabel="Close support" fields={[{ name: "status", label: "What happened?", type: "select", required: true, options: [{ value: "COMPLETED", label: "We completed it" }, { value: "DISMISSED", label: "We stopped it" }] }, { name: "outcomeNote", label: "What did you see?", type: "textarea", required: true, maxLength: 1000 }]} /><ActionButton action={extendIntervention} data={{ id: i.id }} variant="ghost" label="Review two weeks later" /></div>}
                </li>
              );
            })}
          </ul>
        )}
        {student.interventions.some((i) => i.outcomeScore !== null) && <p className="border-t border-line px-5 py-3 text-sm text-muted">A lower score after support is a good sign, not proof that the support caused it.</p>}
      </Card>
    </>
  );
}
