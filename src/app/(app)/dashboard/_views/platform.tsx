import { Card, CardHeader, Notice, Stat, StatusBadge } from "@/components/ui/primitives";
import { auditLabel, formatDateTime } from "@/lib/utils";
import { aiConfigured } from "@/server/ai/provider";
import { db } from "@/server/db";
import { More, Row, Rows } from "./shared";

export async function PlatformView() {
  const [institutions, users, students, ai, activity] = await Promise.all([
    db.institution.findMany({ orderBy: { createdAt: "desc" }, take: 6, include: { _count: { select: { users: true, students: true } } } }),
    db.user.count({ where: { status: "ACTIVE" } }), db.student.count({ where: { status: "ACTIVE" } }),
    db.aIInteraction.count(),
    db.auditLog.findMany({ where: { OR: [{ institutionId: null }, { action: { startsWith: "institution." } }] }, orderBy: { createdAt: "desc" }, take: 6 }),
  ]);
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Institutions" value={await db.institution.count()} href="/institutions" /><Stat label="Active accounts" value={users} /><Stat label="Active students" value={students} /><Stat label="AI requests" value={ai} detail={aiConfigured() ? "Claude is connected" : "Rules engine only, no API key"} />
      </div>
      <Notice>You can manage institutions, but you cannot open student records, marks, messages or fees. Those stay inside each school.</Notice>
      <div className="grid gap-6 xl:grid-cols-2">
        <Card><CardHeader title="Institutions" action={<More href="/institutions">Manage</More>} /><Rows>{institutions.map((i) => <Row key={i.id}><span><span className="block font-semibold">{i.name}</span><span className="text-muted">{i.city}, {i.country}</span></span><span className="flex items-center gap-3 text-muted">{i._count.students} students<StatusBadge status={i.status} /></span></Row>)}</Rows></Card>
        <Card><CardHeader title="Platform activity" action={<More href="/audit">Audit log</More>} />{activity.length === 0 ? <p className="p-5 text-sm text-muted">Nothing recorded yet.</p> : <Rows>{activity.map((a) => <Row key={a.id}><span className="font-semibold">{auditLabel(a.action)}</span><span className="text-muted">{formatDateTime(a.createdAt)}</span></Row>)}</Rows>}</Card>
      </div>
    </div>
  );
}
