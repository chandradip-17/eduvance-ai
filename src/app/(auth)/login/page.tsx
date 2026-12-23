import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { demoLogin, login } from "@/actions/account";
import { ActionButton, ActionForm } from "@/components/form";
import { Notice } from "@/components/ui/primitives";
import { DEMO_ACCOUNTS, demoMode } from "@/lib/demo";
import { ROLE_LABELS } from "@/lib/permissions";
import { getMessages } from "@/server/locale";
import { getViewer } from "@/server/viewer";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getViewer()) redirect("/dashboard");
  const { auth: t } = await getMessages();
  const demo = demoMode();
  return (
    <div className={demo ? "grid gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] md:gap-14" : "mx-auto max-w-md"}>
      <div>
        <h1 className="mb-6 text-3xl">{t.welcome}</h1>
        {(await searchParams).requested && <Notice tone="good" className="mb-5">Request sent. You can sign in once your school approves it.</Notice>}
        <ActionForm action={login} submitLabel={t.signIn} fields={[
          { name: "email", label: t.email, type: "email", required: true, autoComplete: "username" },
          { name: "password", label: t.password, type: "password", required: true, autoComplete: "current-password" },
        ]} />
        <p className="mt-6 text-sm text-muted">{t.noAccount} <Link href="/register" className="font-semibold text-link underline underline-offset-4">{t.register}</Link></p>
      </div>
      {demo && (
        <section aria-labelledby="demo" className="card h-fit p-6">
          <h2 id="demo" className="text-xl">{t.demoTitle}</h2>
          <p className="mt-1.5 text-sm text-muted">{t.demoText}</p>
          <ul className="mt-5 divide-y divide-line">
            {DEMO_ACCOUNTS.map((a) => (
              <li key={a.key} className="flex items-center justify-between gap-4 py-3">
                <div className="min-w-0"><p className="font-semibold">{ROLE_LABELS[a.role]}</p><p className="text-sm text-muted">{a.name}. {a.hint}</p></div>
                <ActionButton action={demoLogin} data={{ account: a.key }} label="Open" ariaLabel={`Open the demo as ${ROLE_LABELS[a.role]}`} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
