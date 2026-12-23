"use client";

import { AlertCircle, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import type { ActionState, FormAction } from "@/lib/action-state";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { ConfirmDialog, Dialog, DialogContent, DialogTrigger } from "./ui/dialog";

export type Field = {
  name: string;
  label: string;
  type?: "text" | "email" | "password" | "number" | "date" | "time" | "datetime-local" | "url" | "tel" | "textarea" | "select" | "checkbox" | "checkboxes" | "file";
  help?: string;
  required?: boolean;
  placeholder?: string;
  options?: { value: string; label: string }[];
  /** For checkboxes, a comma-separated list of checked values. */
  defaultValue?: string | number | null;
  min?: number | string;
  max?: number | string;
  step?: number | string;
  minLength?: number;
  maxLength?: number;
  rows?: number;
  accept?: string;
  autoComplete?: string;
  half?: boolean;
};

/** Payment pages live on another site and need a full page load. */
function go(target: string, push: (href: string) => void) {
  if (target.startsWith("https://")) window.location.assign(target);
  else push(target);
}

export const controlStyles =
  "w-full rounded-control border border-control/60 bg-surface px-3 text-[0.9375rem] text-ink placeholder:text-muted/80 aria-invalid:border-bad aria-invalid:ring-1 aria-invalid:ring-bad";

function problemWith(el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, label: string): string {
  const v = el.validity;
  if (v.valid) return "";
  if (v.valueMissing) return el.tagName === "SELECT" ? "Choose an option." : el.type === "file" ? "Choose a file." : el.type === "checkbox" ? "Tick this box to continue." : `Enter ${label.charAt(0).toLowerCase()}${label.slice(1)}.`;
  if (v.typeMismatch) return el.type === "email" ? "Enter an email like name@school.org." : "Enter a full web address, starting with https://.";
  if (v.rangeUnderflow) return `Use ${(el as HTMLInputElement).min} or more.`;
  if (v.rangeOverflow) return `Use ${(el as HTMLInputElement).max} or less.`;
  if (v.stepMismatch) return "Use a number with fewer decimals.";
  if (v.tooShort) return `Use at least ${(el as HTMLInputElement).minLength} characters.`;
  return el.validationMessage;
}

function FieldControl({ field, error, id }: { field: Field; error?: string; id: string }) {
  const { type = "text", options = [], defaultValue } = field;
  const describedBy = [field.help && `${id}-help`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  const shared = { id, name: field.name, required: field.required, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy };
  const value = defaultValue ?? undefined;
  if (type === "textarea") return <textarea {...shared} rows={field.rows ?? 4} maxLength={field.maxLength} minLength={field.minLength} placeholder={field.placeholder} defaultValue={value} className={cn(controlStyles, "py-2")} />;
  if (type === "select") {
    return (
      <select {...shared} defaultValue={value ?? ""} className={cn(controlStyles, "h-10")}>
        {(!field.required || value === undefined) && <option value="" disabled={field.required}>{field.placeholder ?? (field.required ? "Choose…" : "None")}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    );
  }
  return (
    <input {...shared} type={type} defaultValue={value} placeholder={field.placeholder} min={field.min} max={field.max} step={field.step}
      minLength={field.minLength} maxLength={field.maxLength} accept={field.accept} autoComplete={field.autoComplete ?? "off"}
      className={cn(controlStyles, type === "file" ? "py-2 file:me-3 file:rounded file:border-0 file:bg-sunken file:px-3 file:py-1 file:text-sm file:font-semibold file:text-ink" : "h-10")} />
  );
}

export function ActionForm({ action, fields = [], hidden, submitLabel, onDone, variant, children, resetOnSuccess, className }: {
  action: FormAction; fields?: Field[]; hidden?: Record<string, string>; submitLabel: string; onDone?: () => void;
  variant?: "primary" | "danger" | "ai" | "secondary"; children?: ReactNode; resetOnSuccess?: boolean; className?: string;
}) {
  const router = useRouter();
  const base = useId();
  const form = useRef<HTMLFormElement>(null);
  const [state, dispatch, pending] = useActionState<ActionState, FormData>(action, null);
  const [local, setLocal] = useState<{ after: number; errors: Record<string, string> }>({ after: 0, errors: {} });
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });

  // Errors from the browser replace older server errors, and the other way round.
  const errors = local.after >= (state?.at ?? 0) ? local.errors : (state?.fieldErrors ?? {});
  const failed = state && !state.ok && state.at > local.after ? state : null;

  useEffect(() => {
    if (!state) return;
    if (state.ok) {
      if (state.message) toast.success(state.message);
      if (resetOnSuccess) form.current?.reset();
      if (state.redirectTo) go(state.redirectTo, router.push);
      if (!state.details?.length) done.current?.();
    } else {
      form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
    }
  }, [state, router, resetOnSuccess]);

  const labels = Object.fromEntries(fields.map((f) => [f.name, f.label]));
  const check = (el: Element) => (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement ? problemWith(el, labels[el.name] ?? "a value") : "");
  // Controls passed as children, such as a marks table, have no slot of their own, so their problem goes in the alert.
  const loose = Object.entries(errors).find(([name, problem]) => problem && !(name in labels) && !(`${name}[]` in labels));
  const alertText = failed?.message ?? (loose ? loose[1] : null);

  return (
    <form
      ref={form} noValidate className={cn("space-y-4", className)}
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        const found: Record<string, string> = {};
        for (const el of event.currentTarget.elements) {
          const problem = check(el);
          if (problem && "name" in el) found[String(el.name)] ??= String(el.name) in labels ? problem : `${el.getAttribute("aria-label") ?? "One entry"}: ${problem}`;
        }
        if (Object.keys(found).length > 0) {
          setLocal({ after: Date.now(), errors: found });
          event.currentTarget.querySelector<HTMLElement>(`[name="${CSS.escape(Object.keys(found)[0])}"]`)?.focus();
          return;
        }
        setLocal({ after: 0, errors: {} });
        const data = new FormData(event.currentTarget);
        startTransition(() => dispatch(data));
      }}
      // Clear a message as soon as the entry is right. Doing it on blur would move the submit button away from the click that caused the blur.
      onInput={(event) => {
        const el = event.target as HTMLInputElement;
        if (el.name && errors[el.name] && !check(el)) setLocal({ after: Date.now(), errors: { ...errors, [el.name]: "" } });
      }}
    >
      {Object.entries(hidden ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {alertText && (
        <div role="alert" className="flex gap-2 rounded-control border border-bad/40 bg-bad-soft px-3 py-2.5 text-sm text-bad-ink">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />{alertText}
        </div>
      )}
      {state?.ok && state.details && state.details.length > 0 && (
        <div role="status" className="rounded-control border border-warn/40 bg-warn-soft px-3 py-2.5 text-sm">
          <p className="font-semibold">{state.message}</p>
          <ul className="mt-1 max-h-40 list-disc overflow-y-auto ps-5">{state.details.map((d) => <li key={d}>{d}</li>)}</ul>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map((field) => {
          const id = `${base}-${field.name}`;
          const error = errors[field.name] || errors[field.name.replace("[]", "")];
          const wide = field.half ? "" : "sm:col-span-2";
          const messages = (
            <>
              {field.help && <p id={`${id}-help`} className="mt-1 text-sm text-muted">{field.help}</p>}
              {error && <p id={`${id}-error`} className="mt-1 flex gap-1.5 text-sm font-medium text-bad-ink"><AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />{error}</p>}
            </>
          );
          if (field.type === "checkbox") {
            return (
              <div key={field.name} className={wide}>
                <label htmlFor={id} className="flex items-start gap-2.5 text-[0.9375rem] font-medium">
                  <input id={id} name={field.name} type="checkbox" required={field.required} defaultChecked={field.defaultValue === "on"} aria-describedby={error ? `${id}-error` : field.help ? `${id}-help` : undefined} className="mt-1 size-4 accent-primary" />
                  {field.label}
                </label>
                {messages}
              </div>
            );
          }
          if (field.type === "checkboxes") {
            const checked = String(field.defaultValue ?? "").split(",");
            return (
              <fieldset key={field.name} className={wide}>
                <legend className="mb-1.5 text-sm font-semibold">{field.label}</legend>
                <div className="flex flex-wrap gap-x-5 gap-y-2">
                  {field.options?.map((o) => (
                    <label key={o.value} className="flex items-center gap-2 text-[0.9375rem]">
                      <input type="checkbox" name={field.name} value={o.value} defaultChecked={checked.includes(o.value)} className="size-4 accent-primary" />{o.label}
                    </label>
                  ))}
                </div>
                {messages}
              </fieldset>
            );
          }
          return (
            <div key={field.name} className={cn("min-w-0", wide)}>
              <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">{field.label}{!field.required && <span className="font-normal text-muted"> (optional)</span>}</label>
              <FieldControl field={field} error={error} id={id} />
              {messages}
            </div>
          );
        })}
      </div>
      {children}
      <div className="flex justify-end pt-1">
        <Button type="submit" variant={variant} aria-disabled={pending || undefined}>{pending && <Loader2 className="animate-spin" aria-hidden />}{pending ? "Saving…" : submitLabel}</Button>
      </div>
    </form>
  );
}

/** A button that opens a form in a dialog. The dialog closes when the action succeeds. */
export function FormDialog({ label, icon, title, description, triggerVariant = "primary", triggerSize = "md", ...form }: {
  label: string; icon?: ReactNode; title: string; description?: string;
  triggerVariant?: "primary" | "secondary" | "ghost" | "ai" | "link"; triggerSize?: "sm" | "md" | "lg";
} & Omit<Parameters<typeof ActionForm>[0], "onDone">) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant={triggerVariant} size={triggerSize}>{icon}{label}</Button></DialogTrigger>
      <DialogContent title={title} description={description}><ActionForm {...form} onDone={() => setOpen(false)} /></DialogContent>
    </Dialog>
  );
}

