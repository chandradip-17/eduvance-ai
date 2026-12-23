import "server-only";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import type { ActionState, FormAction } from "@/lib/action-state";
import { can, type Permission } from "@/lib/permissions";
import { hitLimit } from "./rate-limit";
import { getViewer, isMember, type Member, type Viewer } from "./viewer";

/** An expected problem whose message is safe to show. Anything else becomes a generic error. */
export class UserError extends Error {
  constructor(message: string, readonly field?: string) {
    super(message);
  }
}

/** Repeated fields named "x[]" become arrays, and blank values are dropped so optional fields stay optional. */
export function formToObject(form: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of new Set(form.keys())) {
    if (key.startsWith("$")) continue;
    if (key.endsWith("[]")) {
      out[key.slice(0, -2)] = form.getAll(key).filter((v) => v !== "");
      continue;
    }
    const value = form.get(key);
    if (typeof value === "string" ? value.trim() !== "" : value instanceof File && value.size > 0) out[key] = value;
  }
  return out;
}

type Success = { message: string; redirectTo?: string; details?: string[] };
type Options<S extends z.ZodType> = { permission: Permission; schema: S; perMinute?: number };

export async function runAction<S extends z.ZodType, V extends Viewer>(
  viewer: V | null,
  options: Options<S>,
  form: FormData,
  handler: (ctx: { viewer: V; input: z.output<S>; form: FormData }) => Promise<Success>,
): Promise<ActionState> {
  const fail = (message: string, fieldErrors?: Record<string, string>): ActionState => ({ ok: false, message, fieldErrors, at: Date.now() });
  try {
    if (!viewer) return fail("Your session has ended. Sign in again.");
    if (!can(viewer.role, options.permission)) return fail("You do not have permission to do that.");
    // A stricter limit counts on its own, so everyday clicks never use up the allowance of an import or a payment.
    const bucket = options.perMinute ? `${options.permission}:${options.perMinute}` : "general";
    if (await hitLimit(`action:${viewer.id}:${bucket}`, options.perMinute ?? 60, 60)) return fail("Too many requests. Wait a minute and try again.");
    const parsed = options.schema.safeParse(formToObject(form));
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0] ?? "form")] ??= issue.message;
      return fail(fieldErrors.form ?? "Check the highlighted fields.", fieldErrors);
    }
    const result = await handler({ viewer, input: parsed.data, form });
    return { ok: true, at: Date.now(), ...result };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof UserError) return fail(error.message, error.field ? { [error.field]: error.message } : undefined);
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") return fail("That record already exists.");
      if (error.code === "P2025") return fail("That record no longer exists, or you cannot change it.");
    }
    console.error("Action failed", error);
    return fail("Something went wrong on our side. Nothing was saved. Try again.");
  }
}

/** A server action for school members: signed in, permitted, rate limited and validated before the handler runs. */
export function memberAction<S extends z.ZodType>(
  options: Options<S>,
  handler: (ctx: { viewer: Member; input: z.output<S>; form: FormData }) => Promise<Success>,
): FormAction {
  return async (_state, form) => {
    const viewer = await getViewer();
    const result = await runAction(viewer && isMember(viewer) ? viewer : null, options, form, handler);
    if (result?.ok) revalidatePath("/", "layout");
    return result;
  };
}

/** The same guard for actions any signed-in person can run, including the super administrator. */
export function viewerAction<S extends z.ZodType>(
  options: Options<S>,
  handler: (ctx: { viewer: Viewer; input: z.output<S>; form: FormData }) => Promise<Success>,
): FormAction {
  return async (_state, form) => {
    const result = await runAction(await getViewer(), options, form, handler);
    if (result?.ok) revalidatePath("/", "layout");
    return result;
  };
}

// Shared field schemas
export const id = z.string().min(1, "Choose an option.").max(40);
export const text = (label: string, max = 200) =>
  z.string(`Enter ${label}.`).trim().min(1, `Enter ${label}.`).max(max, `Keep this under ${max} characters.`);
export const dateField = z.string("Choose a date.").regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid date.").transform((v) => new Date(`${v}T00:00:00Z`));
export const timeField = z.string("Choose a time.").regex(/^\d{2}:\d{2}$/, "Choose a valid time.");
export const int = (label: string, min: number, max: number) =>
  z.coerce.number(`Enter ${label} as a number.`).int("Use a whole number.").min(min, `Use ${min} or more.`).max(max, `Use ${max} or less.`);
export const money = z.coerce.number("Enter an amount.").positive("Enter an amount above zero.").max(1_000_000, "That amount is too large.").multipleOf(0.01, "Use at most two decimals.");
export const checkbox = z.literal("on").optional().transform((v) => v === "on");
