import { ScrollText } from "lucide-react";
import type { Metadata } from "next";
import { DataTable, Pagination } from "@/components/data-table";
import { Filters } from "@/components/filters";
import { Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import type { Prisma } from "@/generated/prisma/client";
import { PAGE_SIZE, readList } from "@/lib/list";
import { auditLabel, formatDateTime, titleCase } from "@/lib/utils";
import { db } from "@/server/db";
import { requirePermission } from "@/server/viewer";

export const metadata: Metadata = { title: "Audit log" };

export default async function AuditPage({ searchParams }: PageProps<"/audit">) {
  const viewer = await requirePermission("audit.view");
  const state = readList("/audit", await searchParams, { sorts: ["createdAt"], dir: "desc", filters: ["area"] });
  // Platform operators see platform events only, never what happens inside a school.
  const scope: Prisma.AuditLogWhereInput = viewer.institutionId ? { institutionId: viewer.institutionId } : { OR: [{ institutionId: null }, { action: { startsWith: "institution." } }] };
  const where: Prisma.AuditLogWhereInput = { AND: [scope, state.filters.area ? { action: { startsWith: `${state.filters.area}.` } } : {}, state.q ? { OR: [{ action: { contains: state.q, mode: "insensitive" } }, { actor: { name: { contains: state.q, mode: "insensitive" } } }] } : {}] };
  const [rows, total, actions] = await Promise.all([db.auditLog.findMany({ where, include: { actor: { select: { name: true } } }, orderBy: { createdAt: state.dir }, skip: (state.page - 1) * PAGE_SIZE, take: PAGE_SIZE }), db.auditLog.count({ where }), db.auditLog.findMany({ where: scope, distinct: ["action"], select: { action: true } })]);
  const areas = [...new Set(actions.map((a) => a.action.split(".")[0]))].sort();
  const details = (m: unknown) => (m && typeof m === "object" ? Object.entries(m).filter(([, v]) => v !== null && v !== "").map(([k, v]) => `${titleCase(k.replace(/([A-Z])/g, " $1"))}: ${String(v)}`).join(", ") : "");
  return (
    <>
      <PageHeader title="Audit log" description="Who changed what, and when. Entries cannot be edited here." />
      <Card><div className="border-b border-line p-4"><Filters q={state.q} searchLabel="Person or action" keep={{ dir: state.dir }} filters={[{ name: "area", label: "Area", value: state.filters.area, all: "All areas", options: areas.map((a) => ({ value: a, label: titleCase(a) })) }]} /></div>
        <DataTable caption="Audit log" state={state} rows={rows} empty={<EmptyState icon={ScrollText} title="No entries match" />} columns={[{ key: "createdAt", header: "When", sort: true, cell: (r) => formatDateTime(r.createdAt) }, { key: "w", header: "Who", cell: (r) => <span className="font-semibold">{r.actor?.name ?? "System"}</span> }, { key: "a", header: "Action", cell: (r) => auditLabel(r.action) }, { key: "d", header: "Details", cell: (r) => <span className="break-words text-muted">{details(r.metadata) || "None"}</span> }]} />
        <Pagination state={state} total={total} /></Card>
    </>
  );
}
