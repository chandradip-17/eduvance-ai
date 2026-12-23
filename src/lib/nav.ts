import type { RoleKey } from "@/generated/prisma/enums";
import type { Messages } from "./i18n/messages";
import { can, type Permission } from "./permissions";

export type NavKey = keyof Messages["nav"];
type Item = { key: NavKey; href: string; permission: Permission; roles?: RoleKey[] };
type Group = { key: keyof Messages["nav_groups"]; items: Item[] };

const NAV: Group[] = [
  {
    key: "overview",
    items: [
      { key: "dashboard", href: "/dashboard", permission: "account.self" },
      { key: "insights", href: "/insights", permission: "insights.view" },
      { key: "success", href: "/success", permission: "success.view" },
      { key: "analytics", href: "/analytics", permission: "analytics.view" },
      { key: "institutions", href: "/institutions", permission: "platform.manage" },
    ],
  },
  {
    key: "learning",
    items: [
      { key: "roadmap", href: "/roadmap", permission: "roadmap.view", roles: ["STUDENT", "GUARDIAN"] },
      { key: "assistant", href: "/assistant", permission: "assistant.use" },
      { key: "assignments", href: "/assignments", permission: "assignments.view" },
      { key: "exams", href: "/exams", permission: "exams.view" },
      { key: "portfolio", href: "/portfolio", permission: "portfolio.edit" },
    ],
  },
  {
    key: "school",
    items: [
      { key: "students", href: "/students", permission: "students.view" },
      { key: "attendance", href: "/attendance", permission: "attendance.view" },
      { key: "timetable", href: "/timetable", permission: "timetable.view" },
      { key: "academics", href: "/academics", permission: "academics.manage" },
      { key: "people", href: "/people", permission: "users.manage" },
      { key: "fees", href: "/fees", permission: "fees.view" },
      { key: "scholarships", href: "/scholarships", permission: "scholarships.view" },
    ],
  },
  {
    key: "connect",
    items: [
      { key: "messages", href: "/messages", permission: "messages.use" },
      { key: "announcements", href: "/announcements", permission: "announcements.view" },
    ],
  },
  {
    key: "system",
    items: [
      { key: "audit", href: "/audit", permission: "audit.view" },
      { key: "settings", href: "/settings", permission: "account.self" },
    ],
  },
];

export function navFor(role: RoleKey, messages: Messages) {
  return NAV.map((g) => ({
    label: messages.nav_groups[g.key],
    items: g.items.filter((i) => can(role, i.permission) && (!i.roles || i.roles.includes(role))).map((i) => ({ key: i.key, href: i.href, label: messages.nav[i.key] })),
  })).filter((g) => g.items.length > 0);
}
export type NavGroups = ReturnType<typeof navFor>;
