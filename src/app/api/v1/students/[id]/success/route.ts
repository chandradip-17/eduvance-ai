import { assessStudents } from "@/server/academics";
import { db } from "@/server/db";
import { apiMember, missing } from "@/server/http";
import { studentScope } from "@/server/scope";

/** GET /api/v1/students/{id}/success returns the explainable support indicator with its evidence and limits. */
export async function GET(_request: Request, { params }: RouteContext<"/api/v1/students/[id]/success">) {
  const { viewer, response } = await apiMember("success.view");
  if (response) return response;
  const student = await db.student.findFirst({ where: { AND: [{ id: (await params).id }, studentScope(viewer)] }, select: { id: true } });
  const result = student && (await assessStudents([student.id])).get(student.id);
  if (!result) return missing();
  return Response.json({ studentId: student.id, purpose: "A prompt for a supportive conversation. Not a grade, a prediction or a basis for automatic action.", ...result }, { headers: { "Cache-Control": "no-store" } });
}
