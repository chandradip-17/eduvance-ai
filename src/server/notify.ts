import type { NotificationType } from "@/generated/prisma/enums";
import { db } from "./db";

/** Sends an in-app notification to each user who has not switched that type off. */
export async function notify(
  userIds: (string | null | undefined)[],
  notification: { type: NotificationType; title: string; body: string; href?: string },
) {
  const ids = [...new Set(userIds.filter((id): id is string => Boolean(id)))];
  if (ids.length === 0) return;
  const muted = await db.notificationPreference.findMany({
    where: { userId: { in: ids }, type: notification.type, enabled: false },
    select: { userId: true },
  });
  const skip = new Set(muted.map((m) => m.userId));
  await db.notification.createMany({
    data: ids.filter((id) => !skip.has(id)).map((userId) => ({ userId, ...notification })),
  });
}

/** User ids for a set of students and, unless told otherwise, their guardians. */
export async function familyUserIds(studentIds: string[], include: { students?: boolean; guardians?: boolean } = {}) {
  const students = await db.student.findMany({
    where: { id: { in: studentIds } },
    select: { userId: true, guardians: { select: { guardian: { select: { userId: true } } } } },
  });
  return students.flatMap((s) => [
    ...(include.students === false ? [] : [s.userId]),
    ...(include.guardians === false ? [] : s.guardians.map((g) => g.guardian.userId)),
  ]);
}
