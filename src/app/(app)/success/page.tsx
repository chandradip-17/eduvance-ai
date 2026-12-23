import { HeartHandshake } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { DataTable, Pagination } from "@/components/data-table";
import { Filters } from "@/components/filters";
import { Avatar, Card, EmptyState, LevelBadge, Notice, PageHeader, Stat } from "@/components/ui/primitives";
import { PAGE_SIZE, readList } from "@/lib/list";
import { LEVELS, type SupportLevelKey } from "@/lib/support-engine";
import { addDays, dayKey, formatDate, todayUtc } from "@/lib/utils";
import { assessStudents } from "@/server/academics";
import { visibleClasses } from "@/server/analytics";
import { db } from "@/server/db";
import { studentScope } from "@/server/scope";
import { requireMember } from "@/server/viewer";

export const metadata: Metadata = { title: "Student success" };

export default async function SuccessPage({ searchParams }: PageProps<"/success">) {
  const viewer = await requireMember("success.view");
  const state = readList("/success", await searchParams, { sorts: ["score", "name", "change"], dir: "desc", filters: ["class", "level"] });
  const today = todayUtc();
  const [classes, students, open] = await Promise.all([
    visibleClasses(viewer),
    db.student.findMany({ where: { AND: [studentScope(viewer), { status: "ACTIVE" }] }, select: { id: true, firstName: true, lastName: true, classId: true, class: { select: { name: true } }, interventions: { where: { status: { in: ["PLANNED", "ACTIVE"] } }, select: { id: true } }, snapshots: { where: { date: { lte: addDays(today, -13) } }, orderBy: { date: "desc" }, take: 1, select: { score: true } } } }),
    db.interventionRecord.findMany({ where: { student: studentScope(viewer), status: { in: ["PLANNED", "ACTIVE"] } }, include: { student: { select: { firstName: true, lastName: true } } }, orderBy: { reviewAt: "asc" }, take: 6 }),
  ]);
  const results = await assessStudents(students.map((s) => s.id));
  const all = students.map((s) => {
    const r = results.get(s.id);
    const before = s.snapshots[0]?.score ?? null;
    return { id: s.id, name: `${s.firstName} ${s.lastName}`, className: s.class?.name ?? "No class", classId: s.classId, score: r?.score ?? 0, level: (r?.level ?? "ON_TRACK") as SupportLevelKey, reason: r?.factors.find((f) => f.points > 0)?.evidence ?? "Nothing stands out.", confidence: r?.confidence ?? 0, change: before === null || !r ? null : r.score - before, active: s.interventions.length };
  });
  const q = state.q.toLowerCase();
  const rows = all.filter((r) => (!q || r.name.toLowerCase().includes(q)) && (!state.filters.class || r.classId === state.filters.class) && (!state.filters.level || r.level === state.filters.level));
  const sign = state.dir === "asc" ? 1 : -1;
  rows.sort((a, b) => sign * (state.sort === "name" ? a.name.localeCompare(b.name) : state.sort === "change" ? (a.change ?? 0) - (b.change ?? 0) : a.score - b.score));
  const count = (level: SupportLevelKey) => all.filter((r) => r.level === level).length;
  return (
    <>
      <PageHeader title="Student success" description="Who could use a conversation this week, and the records that say so." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {(["PRIORITY", "SUPPORT", "WATCH", "ON_TRACK"] as const).map((l) => <Stat key={l} label={LEVELS[l].label} value={count(l)} detail={LEVELS[l].meaning} href={`/success?level=${l}`} />)}
      </div>
      <Notice className="mt-4" title="A reason to talk, never a verdict">The score adds up five signals from attendance, exams and coursework. It cannot see health, family or wellbeing, and nothing happens to a student because of it. An educator decides every step.</Notice>
      {open.length > 0 && (
        <Card className="mt-6 p-5">
          <h2 className="text-base">Support in progress</h2>
          <ul className="mt-3 grid gap-x-8 gap-y-3 md:grid-cols-2">
            {open.map((o) => <li key={o.id} className="flex justify-between gap-3 border-t border-line pt-3 text-sm"><Link href={`/success/${o.studentId}#support`} className="font-semibold text-link hover:underline">{o.student.firstName} {o.student.lastName}: {o.title}</Link><span className={dayKey(o.reviewAt) <= dayKey(today) ? "shrink-0 font-semibold text-warn-ink" : "shrink-0 text-muted"}>{dayKey(o.reviewAt) <= dayKey(today) ? "Review now" : `Review ${formatDate(o.reviewAt)}`}</span></li>)}
          </ul>
        </Card>
      )}
      <Card className="mt-6">
        <div className="border-b border-line p-4">
          <Filters q={state.q} searchLabel="Search students" keep={{ sort: state.sort, dir: state.dir }} filters={[
            { name: "class", label: "Class", value: state.filters.class, all: "All classes", options: classes.map((c) => ({ value: c.id, label: c.name })) },
            { name: "level", label: "Level", value: state.filters.level, all: "All levels", options: Object.entries(LEVELS).map(([value, l]) => ({ value, label: l.label })) },
          ]} />
        </div>
        <DataTable caption="Students and support indicators" state={state} rows={rows.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE)} empty={<EmptyState icon={HeartHandshake} title="No students match">Clear a filter to see more.</EmptyState>} columns={[
          { key: "name", header: "Student", sort: true, cell: (r) => <Link href={`/success/${r.id}`} className="flex items-center gap-3 font-semibold hover:underline"><Avatar name={r.name} /><span>{r.name}<span className="block font-normal text-muted">{r.className}</span></span></Link> },
          { key: "level", header: "Suggestion", cell: (r) => <LevelBadge level={r.level} /> },
          { key: "reason", header: "Main reason", cell: (r) => <span className="text-muted">{r.reason}</span> },
          { key: "score", header: "Score", sort: true, align: "end", cell: (r) => r.score },
          { key: "change", header: "Two weeks", sort: true, align: "end", cell: (r) => (r.change === null ? <span className="text-muted">New</span> : r.change === 0 ? "Same" : r.change > 0 ? `Up ${r.change}` : `Down ${-r.change}`) },
          { key: "active", header: "Support", cell: (r) => (r.active ? "In progress" : <span className="text-muted">None</span>) },
        ]} />
        <Pagination state={state} total={rows.length} />
      </Card>
    </>
  );
}
