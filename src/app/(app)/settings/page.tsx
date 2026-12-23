import type { Metadata } from "next";
import { changePassword, savePreferences, updateProfile } from "@/actions/account";
import { ActionForm } from "@/components/form";
import { DisplayPicker, LanguagePicker } from "@/components/preferences";
import { Card, CardHeader, DescriptionList, Notice, PageHeader } from "@/components/ui/primitives";
import { NotificationType } from "@/generated/prisma/enums";
import { ROLE_LABELS } from "@/lib/permissions";
import { AI_MODEL, aiConfigured } from "@/server/ai/provider";
import { db } from "@/server/db";
import { getDisplay, getLocale, getMessages } from "@/server/locale";
import { requireViewer } from "@/server/viewer";

export const metadata: Metadata = { title: "Settings" };
const TYPES: Record<NotificationType, string> = { ATTENDANCE: "Attendance", RESULT: "Exams and results", ASSIGNMENT: "Assignments", FEE: "Fees", MESSAGE: "Messages", ANNOUNCEMENT: "Announcements and events", SUPPORT: "Student support", SYSTEM: "Account and school" };

export default async function SettingsPage() {
  const viewer = await requireViewer();
  const [t, locale, display, muted] = await Promise.all([getMessages(), getLocale(), getDisplay(), db.notificationPreference.findMany({ where: { userId: viewer.id, enabled: false }, select: { type: true } })]);
  const off = new Set(muted.map((m) => m.type));
  return (
    <div className="max-w-4xl">
      <PageHeader title={t.settings.title} />
      <div className="space-y-6">
        <Card className="p-5 sm:p-6"><h2 className="text-lg">{t.settings.appearance}</h2><div className="mt-4"><DisplayPicker theme={display.theme} text={display.text} t={t.settings} /></div><div className="mt-6 flex flex-wrap items-center gap-4 border-t border-line pt-5"><h3 className="text-[0.9375rem]">{t.settings.language}</h3><LanguagePicker locale={locale} label={t.settings.language} /><p className="text-sm text-muted">Covers navigation, the assistant and study roadmaps. School records stay in the language they were written in.</p></div></Card>
        <Card className="p-5 sm:p-6"><h2 className="text-lg">Profile</h2><DescriptionList className="mt-4 mb-6" items={[["Email", viewer.email], ["Role", ROLE_LABELS[viewer.role]], ["School", viewer.institution?.name ?? "Platform operations"]]} /><ActionForm action={updateProfile} submitLabel="Save profile" fields={[{ name: "name", label: "Display name", required: true, maxLength: 100, defaultValue: viewer.name, autoComplete: "name" }]} /></Card>
        <Card id="notifications" className="scroll-mt-20 p-5 sm:p-6"><h2 className="mb-4 text-lg">Notifications</h2><ActionForm action={savePreferences} submitLabel="Save choices" fields={[{ name: "types[]", label: "Tell me about", type: "checkboxes", defaultValue: Object.values(NotificationType).filter((x) => !off.has(x)).join(","), options: Object.entries(TYPES).map(([value, label]) => ({ value, label })) }]} /></Card>
        <Card className="p-5 sm:p-6"><h2 className="text-lg">Password</h2><p className="mt-1 mb-4 text-sm text-muted">Changing it signs you out on every device.</p><ActionForm action={changePassword} submitLabel="Change password" fields={[{ name: "current", label: "Current password", type: "password", required: true, autoComplete: "current-password" }, { name: "next", label: "New password", type: "password", required: true, half: true, minLength: 10, autoComplete: "new-password", help: "At least 10 characters with a number." }, { name: "confirm", label: "New password again", type: "password", required: true, half: true, autoComplete: "new-password" }]} /></Card>
        <Card className="pb-5"><CardHeader title="AI and your data" /><div className="space-y-3 px-5 pt-3 text-sm"><Notice tone={aiConfigured() ? "ai" : "info"}>{aiConfigured() ? `Claude (${AI_MODEL}) is connected. Answers it writes carry a badge.` : "No AI provider is connected. Every AI feature runs on the built-in rules engine, and says so."}</Notice><ul className="list-disc space-y-1.5 ps-5"><li>Names, ids and contact details are removed before school records are sent to an AI provider. What you type yourself is sent as written.</li><li>The support score is calculated by fixed rules on our server. No AI model decides it.</li><li>Nothing is ever done to a student automatically.</li></ul></div></Card>
      </div>
    </div>
  );
}
