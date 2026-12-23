import type { Metadata } from "next";
import Link from "next/link";
import { register } from "@/actions/account";
import { ActionForm } from "@/components/form";
import { demoMode } from "@/lib/demo";
import { getMessages } from "@/server/locale";

export const metadata: Metadata = { title: "Request an account" };

export default async function RegisterPage() {
  const { auth: t } = await getMessages();
  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-3xl">{t.register}</h1>
      <p className="mt-2 mb-6 text-muted">Your school checks each request and links it to the right records. That keeps student information away from strangers.</p>
      <ActionForm action={register} submitLabel="Send request" fields={[
        { name: "name", label: "Full name", required: true, maxLength: 100, autoComplete: "name" },
        { name: "email", label: t.email, type: "email", required: true, autoComplete: "email", half: true },
        { name: "password", label: t.password, type: "password", required: true, minLength: 10, maxLength: 72, autoComplete: "new-password", half: true, help: "At least 10 characters, with a number." },
        { name: "role", label: "I am a", type: "select", required: true, half: true, options: [{ value: "STUDENT", label: "Student" }, { value: "GUARDIAN", label: "Parent or guardian" }, { value: "TEACHER", label: "Teacher" }] },
        { name: "code", label: "School code", required: true, half: true, maxLength: 30, help: demoMode() ? "The demo school uses NORTHFIELD." : "Ask your school office." },
        { name: "note", label: "Anything that helps the school recognise you", type: "textarea", rows: 2, maxLength: 300, placeholder: "For example, your child's name and class" },
      ]} />
      <p className="mt-6 text-sm text-muted">{t.haveAccount} <Link href="/login" className="font-semibold text-link underline underline-offset-4">{t.signIn}</Link></p>
    </div>
  );
}
