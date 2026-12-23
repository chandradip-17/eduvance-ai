"use server";

import bcrypt from "bcryptjs";
import { AuthError } from "next-auth";
import { cookies } from "next/headers";
import { z } from "zod";
import type { ActionState } from "@/lib/action-state";
import { NotificationType } from "@/generated/prisma/enums";
import { isLocale, LOCALE_COOKIE } from "@/lib/i18n/config";
import { formToObject, text, UserError, viewerAction } from "@/server/action";
import { audit } from "@/server/audit";
import { clientIp, signIn, signOut } from "@/server/auth";
import { db } from "@/server/db";
import { DISPLAY_COOKIE, getMessages } from "@/server/locale";
import { notify } from "@/server/notify";
import { hitLimit } from "@/server/rate-limit";
import { getViewer } from "@/server/viewer";

const YEAR = 365 * 24 * 60 * 60;
const cookieOptions = { path: "/", maxAge: YEAR, sameSite: "lax" as const, httpOnly: true, secure: process.env.NODE_ENV === "production" };

const password = z
  .string("Enter a password.").min(10, "Use at least 10 characters.").max(72, "Use at most 72 characters.")
  .regex(/\p{L}/u, "Include at least one letter.").regex(/\d/, "Include at least one number.");

async function trySignIn(provider: "password" | "demo", data: Record<string, string>): Promise<ActionState> {
  const at = Date.now();
  try {
    await signIn(provider, { ...data, redirect: false });
    return { ok: true, message: "", redirectTo: "/dashboard", at };
  } catch (error) {
    if (error instanceof AuthError) return { ok: false, message: (await getMessages()).auth.wrong, at };
    throw error;
  }
}

export async function login(_state: ActionState, form: FormData): Promise<ActionState> {
  const parsed = z.object({ email: z.email("Enter an email like name@school.org."), password: z.string("Enter your password.") }).safeParse(formToObject(form));
  if (!parsed.success) return { ok: false, message: "Enter your email and password.", at: Date.now() };
  return trySignIn("password", parsed.data);
}

export async function demoLogin(_state: ActionState, form: FormData): Promise<ActionState> {
  return trySignIn("demo", { account: String(form.get("account") ?? "") });
}

export async function logout() {
  await signOut({ redirectTo: "/login" });
}

const Registration = z.object({
  name: text("your full name", 100),
  email: z.email("Enter an email like name@school.org.").max(200).transform((v) => v.toLowerCase()),
  password,
  code: text("the code your school gave you", 30).transform((v) => v.toUpperCase()),
  role: z.enum(["STUDENT", "GUARDIAN", "TEACHER"], "Choose your role."),
  note: z.string().trim().max(300).optional(),
});

/** Creates a pending account. An administrator links it to real records before it can sign in. */
export async function register(_state: ActionState, form: FormData): Promise<ActionState> {
  const at = Date.now();
  const parsed = Registration.safeParse(formToObject(form));
  if (!parsed.success) return { ok: false, at, message: "Check the highlighted fields.", fieldErrors: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])) };
  if (await hitLimit(`register:${await clientIp()}`, 10, 3600)) return { ok: false, at, message: "Too many requests from this connection. Try again in an hour." };
  const { name, email, code, role, note } = parsed.data;
  const institution = await db.institution.findFirst({ where: { code, status: "ACTIVE" } });
  if (!institution) return { ok: false, at, message: "Check the highlighted fields.", fieldErrors: { code: "We do not recognise that code. Ask your school office." } };
  const passwordHash = await bcrypt.hash(parsed.data.password, 11);
  // The reply is the same whether or not the email is taken, so this form cannot be used to look people up.
  const taken = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (!taken) {
    const user = await db.user.create({ data: { name, email, passwordHash, roleKey: role, institutionId: institution.id, status: "PENDING", requestNote: note } });
    await audit({ id: user.id, institutionId: institution.id }, "account.requested", "User", user.id, { role });
    const admins = await db.user.findMany({ where: { institutionId: institution.id, roleKey: "INSTITUTION_ADMIN", status: "ACTIVE" }, select: { id: true } });
    await notify(admins.map((a) => a.id), { type: "SYSTEM", title: "New account request", body: `${name} asked to join.`, href: "/people?status=PENDING" });
  }
  return { ok: true, at, message: "Request sent. You can sign in once your school approves it.", redirectTo: "/login?requested=1" };
}

