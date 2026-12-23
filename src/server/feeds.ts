import type { Prisma } from "@/generated/prisma/client";
import { classScope } from "./scope";
import type { Member } from "./viewer";

/** Announcements a person may read: addressed to their role, and to one of their classes when class-specific. */
export function announcementScope(viewer: Member): Prisma.AnnouncementWhereInput {
  if (viewer.role === "INSTITUTION_ADMIN") return { institutionId: viewer.institutionId };
  return { institutionId: viewer.institutionId, OR: [{ authorId: viewer.id }, { audience: { has: viewer.role }, OR: [{ classId: null }, { class: classScope(viewer) }] }] };
}