/** Runs an action from a button. With `confirm`, it asks first. */
export function ActionButton({ action, data, label, icon, confirm, variant = "secondary", size = "sm", danger, pressed, className, ariaLabel }: {
  action: FormAction; data: Record<string, string>; label: ReactNode; icon?: ReactNode;
  confirm?: { title: string; description: string; label: string };
  variant?: "primary" | "secondary" | "ghost" | "ai" | "link" | "danger"; size?: "sm" | "md" | "lg"; danger?: boolean; pressed?: boolean; className?: string; ariaLabel?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, dispatch, pending] = useActionState<ActionState, FormData>(action, null);
  useEffect(() => {
    if (!state) return;
    if (state.ok) {
      if (state.message) toast.success(state.message);
      if (state.redirectTo) go(state.redirectTo, router.push);
    } else toast.error(state.message);
  }, [state, router]);
  const run = () => {
    const form = new FormData();
    for (const [k, v] of Object.entries(data)) form.set(k, v);
    startTransition(() => dispatch(form));
    setOpen(false);
  };
  const button = (
    <Button variant={variant} size={size} className={className} aria-label={ariaLabel} aria-pressed={pressed} aria-disabled={pending || undefined} onClick={confirm ? undefined : () => !pending && run()}>
      {pending ? <Loader2 className="animate-spin" aria-hidden /> : icon}{label}
    </Button>
  );
  if (!confirm) return button;
  return <ConfirmDialog open={open} onOpenChange={setOpen} title={confirm.title} description={confirm.description} confirmLabel={confirm.label} danger={danger} pending={pending} onConfirm={run} trigger={button} />;
}
