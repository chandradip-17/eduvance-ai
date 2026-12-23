import type { RoleKey } from "@/generated/prisma/enums";

/** The single source of truth for what each role may do. Row-level scope lives in src/server/scope.ts. */
export const PERMISSIONS = {
  "platform.manage": ["SUPER_ADMIN"],
  "users.manage": ["INSTITUTION_ADMIN"],
  "students.view": ["INSTITUTION_ADMIN", "TEACHER"],
  "students.manage": ["INSTITUTION_ADMIN"],
  "academics.view": ["INSTITUTION_ADMIN", "TEACHER"],
  "academics.manage": ["INSTITUTION_ADMIN"],
  "attendance.mark": ["INSTITUTION_ADMIN", "TEACHER"],
  "attendance.view": ["INSTITUTION_ADMIN", "TEACHER", "STUDENT", "GUARDIAN"],
  "success.view": ["INSTITUTION_ADMIN", "TEACHER"],
  "success.act": ["INSTITUTION_ADMIN", "TEACHER"],
  "exams.view": ["INSTITUTION_ADMIN", "TEACHER", "STUDENT", "GUARDIAN"],
  "exams.manage": ["INSTITUTION_ADMIN"],
  "exams.mark": ["INSTITUTION_ADMIN", "TEACHER"],
  "assignments.view": ["INSTITUTION_ADMIN", "TEACHER", "STUDENT", "GUARDIAN"],
  "assignments.manage": ["TEACHER"],
  "assignments.submit": ["STUDENT"],
  "fees.view": ["INSTITUTION_ADMIN", "STUDENT", "GUARDIAN"],
  "fees.manage": ["INSTITUTION_ADMIN"],
  "fees.pay": ["GUARDIAN"],
  "scholarships.view": ["INSTITUTION_ADMIN", "STUDENT", "GUARDIAN"],
  "scholarships.manage": ["INSTITUTION_ADMIN"],
  "scholarships.apply": ["STUDENT"],
  "timetable.view": ["INSTITUTION_ADMIN", "TEACHER", "STUDENT", "GUARDIAN"],
  "timetable.manage": ["INSTITUTION_ADMIN"],
  "announcements.view": ["INSTITUTION_ADMIN", "TEACHER", "STUDENT", "GUARDIAN"],
  "announcements.create": ["INSTITUTION_ADMIN", "TEACHER"],
  "messages.use": ["INSTITUTION_ADMIN", "TEACHER", "STUDENT", "GUARDIAN"],
  "analytics.view": ["INSTITUTION_ADMIN", "TEACHER"],
  "insights.view": ["INSTITUTION_ADMIN"],
  "assistant.use": ["INSTITUTION_ADMIN", "TEACHER", "STUDENT"],
  "roadmap.use": ["STUDENT"],
  "roadmap.view": ["INSTITUTION_ADMIN", "TEACHER", "STUDENT", "GUARDIAN"],
  "portfolio.edit": ["STUDENT"],
  "portfolio.verify": ["INSTITUTION_ADMIN", "TEACHER"],
  "audit.view": ["SUPER_ADMIN", "INSTITUTION_ADMIN"],
  "account.self": ["SUPER_ADMIN", "INSTITUTION_ADMIN", "TEACHER", "STUDENT", "GUARDIAN"],
} as const satisfies Record<string, readonly RoleKey[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: RoleKey, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly RoleKey[]).includes(role);
}

export const ROLE_LABELS: Record<RoleKey, string> = {
  SUPER_ADMIN: "Super administrator",
  INSTITUTION_ADMIN: "Institution administrator",
  TEACHER: "Teacher",
  STUDENT: "Student",
  GUARDIAN: "Parent or guardian",
};
