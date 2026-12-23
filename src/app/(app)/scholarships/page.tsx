import { Award, Check, CircleHelp, Plus, X } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { applyScholarship, createScholarship, decideApplication } from "@/actions/finance";
import { FormDialog } from "@/components/form";
import { Badge, Card, EmptyState, Notice, PageHeader, StatusBadge, TabLinks } from "@/components/ui/primitives";
import { can } from "@/lib/permissions";
import { checkRules } from "@/lib/scholarships";
import { addDays, dayKey, daysBetween, formatDate, formatMoney, todayUtc } from "@/lib/utils";
import { db } from "@/server/db";
import { learnerFacts } from "@/server/learners";
import { studentScope } from "@/server/scope";
import { requireMember } from "@/server/viewer";

export const metadata: Metadata = { title: "Scholarships" };

export default async function ScholarshipsPage({ searchParams }: PageProps<"/scholarships">) {
  const viewer = await requireMember("scholarships.view");
  const query = await searchParams;
  const manage = can(viewer.role, "scholarships.manage");
  const currency = viewer.institution.currency;
  const today = todayUtc();
  const [scholarships, students] = await Promise.all([
    db.scholarship.findMany({ where: { institutionId: viewer.institutionId }, orderBy: { deadline: "asc" }, include: { applications: { where: manage ? {} : { student: studentScope(viewer) }, include: { student: { include: { class: true } } }, orderBy: { createdAt: "desc" } } } }),
    db.student.findMany({ where: { AND: [studentScope(viewer), { status: "ACTIVE" }] }, select: { id: true, firstName: true, lastName: true }, orderBy: { firstName: "asc" } }),
  ]);
  const view = manage && query.view === "applications" ? "applications" : "list";
  const facts = await learnerFacts(students.map((s) => s.id));
  const student = manage ? undefined : (students.find((s) => s.id === query.student) ?? students[0]);
  const rank = { match: 0, unknown: 1, no: 2 };
  const cards = scholarships.map((s) => ({ s, open: s.deadline >= today, result: student ? checkRules(s, facts.get(student.id) ?? { average: null, attendance: null, incomeBand: null, grade: null }) : null, matches: manage ? students.filter((x) => { const f = facts.get(x.id); return f && checkRules(s, f).outcome === "match"; }).length : 0 }))
    .sort((a, b) => Number(b.open) - Number(a.open) || (a.result && b.result ? rank[a.result.outcome] - rank[b.result.outcome] : 0));
  const applications = scholarships.flatMap((s) => s.applications.map((a) => ({ ...a, scholarship: s }))).sort((a, b) => Number(a.status !== "SUBMITTED") - Number(b.status !== "SUBMITTED") || b.createdAt.getTime() - a.createdAt.getTime());
  return (
    <>
      <PageHeader title="Scholarships" description={manage ? "Publish awards with clear rules, then review who applied." : "Every rule is checked against your record in the open."}>
        {manage && <FormDialog label="Add scholarship" icon={<Plus aria-hidden />} title="Add a scholarship" description="Add only awards you can confirm with the provider." action={createScholarship} submitLabel="Publish" fields={[
          { name: "name", label: "Name", required: true, maxLength: 100 }, { name: "provider", label: "Funded by", required: true, maxLength: 100 }, { name: "description", label: "Description", type: "textarea", required: true, maxLength: 600 }, { name: "amount", label: `Amount in ${currency}`, type: "number", required: true, half: true, min: 1, step: 0.01 }, { name: "deadline", label: "Deadline", type: "date", required: true, half: true, defaultValue: dayKey(addDays(today, 45)) },
          { name: "minAverage", label: "Lowest exam average, %", type: "number", half: true, min: 0, max: 100 }, { name: "minAttendance", label: "Lowest attendance, %", type: "number", half: true, min: 0, max: 100 }, { name: "maxIncomeBand", label: "Highest income band", type: "number", half: true, min: 1, max: 5 }, { name: "grades[]", label: "Grades", type: "checkboxes", options: [6, 7, 8, 9, 10, 11, 12].map((g) => ({ value: String(g), label: String(g) })), help: "Leave empty for every grade." },
        ]} />}
      </PageHeader>
      {manage && <TabLinks label="Scholarship views" current={view} tabs={[{ key: "list", label: "Scholarships", href: "/scholarships" }, { key: "applications", label: `Applications (${applications.filter((a) => a.status === "SUBMITTED").length} waiting)`, href: "/scholarships?view=applications" }]} />}
      {!manage && students.length > 1 && student && <TabLinks label="Children" current={student.id} tabs={students.map((s) => ({ key: s.id, label: s.firstName, href: `/scholarships?student=${s.id}` }))} />}
      {view === "applications" ? (
        <Card>{applications.length === 0 ? <EmptyState icon={Award} title="No applications yet" /> : <ul className="divide-y divide-line">{applications.map((a) => {
          const f = facts.get(a.studentId); const check = f && checkRules(a.scholarship, f);
          return <li key={a.id} className="px-5 py-4 text-sm"><div className="flex flex-wrap items-start justify-between gap-3"><div><Link href={`/students/${a.studentId}`} className="text-[0.9375rem] font-semibold hover:underline">{a.student.firstName} {a.student.lastName}</Link><p className="text-muted">{a.student.class?.name}. {a.scholarship.name}, {formatMoney(Number(a.scholarship.amount), currency)}.</p></div><span className="flex items-center gap-2"><StatusBadge status={a.status} label={a.status === "SUBMITTED" ? "Waiting" : undefined} />{a.status === "SUBMITTED" && <FormDialog label="Decide" triggerSize="sm" title={`Decision for ${a.student.firstName}`} description="The family is notified right away." action={decideApplication} hidden={{ id: a.id }} submitLabel="Save decision" fields={[{ name: "decision", label: "Decision", type: "select", required: true, options: [{ value: "AWARDED", label: "Award" }, { value: "DECLINED", label: "Decline" }] }, { name: "credit", label: "If awarded, credit the amount to open fees", type: "checkbox" }]} />}</span></div><p className="mt-2 max-w-3xl whitespace-pre-wrap">{a.statement}</p>{check && <p className="mt-2 text-muted">Rules met today: {check.checks.filter((c) => c.met).length} of {check.checks.length}</p>}</li>;
        })}</ul>}</Card>
      ) : (
        <>
          <Notice className="mb-6">{scholarships.some((s) => s.isDemo) ? "Awards marked as demo are fictional. " : ""}A match means the rules on file are met. It is not an offer, and the school makes every decision.</Notice>
          {cards.length === 0 ? <Card><EmptyState icon={Award} title="No scholarships published">{manage ? "Add one with its rules and deadline." : "Check again later in the term."}</EmptyState></Card> : (
            <ul className="grid items-stretch gap-6 lg:grid-cols-2">{cards.map(({ s, open, result, matches }) => {
              const mine = s.applications.find((a) => a.studentId === student?.id);
              return (
                <li key={s.id}><Card className="flex h-full flex-col p-5">
                  <div className="flex items-start justify-between gap-3"><div><h2 className="text-lg">{s.name}</h2><p className="text-sm text-muted">{s.provider}</p></div><p className="tabular font-display text-lg font-semibold">{formatMoney(Number(s.amount), currency)}</p></div>
                  <p className="mt-3 text-sm">{s.description}</p>
                  <div className="mt-3 flex flex-wrap gap-2">{s.isDemo && <Badge>Demo, fictional</Badge>}{!open ? <Badge>Closed {formatDate(s.deadline)}</Badge> : <Badge tone={daysBetween(today, s.deadline) <= 14 ? "warn" : "info"}>Closes {formatDate(s.deadline)}</Badge>}{result && <Badge tone={result.outcome === "match" ? "good" : result.outcome === "unknown" ? "warn" : "neutral"}>{result.outcome === "match" ? "Meets every rule" : result.outcome === "unknown" ? "One detail is missing" : "Not a match right now"}</Badge>}</div>
                  <ul className="mt-4 flex-1 space-y-2 border-t border-line pt-4 text-sm">
                    {(result?.checks ?? checkRules(s, { average: null, attendance: null, incomeBand: null, grade: null }).checks).map((c) => <li key={c.rule} className="flex items-start gap-2">{result ? c.met === null ? <CircleHelp className="mt-0.5 size-4 shrink-0 text-warn-ink" aria-label="Unknown" /> : c.met ? <Check className="mt-0.5 size-4 shrink-0 text-good-ink" aria-label="Met" /> : <X className="mt-0.5 size-4 shrink-0 text-bad-ink" aria-label="Not met" /> : <Check className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />}<span>{c.rule}{result && <span className="block text-muted">Record: {c.record}</span>}</span></li>)}
                    {!s.minAverage && !s.minAttendance && !s.maxIncomeBand && s.grades.length === 0 && <li className="text-muted">Open to every student.</li>}
                  </ul>
                  <div className="mt-4 text-sm">{manage ? <p className="text-muted">{matches} students meet every rule. {s.applications.length} applied.</p> : mine ? <StatusBadge status={mine.status} label={{ SUBMITTED: "Application sent", AWARDED: "Awarded", DECLINED: "Not selected" }[mine.status]} /> : open && result?.outcome !== "no" && can(viewer.role, "scholarships.apply") ? <FormDialog label="Apply" title={`Apply for ${s.name}`} action={applyScholarship} hidden={{ scholarshipId: s.id }} submitLabel="Send application" fields={[{ name: "statement", label: "Why would this help you?", type: "textarea", required: true, rows: 6, minLength: 40, maxLength: 2000, help: "Two or three honest sentences are enough." }]} /> : viewer.role === "GUARDIAN" && open && result?.outcome !== "no" ? <p className="text-muted">{student?.firstName} can apply from their own account.</p> : null}</div>
                </Card></li>
              );
            })}</ul>
          )}
        </>
      )}
    </>
  );
}
