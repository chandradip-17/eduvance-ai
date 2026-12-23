import type { RoleKey } from "@/generated/prisma/enums";

/** Synthetic accounts created by prisma/seed.ts. The .example domain cannot receive mail. */
export const DEMO_ACCOUNTS: { key: string; role: RoleKey; email: string; name: string; hint: string }[] = [
  { key: "admin", role: "INSTITUTION_ADMIN", email: "admin@northfield.example", name: "Amara Osei", hint: "Runs the whole school" },
  { key: "teacher", role: "TEACHER", email: "teacher@northfield.example", name: "Daniel Whitmore", hint: "Mathematics, leads Grade 10-A" },
  { key: "student", role: "STUDENT", email: "student@northfield.example", name: "Maya Fernandes", hint: "Grade 10-A, results slipping" },
  { key: "parent", role: "GUARDIAN", email: "parent@northfield.example", name: "Lucia Fernandes", hint: "Two children enrolled" },
  { key: "super", role: "SUPER_ADMIN", email: "super@eduvance.example", name: "Noor Rahman", hint: "Operates the platform" },
];

export function demoMode(): boolean {
  return process.env.DEMO_MODE === "true";
}
