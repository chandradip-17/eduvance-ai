import { Bell, Search } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { LanguagePicker } from "@/components/preferences";
import { MobileNav, Sidebar } from "@/components/shell";
import { navFor } from "@/lib/nav";
import { can, ROLE_LABELS } from "@/lib/permissions";
import { db } from "@/server/db";
import { getLocale, getMessages } from "@/server/locale";
import { requireViewer } from "@/server/viewer";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const viewer = await requireViewer();
  const [locale, t, unread] = await Promise.all([getLocale(), getMessages(), db.notification.count({ where: { userId: viewer.id, readAt: null } })]);
  const shell = {
    groups: navFor(viewer.role, t),
    labels: { main: t.shell.main, menu: t.shell.menu, signOut: t.shell.signOut },
    user: { name: viewer.name, role: ROLE_LABELS[viewer.role] },
    school: viewer.institution?.name ?? "Platform operations",
  };
  return (
    <div className="flex min-h-dvh">
      <a href="#content" className="sr-only z-50 rounded-control bg-primary px-4 py-2 font-semibold text-white focus:not-sr-only focus:fixed focus:start-4 focus:top-4">{t.shell.skip}</a>
      <Sidebar {...shell} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-line bg-surface px-3 sm:px-6">
          <MobileNav {...shell} />
          {can(viewer.role, "students.view") && (
            <form action="/students" role="search" className="relative hidden w-full max-w-xs sm:block">
              <label htmlFor="quick-search" className="sr-only">Find a student</label>
              <Search className="pointer-events-none absolute start-3 top-3 size-4 text-muted" aria-hidden />
              <input id="quick-search" name="q" type="search" placeholder="Find a student" className="h-10 w-full rounded-control border border-control/50 bg-bg ps-9 pe-3 text-sm placeholder:text-muted" />
            </form>
          )}
          <div className="ms-auto flex items-center gap-2">
            <LanguagePicker locale={locale} label={t.settings.language} />
            <Link href="/notifications" aria-label={`${t.nav.notifications}, ${unread} ${t.shell.unread}`} className="relative inline-flex size-10 items-center justify-center rounded-control hover:bg-sunken">
              <Bell className="size-5" aria-hidden />
              {unread > 0 && <span aria-hidden className="absolute end-0.5 top-0.5 min-w-4.5 rounded-full bg-bad px-1 text-center text-[0.6875rem] leading-4.5 font-bold text-white">{unread > 9 ? "9+" : unread}</span>}
            </Link>
          </div>
        </header>
        <main id="content" tabIndex={-1} className="mx-auto w-full max-w-[86rem] flex-1 px-4 py-6 outline-none sm:px-6 sm:py-8">{children}</main>
      </div>
    </div>
  );
}
