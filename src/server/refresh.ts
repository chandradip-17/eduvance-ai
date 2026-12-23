import "server-only";
import { after } from "next/server";
import { assessStudents, saveSnapshots } from "./academics";
import { db } from "./db";

/** Recomputes today's support snapshots after the response is sent. A failure here never affects the save. */
export function refreshSupport(where: { classId?: string; studentIds?: string[]; institutionId: string }) {
  after(async () => {
    try {
      const students = await db.student.findMany({
        where: { institutionId: where.institutionId, status: "ACTIVE", ...(where.classId ? { classId: where.classId } : {}), ...(where.studentIds ? { id: { in: where.studentIds } } : {}) },
        select: { id: true },
      });
      if (students.length > 0) await saveSnapshots(await assessStudents(students.map((s) => s.id)));
    } catch (error) {
      console.error("Support refresh failed", error);
    }
  });
}
