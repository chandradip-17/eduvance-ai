import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { LanguagePicker } from "@/components/preferences";
import { getLocale, getMessages } from "@/server/locale";

export default async function AuthLayout({ children }: { children: ReactNode }) {
  const [locale, t] = await Promise.all([getLocale(), getMessages()]);
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-5 sm:px-6">
        <Link href="/"><Logo /></Link>
        <LanguagePicker locale={locale} label={t.settings.language} />
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-4 pb-16 sm:px-6 sm:pt-10">{children}</main>
    </div>
  );
}
