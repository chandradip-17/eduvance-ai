import type { Permission } from "@/lib/permissions";
import { can } from "@/lib/permissions";
import { toCsv } from "@/lib/csv";
import { StudentStatus } from "@/generated/prisma/enums";
import { addDays, dayKey, todayUtc } from "@/lib/utils";
import { audit } from "@/server/audit";
import { db } from "@/server/db";
import { apiMember, missing } from "@/server/http";
import { classSubjectScope, studentScope } from "@/server/scope";
import type { Member } from "@/server/viewer";

type Export = { permission: Permission; load: (viewer: Member, query: URLSearchParams) => Promise<{ headers: string[]; rows: (string | number | null)[][] }> };
const inClass = (q: URLSearchParams) => (q.get("class") ? { classId: q.get("class") } : {});

const EXPORTS: Record<string, Export> = {
  students: {
    permission: "students.view",
    load: async (viewer, q) => {
      const status = Object.values(StudentStatus).find((s) => s === q.get("status"));
      const words = (q.get("q") ?? "").split(/\s+/).filter(Boolean).slice(0, 4);
      const rows = await db.student.findMany({ where: { AND: [studentScope(viewer), inClass(q), status ? { status } : {}, ...words.map((w) => ({ OR: [{ firstName: { contains: w, mode: "insensitive" as const } }, { lastName: { contains: w, mode: "insensitive" as const } }, { studentNo: { contains: w, mode: "insensitive" as const } }] }))] }, include: { class: true }, orderBy: { studentNo: "asc" } });
      const full = can(viewer.role, "students.manage");
      return { headers: ["studentNo", "firstName", "lastName", "class", "status", "admittedAt", ...(full ? ["dateOfBirth", "email", "phone"] : [])], rows: rows.map((s) => [s.studentNo, s.firstName, s.lastName, s.class?.name ?? "", s.status, dayKey(s.admittedAt), ...(full ? [dayKey(s.dateOfBirth), s.email, s.phone] : [])]) };
    },
  },
  attendance: {
    permission: "attendance.mark",
    load: async (viewer, q) => {
      const rows = await db.attendance.findMany({ where: { student: { AND: [studentScope(viewer), inClass(q)] }, date: { gte: addDays(todayUtc(), -84) } }, include: { student: true, class: true, classSubject: { include: { subject: true } } }, orderBy: [{ date: "desc" }, { student: { lastName: "asc" } }], take: 50_000 });
      return { headers: ["date", "session", "class", "studentNo", "student", "status", "minutesLate"], rows: rows.map((r) => [dayKey(r.date), r.classSubject?.subject.name ?? "Daily", r.class.name, r.student.studentNo, `${r.student.firstName} ${r.student.lastName}`, r.status, r.minutesLate]) };
    },
  },
  results: {
    permission: "exams.mark",
    load: async (viewer, q) => {
      const rows = await db.result.findMany({ where: { student: { AND: [studentScope(viewer), inClass(q)] }, paper: { classSubject: classSubjectScope(viewer), examination: { status: "PUBLISHED" } } }, include: { student: true, paper: { include: { examination: true, classSubject: { include: { subject: true, class: true } } } } }, orderBy: [{ paper: { examination: { startDate: "desc" } } }, { student: { lastName: "asc" } }], take: 50_000 });
      return { headers: ["exam", "class", "subject", "studentNo", "student", "marks", "maxMarks", "absent"], rows: rows.map((r) => [r.paper.examination.name, r.paper.classSubject.class.name, r.paper.classSubject.subject.name, r.student.studentNo, `${r.student.firstName} ${r.student.lastName}`, r.marks === null ? null : Number(r.marks), r.paper.maxMarks, r.absent ? "yes" : "no"]) };
    },
  },
  fees: {
    permission: "fees.manage",
    load: async (viewer) => {
      const rows = await db.fee.findMany({ where: { institutionId: viewer.institutionId }, include: { student: true, payments: true }, orderBy: { dueDate: "desc" } });
      return { headers: ["studentNo", "student", "fee", "dueDate", "amount", "discount", "paid", "status"], rows: rows.map((f) => [f.student.studentNo, `${f.student.firstName} ${f.student.lastName}`, f.title, dayKey(f.dueDate), Number(f.amount), Number(f.discount), f.payments.reduce((n, p) => n + Number(p.amount), 0), f.status]) };
    },
  },
};

export async function GET(request: Request, { params }: RouteContext<"/api/export/[type]">) {
  const { type } = await params;
  const job = Object.hasOwn(EXPORTS, type) ? EXPORTS[type] : undefined;
  if (!job) return missing();
  const { viewer, response } = await apiMember(job.permission, 20);
  if (response) return response;
  const { headers, rows } = await job.load(viewer, new URL(request.url).searchParams);
  await audit(viewer, "export.downloaded", type, undefined, { type, rows: rows.length });
  return new Response(toCsv(headers, rows), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${type}-${dayKey(todayUtc())}.csv"`, "Cache-Control": "private, no-store" } });
}