export async function setLocale(form: FormData) {
  const locale = form.get("locale");
  if (!isLocale(locale)) return;
  (await cookies()).set(LOCALE_COOKIE, locale, cookieOptions);
  const viewer = await getViewer();
  if (viewer) await db.user.update({ where: { id: viewer.id }, data: { locale } });
}

export async function setDisplay(form: FormData) {
  const parsed = z.object({ theme: z.enum(["light", "dark", "contrast"]), text: z.enum(["standard", "large", "larger", "largest"]) }).safeParse(Object.fromEntries(form));
  if (parsed.success) (await cookies()).set(DISPLAY_COOKIE, `${parsed.data.theme}.${parsed.data.text}`, cookieOptions);
}

const updateProfileAction = viewerAction({ permission: "account.self", schema: z.object({ name: text("your name", 100) }) }, async ({ viewer, input }) => {
  await db.user.update({ where: { id: viewer.id }, data: input });
  return { message: "Profile saved" };
});
export async function updateProfile(state: ActionState, form: FormData) {
  return updateProfileAction(state, form);
}

const changePasswordAction = viewerAction(
  { permission: "account.self", perMinute: 10, schema: z.object({ current: z.string("Enter your current password."), next: password, confirm: z.string("Enter the new password again.") }).refine((v) => v.next === v.confirm, { path: ["confirm"], message: "The new passwords do not match." }) },
  async ({ viewer, input }) => {
    const user = await db.user.findUniqueOrThrow({ where: { id: viewer.id } });
    if (user.email.endsWith(".example") && process.env.DEMO_MODE === "true") throw new UserError("Passwords of demo accounts cannot be changed.");
    if (!(await bcrypt.compare(input.current, user.passwordHash))) throw new UserError("That is not your current password.", "current");
    await db.user.update({ where: { id: viewer.id }, data: { passwordHash: await bcrypt.hash(input.next, 11), sessionVersion: { increment: 1 } } });
    await audit(viewer, "account.password_changed", "User", viewer.id);
    return { message: "Password changed. Sign in again.", redirectTo: "/login" };
  },
);
export async function changePassword(state: ActionState, form: FormData) {
  return changePasswordAction(state, form);
}

const savePreferencesAction = viewerAction({ permission: "account.self", schema: z.object({ types: z.array(z.enum(NotificationType)).default([]) }) }, async ({ viewer, input }) => {
  await db.$transaction(
    Object.values(NotificationType).map((type) =>
      db.notificationPreference.upsert({
        where: { userId_type: { userId: viewer.id, type } },
        update: { enabled: input.types.includes(type) },
        create: { userId: viewer.id, type, enabled: input.types.includes(type) },
      }),
    ),
  );
  return { message: "Notification choices saved" };
});
export async function savePreferences(state: ActionState, form: FormData) {
  return savePreferencesAction(state, form);
}

const readNotificationsAction = viewerAction({ permission: "account.self", schema: z.object({ id: z.string().optional() }) }, async ({ viewer, input }) => {
  await db.notification.updateMany({ where: { userId: viewer.id, readAt: null, ...(input.id ? { id: input.id } : {}) }, data: { readAt: new Date() } });
  return { message: input.id ? "Marked as read" : "All notifications marked as read" };
});
export async function readNotifications(state: ActionState, form: FormData) {
  return readNotificationsAction(state, form);
}
