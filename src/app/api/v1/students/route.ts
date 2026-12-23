import { PAGE_SIZE, readList } from "@/lib/list";
import { db } from "@/server/db";
import { apiMember } from "@/server/http";
import { studentScope } from "@/server/scope";

/** GET /api/v1/students?q=&page= returns the students the signed-in educator can see. */
export async function GET(request: Request) {
  const { viewer, response } = await apiMember("students.view");
  if (response) return response;
  const state = readList("/api/v1/students", Object.fromEntries(new URL(request.url).searchParams), { sorts: ["lastName"] });
  const where = { AND: [studentScope(viewer), state.q ? { OR: [{ firstName: { contains: state.q, mode: "insensitive" as const } }, { lastName: { contains: state.q, mode: "insensitive" as const } }, { studentNo: { contains: state.q, mode: "insensitive" as const } }] } : {}] };
  const [data, total] = await Promise.all([db.student.findMany({ where, select: { id: true, studentNo: true, firstName: true, lastName: true, status: true, class: { select: { id: true, name: true } } }, orderBy: [{ lastName: "asc" }, { id: "asc" }], skip: (state.page - 1) * PAGE_SIZE, take: PAGE_SIZE }), db.student.count({ where })]);
  return Response.json({ data, page: state.page, pageSize: PAGE_SIZE, total }, { headers: { "Cache-Control": "no-store" } });
}
