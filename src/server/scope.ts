import type { Prisma } from "@/generated/prisma/client";
import type { Viewer } from "./viewer";

/**
 * Row-level access. Every query for school data starts from one of these filters, so a
 * role can only reach the rows it is meant to see, whatever id arrives in a URL or form.
 */
const NOTHING = { id: "" };

export function studentScope(v: Viewer): Prisma.StudentWhereInput {
  if (!v.institutionId) return NOTHING; // Platform operators cannot open student records.
  switch (v.role) {
    case "INSTITUTION_ADMIN":
      return { institutionId: v.institutionId };
    case "TEACHER":
      return { institutionId: v.institutionId, class: classScope(v) };
    case "STUDENT":
      return { institutionId: v.institutionId, id: v.studentId ?? "" };
    case "GUARDIAN":
      return { institutionId: v.institutionId, id: { in: v.childIds } };
    default:
      return NOTHING;
  }
}

export function classScope(v: Viewer): Prisma.ClassWhereInput {
  if (!v.institutionId) return NOTHING;
  switch (v.role) {
    case "INSTITUTION_ADMIN":
      return { institutionId: v.institutionId };
    case "TEACHER":
      return {
        institutionId: v.institutionId,
        OR: [{ classTeacherId: v.teacherId ?? "" }, { subjects: { some: { teacherId: v.teacherId ?? "" } } }],
      };
    case "STUDENT":
      return { institutionId: v.institutionId, students: { some: { id: v.studentId ?? "" } } };
    case "GUARDIAN":
      return { institutionId: v.institutionId, students: { some: { id: { in: v.childIds } } } };
    default:
      return NOTHING;
  }
}

/** Subjects a teacher teaches, or those of a learner's own class. */
export function classSubjectScope(v: Viewer): Prisma.ClassSubjectWhereInput {
  if (!v.institutionId) return NOTHING;
  switch (v.role) {
    case "INSTITUTION_ADMIN":
      return { institutionId: v.institutionId };
    case "TEACHER":
      return { institutionId: v.institutionId, teacherId: v.teacherId ?? "" };
    default:
      return { institutionId: v.institutionId, class: classScope(v) };
  }
}

/** Who a viewer may start a conversation with. */
export function contactScope(v: Viewer): Prisma.UserWhereInput {
  if (!v.institutionId) return NOTHING;
  const base = { institutionId: v.institutionId, status: "ACTIVE" as const, id: { not: v.id } };
  const admins = { roleKey: "INSTITUTION_ADMIN" as const };
  const teachersOf = (students: Prisma.StudentWhereInput): Prisma.UserWhereInput => ({
    teacher: { OR: [{ classesLed: { some: { students: { some: students } } } }, { classSubjects: { some: { class: { students: { some: students } } } } }] },
  });
  switch (v.role) {
    case "INSTITUTION_ADMIN":
      return base;
    case "TEACHER":
      return {
        ...base,
        OR: [admins, { roleKey: "TEACHER" }, { student: studentScope(v) }, { guardian: { students: { some: { student: studentScope(v) } } } }],
      };
    case "STUDENT":
      return { ...base, OR: [admins, teachersOf({ id: v.studentId ?? "" })] };
    case "GUARDIAN":
      return { ...base, OR: [admins, teachersOf({ id: { in: v.childIds } })] };
    default:
      return NOTHING;
  }
}
