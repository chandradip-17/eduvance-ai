import "server-only";
import { UserError } from "./action";
import { db } from "./db";
import { classScope, classSubjectScope, studentScope } from "./scope";
import type { Member } from "./viewer";

/** Loads a record only if the viewer's scope includes it. Ids from forms go through here before any write. */
export async function ownStudent(viewer: Member, id: string) {
  const student = await db.student.findFirst({ where: { AND: [{ id }, studentScope(viewer)] }, include: { class: true } });
  if (!student) throw new UserError("That student is not in your school or classes.");
  return student;
}
export async function ownClass(viewer: Member, id: string) {
  const found = await db.class.findFirst({ where: { AND: [{ id }, classScope(viewer)] } });
  if (!found) throw new UserError("That class is not available to you.", "classId");
  return found;
}
export async function ownClassSubject(viewer: Member, id: string) {
  const found = await db.classSubject.findFirst({ where: { AND: [{ id }, classSubjectScope(viewer)] }, include: { class: true, subject: true, teacher: { include: { user: { select: { name: true } } } } } });
  if (!found) throw new UserError("You do not teach that subject to that class.", "classSubjectId");
  return found;
}
/** Serializes number allocation (student numbers, receipts) within one institution. */
export async function lockInstitution(tx: { $executeRaw: typeof db.$executeRaw }, institutionId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${institutionId}))`;
}
