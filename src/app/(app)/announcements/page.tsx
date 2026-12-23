import { Megaphone, Plus } from "lucide-react";
import type { Metadata } from "next";
import { createAnnouncement, deleteAnnouncement } from "@/actions/community";
import { ActionButton, FormDialog } from "@/components/form";
import { Pagination } from "@/components/data-table";
import { Filters } from "@/components/filters";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { PAGE_SIZE, readList } from "@/lib/list";
import { can, ROLE_LABELS } from "@/lib/permissions";
import { formatDateTime } from "@/lib/utils";
import { visibleClasses } from "@/server/analytics";
import { db } from "@/server/db";
import { announcementScope } from "@/server/feeds";
import { requireMember } from "@/server/viewer";

export const metadata: Metadata = { title: "Announcements" };

export default async function AnnouncementsPage({ searchParams }: PageProps<"/announcements">) {
  const viewer = await requireMember("announcements.view");
  const state = readList("/announcements", await searchParams, { sorts: ["createdAt"], dir: "desc" });
  const write = can(viewer.role, "announcements.create");
  const teacher = viewer.role === "TEACHER";
  const where = { AND: [announcementScope(viewer), state.q ? { OR: [{ title: { contains: state.q, mode: "insensitive" as const } }, { body: { contains: state.q, mode: "insensitive" as const } }] } : {}] };
  const [items, total, classes] = await Promise.all([db.announcement.findMany({ where, include: { author: { select: { name: true } }, class: { select: { name: true } } }, orderBy: { createdAt: "desc" }, skip: (state.page - 1) * PAGE_SIZE, take: PAGE_SIZE }), db.announcement.count({ where }), write ? visibleClasses(viewer) : []]);
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Announcements" description="News for the people it concerns.">{write && <FormDialog label="New announcement" icon={<Plus aria-hidden />} title="New announcement" action={createAnnouncement} submitLabel="Publish" fields={[
        { name: "title", label: "Title", required: true, maxLength: 120 }, { name: "body", label: "Message", type: "textarea", required: true, rows: 6, maxLength: 4000 }, { name: "audience[]", label: "Who should see it?", type: "checkboxes", defaultValue: "STUDENT,GUARDIAN", options: [{ value: "STUDENT", label: "Students" }, { value: "GUARDIAN", label: "Guardians" }, { value: "TEACHER", label: "Teachers" }] },
        { name: "classId", label: "Class", type: "select", required: teacher, placeholder: teacher ? undefined : "Whole school", options: classes.map((c) => ({ value: c.id, label: c.name })) }, { name: "important", label: "Mark as important", type: "checkbox" },
      ]} />}</PageHeader>
      <Card><div className="border-b border-line p-4"><Filters q={state.q} searchLabel="Search announcements" /></div>
        {items.length === 0 ? <EmptyState icon={Megaphone} title="No announcements">{state.q ? "Try another word." : "News appears here when it is published."}</EmptyState> : <ul className="divide-y divide-line">{items.map((a) => <li key={a.id} className="px-5 py-5"><div className="flex items-start justify-between gap-3"><h2 className="flex flex-wrap items-center gap-2 text-lg">{a.title}{a.important && <Badge tone="warn">Important</Badge>}</h2>{write && (viewer.role === "INSTITUTION_ADMIN" || a.authorId === viewer.id) && <ActionButton action={deleteAnnouncement} data={{ id: a.id }} label="Delete" variant="ghost" danger confirm={{ title: "Delete this announcement?", description: "It disappears for everyone. Notifications already sent stay.", label: "Delete" }} />}</div><p className="mt-2 text-[0.9375rem] whitespace-pre-wrap">{a.body}</p><p className="mt-3 text-sm text-muted">{a.author?.name ?? "School office"}, {formatDateTime(a.createdAt)}. For {a.class?.name ?? "the whole school"}{write ? `: ${a.audience.map((r) => ROLE_LABELS[r].toLowerCase()).join(", ")}` : ""}.</p></li>)}</ul>}
        <Pagination state={state} total={total} /></Card>
    </div>
  );
}
