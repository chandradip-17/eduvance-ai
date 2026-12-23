import { ROLE_LABELS } from "../src/lib/permissions";
import type { db as Db } from "../src/server/db";

const DESCRIPTIONS: Record<keyof typeof ROLE_LABELS, string> = {
  SUPER_ADMIN: "Creates and suspends institutions. Cannot open student records.",
  INSTITUTION_ADMIN: "Manages people, classes, finance and reporting for one institution.",
  TEACHER: "Works with the classes and subjects assigned to them.",
  STUDENT: "Sees their own records and learning tools.",
  GUARDIAN: "Sees the records of the children linked to them.",
};

/** Every account points at one of these rows, so they must exist before the first user does. */
export async function saveRoles(db: typeof Db) {
  for (const key of Object.keys(DESCRIPTIONS) as (keyof typeof DESCRIPTIONS)[]) {
    const data = { name: ROLE_LABELS[key], description: DESCRIPTIONS[key] };
    await db.role.upsert({ where: { key }, update: data, create: { key, ...data } });
  }
}
