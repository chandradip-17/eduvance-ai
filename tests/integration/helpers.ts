import type { FormAction } from "@/lib/action-state";
import { db } from "@/server/db";
import { loadViewer, type Member } from "@/server/viewer";
import { session } from "./session";

export async function as(email: string | null) {
  session.userId = email ? (await db.user.findUniqueOrThrow({ where: { email } })).id : null;
}
export async function viewerOf(email: string): Promise<Member> {
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  return (await loadViewer(user.id)) as Member;
}
export async function run(action: FormAction, data: Record<string, string | string[] | File>) {
  const form = new FormData();
  for (const [k, v] of Object.entries(data)) for (const item of Array.isArray(v) ? v : [v]) form.append(k, item);
  const result = await action(null as never, form);
  if (!result) throw new Error("The action returned nothing");
  return result;
}
export const ADMIN = "admin@northfield.example", TEACHER = "teacher@northfield.example", STUDENT = "student@northfield.example", PARENT = "parent@northfield.example", SUPER = "super@eduvance.example", RIVAL = "admin@rival.example";

/** A second school, so every isolation test has someone else's data to reach for. */
export async function rivalSchool() {
  await db.institution.deleteMany({ where: { code: "RIVAL" } });
  const school = await db.institution.create({ data: { name: "Rival School", code: "RIVAL", type: "Secondary school", city: "Oslo", country: "Norway", currency: "EUR", academicYear: "2026-27" } });
  await db.user.create({ data: { institutionId: school.id, email: RIVAL, name: "Rival Admin", roleKey: "INSTITUTION_ADMIN", passwordHash: "x" } });
  const cls = await db.class.create({ data: { institutionId: school.id, name: "Rival 10", grade: 10, section: "A", room: "1", capacity: 5 } });
  const student = await db.student.create({ data: { institutionId: school.id, classId: cls.id, studentNo: "RIV-1", firstName: "Zoltan", lastName: "Rivalson", dateOfBirth: new Date("2010-01-01"), admittedAt: new Date("2025-01-01") } });
  return { school, cls, student };
}
