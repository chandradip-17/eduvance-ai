import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { can, type Permission } from "@/lib/permissions";
import { auth } from "./auth";
import { db } from "./db";

/**
 * The signed-in person, read from the database on every request. A suspended account,
 * a suspended institution or a password change therefore takes effect immediately,
 * even though the session cookie itself is a JWT.
 */
export const getViewer = cache(async () => {
  const session = await auth();
  if (!session?.userId) return null;
  return loadViewer(session.userId, session.sessionVersion);
});

export async function loadViewer(userId: string, sessionVersion?: number) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      id: true, name: true, email: true, roleKey: true, status: true, locale: true, sessionVersion: true, institutionId: true,
      institution: { select: { id: true, name: true, code: true, status: true, currency: true, academicYear: true } },
      teacher: { select: { id: true } },
      student: { select: { id: true, classId: true } },
      guardian: { select: { id: true, students: { select: { studentId: true } } } },
    },
  });
  if (!user || user.status !== "ACTIVE") return null;
  if (sessionVersion !== undefined && sessionVersion !== user.sessionVersion) return null;
  if (user.roleKey !== "SUPER_ADMIN" && user.institution?.status !== "ACTIVE") return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.roleKey,
    locale: user.locale,
    institutionId: user.institutionId,
    institution: user.institution,
    teacherId: user.teacher?.id ?? null,
    studentId: user.student?.id ?? null,
    classId: user.student?.classId ?? null,
    guardianId: user.guardian?.id ?? null,
    childIds: user.guardian?.students.map((s) => s.studentId) ?? [],
  };
}

export type Viewer = NonNullable<Awaited<ReturnType<typeof loadViewer>>>;
/** A viewer who belongs to a school: everyone except the super administrator. */
export type Member = Viewer & { institutionId: string; institution: NonNullable<Viewer["institution"]> };

export async function requireViewer(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  return viewer;
}

/** For pages. A missing permission looks like a missing page, so routes do not leak what exists. */
export async function requirePermission(permission: Permission): Promise<Viewer> {
  const viewer = await requireViewer();
  if (!can(viewer.role, permission)) notFound();
  return viewer;
}

export function isMember(viewer: Viewer): viewer is Member {
  return viewer.institutionId !== null && viewer.institution !== null;
}

export async function requireMember(permission: Permission): Promise<Member> {
  const viewer = await requirePermission(permission);
  if (!isMember(viewer)) notFound();
  return viewer;
}
