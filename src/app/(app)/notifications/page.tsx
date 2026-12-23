import { Bell, CheckCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { readNotifications } from "@/actions/account";
import { Pagination } from "@/components/data-table";
import { Filters } from "@/components/filters";
import { ActionButton } from "@/components/form";
import { ButtonLink } from "@/components/ui/button";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { NotificationType } from "@/generated/prisma/enums";
import { PAGE_SIZE, readList } from "@/lib/list";
import { cn, formatDateTime, titleCase } from "@/lib/utils";
import { db } from "@/server/db";
import { requireViewer } from "@/server/viewer";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage({ searchParams }: PageProps<"/notifications">) {
  const viewer = await requireViewer();
  const state = readList("/notifications", await searchParams, { sorts: ["createdAt"], dir: "desc", filters: ["type", "show"] });
  const type = Object.values(NotificationType).find((t) => t === state.filters.type);
  const where = { userId: viewer.id, ...(type ? { type } : {}), ...(state.filters.show === "unread" ? { readAt: null } : {}) };
  const [items, total, unread] = await Promise.all([db.notification.findMany({ where, orderBy: { createdAt: "desc" }, skip: (state.page - 1) * PAGE_SIZE, take: PAGE_SIZE }), db.notification.count({ where }), db.notification.count({ where: { userId: viewer.id, readAt: null } })]);
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Notifications" description={unread ? `${unread} unread` : "You are up to date"}><ButtonLink href="/settings#notifications" variant="secondary">Choose what you get</ButtonLink>{unread > 0 && <ActionButton size="md" action={readNotifications} data={{}} label="Mark all as read" icon={<CheckCheck aria-hidden />} />}</PageHeader>
      <Card><div className="border-b border-line p-4"><Filters filters={[{ name: "show", label: "Show", value: state.filters.show, all: "Read and unread", options: [{ value: "unread", label: "Unread only" }] }, { name: "type", label: "Type", value: state.filters.type, all: "All types", options: Object.values(NotificationType).map((t) => ({ value: t, label: titleCase(t) })) }]} /></div>
        {items.length === 0 ? <EmptyState icon={Bell} title="Nothing here">New notifications show up as they arrive.</EmptyState> : <ul className="divide-y divide-line">{items.map((n) => <li key={n.id} className={cn("flex flex-wrap items-start justify-between gap-3 px-5 py-4 text-sm", !n.readAt && "bg-primary-soft/50")}><div className="min-w-0 flex-1 basis-64"><p className={cn("flex flex-wrap items-center gap-2 text-[0.9375rem]", !n.readAt && "font-semibold")}>{n.href ? <Link href={n.href} className="hover:underline">{n.title}</Link> : n.title}<Badge>{titleCase(n.type)}</Badge></p><p className="mt-0.5 text-muted">{n.body}</p><p className="mt-1 text-[0.8125rem] text-muted">{formatDateTime(n.createdAt)}</p></div>{!n.readAt && <ActionButton action={readNotifications} data={{ id: n.id }} variant="ghost" label="Mark as read" ariaLabel={`Mark as read: ${n.title}`} />}</li>)}</ul>}
        <Pagination state={state} total={total} /></Card>
    </div>
  );
}
