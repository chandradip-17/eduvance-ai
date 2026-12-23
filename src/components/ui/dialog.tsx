"use client";

import { X } from "lucide-react";
import { AlertDialog as Alert, Dialog as Primitive } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button } from "./button";

export const Dialog = Primitive.Root;
export const DialogTrigger = Primitive.Trigger;
export const DialogClose = Primitive.Close;

const overlay = "fixed inset-0 z-50 bg-[rgb(16_24_40/0.55)] animate-rise";

export function DialogContent({ title, description, children, className, side }: { title: string; description?: string; children: ReactNode; className?: string; side?: boolean }) {
  return (
    <Primitive.Portal>
      <Primitive.Overlay className={overlay} />
      <Primitive.Content
        {...(description ? {} : { "aria-describedby": undefined })}
        className={cn(
          "fixed z-50 bg-surface text-ink shadow-card",
          side
            ? "on-rail inset-y-0 start-0 w-72 max-w-[85vw] overflow-y-auto bg-rail"
            : "inset-x-3 top-1/2 mx-auto flex max-h-[min(92dvh,54rem)] max-w-xl -translate-y-1/2 flex-col rounded-card border border-line",
          className,
        )}
      >
        <div className={cn("flex items-start justify-between gap-4 px-5 pt-5 pb-3", side && "sr-only")}>
          <div>
            <Primitive.Title className="text-lg">{title}</Primitive.Title>
            {description && <Primitive.Description className="mt-1 text-sm text-muted">{description}</Primitive.Description>}
          </div>
          <Primitive.Close asChild>
            <Button variant="ghost" size="icon" aria-label="Close" className="-me-2 -mt-1"><X /></Button>
          </Primitive.Close>
        </div>
        {side ? children : <div className="overflow-y-auto px-5 pt-1 pb-5">{children}</div>}
      </Primitive.Content>
    </Primitive.Portal>
  );
}

export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel, onConfirm, danger, pending, trigger }: {
  open: boolean; onOpenChange: (open: boolean) => void; title: string; description: string; confirmLabel: string;
  onConfirm: () => void; danger?: boolean; pending?: boolean; trigger: ReactNode;
}) {
  return (
    <Alert.Root open={open} onOpenChange={onOpenChange}>
      <Alert.Trigger asChild>{trigger}</Alert.Trigger>
      <Alert.Portal>
        <Alert.Overlay className={overlay} />
        <Alert.Content className="fixed inset-x-3 top-1/2 z-50 mx-auto max-w-md -translate-y-1/2 rounded-card border border-line bg-surface p-5 text-ink shadow-card">
          <Alert.Title className="text-lg">{title}</Alert.Title>
          <Alert.Description className="mt-2 text-sm text-muted">{description}</Alert.Description>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Alert.Cancel asChild><Button variant="secondary">Cancel</Button></Alert.Cancel>
            <Button variant={danger ? "danger" : "primary"} disabled={pending} onClick={onConfirm}>{pending ? "Working…" : confirmLabel}</Button>
          </div>
        </Alert.Content>
      </Alert.Portal>
    </Alert.Root>
  );
}
