import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/primitives";
import { getLocale, getMessages } from "@/server/locale";
import { formatDate, todayUtc } from "@/lib/utils";
import { isMember, requireViewer } from "@/server/viewer";
import { AdminView } from "./_views/admin";
import { GuardianView } from "./_views/guardian";
import { PlatformView } from "./_views/platform";
import { StudentView } from "./_views/student";
import { TeacherView } from "./_views/teacher";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const viewer = await requireViewer();
  const [t, locale] = await Promise.all([getMessages(), getLocale()]);
  const hour = new Date().getHours();
  const hello = hour < 12 ? t.greeting.morning : hour < 18 ? t.greeting.afternoon : t.greeting.evening;
  return (
    <>
      <PageHeader title={`${hello}, ${viewer.name.split(" ")[0]}`} description={formatDate(todayUtc(), locale, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })} />
      {!isMember(viewer) ? <PlatformView />
        : viewer.role === "INSTITUTION_ADMIN" ? <AdminView viewer={viewer} />
        : viewer.role === "TEACHER" ? <TeacherView viewer={viewer} />
        : viewer.role === "STUDENT" ? <StudentView viewer={viewer} />
        : <GuardianView viewer={viewer} />}
    </>
  );
}
