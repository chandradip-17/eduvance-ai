import { BellRing, Download, Plus, WalletCards } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { adjustFee, billStructure, createFeeStructure, payFee, recordPayment, remindOverdue } from "@/actions/finance";
import { ChartCard } from "@/components/charts";
import { DataTable, Pagination } from "@/components/data-table";
import { Filters } from "@/components/filters";
import { ActionButton, FormDialog } from "@/components/form";
import { buttonStyles } from "@/components/ui/button";
import { Card, CardHeader, EmptyState, Notice, PageHeader, Stat, StatusBadge, TabLinks } from "@/components/ui/primitives";
import type { Prisma } from "@/generated/prisma/client";
import { FeeCategory } from "@/generated/prisma/enums";
import { demoMode } from "@/lib/demo";
import { PAGE_SIZE, readList } from "@/lib/list";
import { can } from "@/lib/permissions";
import { addDays, dayKey, formatDate, formatMoney, formatPercent, titleCase, todayUtc } from "@/lib/utils";
import { feeTotals } from "@/server/analytics";
import { db } from "@/server/db";
import { stripe } from "@/server/payments";
import { studentScope } from "@/server/scope";
import { requireMember, type Member } from "@/server/viewer";

export const metadata: Metadata = { title: "Fees" };
const METHOD = { CASH: "Cash", BANK_TRANSFER: "Bank transfer", DEMO_SANDBOX: "Demo sandbox", STRIPE_TEST: "Card, Stripe test" };
const paidOf = (f: { payments: { amount: unknown }[] }) => f.payments.reduce((n, p) => n + Number(p.amount), 0);
const dueOf = (f: { amount: unknown; discount: unknown; status: string; payments: { amount: unknown }[] }) => (f.status === "WAIVED" ? 0 : Math.max(0, Math.round((Number(f.amount) - Number(f.discount) - paidOf(f)) * 100) / 100));
const stateOf = (f: { status: string; dueDate: Date }) => ((f.status === "PENDING" || f.status === "PARTIAL") && f.dueDate < todayUtc() ? "OVERDUE" : f.status);

export default async function FeesPage({ searchParams }: PageProps<"/fees">) {
  const viewer = await requireMember("fees.view");
  const query = await searchParams;
  if (!can(viewer.role, "fees.manage")) return <FamilyFees viewer={viewer} payment={String(query.payment ?? "")} />;
  const view = (["records", "structures", "payments", "report"] as const).find((v) => v === query.view) ?? "records";
  const currency = viewer.institution.currency;
  return (
    <>
      <PageHeader title="Fees" description="Bill, record and report. Card numbers never reach this system.">
        <a download className={buttonStyles({ variant: "secondary" })} href="/api/export/fees"><Download aria-hidden />Export</a>
        <ActionButton size="md" action={remindOverdue} data={{}} label="Remind overdue" icon={<BellRing aria-hidden />} confirm={{ title: "Send reminders?", description: "Every guardian with an overdue fee gets one notification. It mentions instalments.", label: "Send reminders" }} />
        <FormDialog label="New fee" icon={<Plus aria-hidden />} title="New fee structure" action={createFeeStructure} submitLabel="Save fee" fields={[
          { name: "name", label: "Name", required: true, maxLength: 80, placeholder: "Term 2 tuition" }, { name: "category", label: "Category", type: "select", required: true, half: true, options: Object.values(FeeCategory).map((c) => ({ value: c, label: titleCase(c) })) }, { name: "grade", label: "Grade", type: "number", half: true, min: 1, max: 13, help: "Leave empty for every grade." },
          { name: "amount", label: `Amount in ${currency}`, type: "number", required: true, half: true, min: 0.01, step: 0.01 }, { name: "dueDate", label: "Due date", type: "date", required: true, half: true, defaultValue: dayKey(addDays(todayUtc(), 30)) }, { name: "bill", label: "Bill matching students now", type: "checkbox", defaultValue: "on" },
        ]} />
      </PageHeader>
      <TabLinks label="Fee views" current={view} tabs={[{ key: "records", label: "Student fees", href: "/fees" }, { key: "structures", label: "Fee structures", href: "/fees?view=structures" }, { key: "payments", label: "Payments", href: "/fees?view=payments" }, { key: "report", label: "Report", href: "/fees?view=report" }]} />
      {view === "records" ? <Records viewer={viewer} params={query} /> : view === "structures" ? <Structures viewer={viewer} /> : view === "payments" ? <Payments viewer={viewer} params={query} /> : <Report viewer={viewer} />}
    </>
  );
}

type Params = Record<string, string | string[] | undefined>;

async function Records({ viewer, params }: { viewer: Member; params: Params }) {
  const currency = viewer.institution.currency;
  const state = readList("/fees", params, { sorts: ["dueDate", "amount"], filters: ["status"] });
  const today = todayUtc();
  const open = { status: { in: ["PENDING" as const, "PARTIAL" as const] } };
  const status: Prisma.FeeWhereInput = { OVERDUE: { ...open, dueDate: { lt: today } }, OPEN: { ...open, dueDate: { gte: today } }, PAID: { status: "PAID" as const }, WAIVED: { status: "WAIVED" as const } }[state.filters.status] ?? {};
  const where: Prisma.FeeWhereInput = { institutionId: viewer.institutionId, ...status, ...(state.q ? { OR: [{ title: { contains: state.q, mode: "insensitive" } }, { student: { OR: [{ firstName: { contains: state.q, mode: "insensitive" } }, { lastName: { contains: state.q, mode: "insensitive" } }, { studentNo: { contains: state.q, mode: "insensitive" } }] } }] } : {}) };
  const [rows, total, totals, late] = await Promise.all([
    db.fee.findMany({ where, include: { payments: true, student: { include: { class: true } } }, orderBy: [{ [state.sort]: state.dir }, { id: "asc" }], skip: (state.page - 1) * PAGE_SIZE, take: PAGE_SIZE }), db.fee.count({ where }),
    feeTotals({ institutionId: viewer.institutionId }), feeTotals({ institutionId: viewer.institutionId, ...open, dueDate: { lt: today } }),
  ]);
  return (
    <>
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Billed" value={formatMoney(totals.billed, currency)} detail="After discounts" /><Stat label="Collected" value={formatMoney(totals.collected, currency)} detail={totals.rate === null ? undefined : `${formatPercent(totals.rate)} of billed`} /><Stat label="Outstanding" value={formatMoney(totals.outstanding, currency)} href="/fees?status=OPEN" /><Stat label="Overdue" value={formatMoney(late.outstanding, currency)} href="/fees?status=OVERDUE" tone={late.outstanding > 0 ? "bad" : undefined} /></div>
      <Card>
        <div className="border-b border-line p-4"><Filters q={state.q} searchLabel="Student or fee" keep={{ sort: state.sort, dir: state.dir }} filters={[{ name: "status", label: "Status", value: state.filters.status, all: "Any status", options: [{ value: "OVERDUE", label: "Overdue" }, { value: "OPEN", label: "Not due yet" }, { value: "PAID", label: "Paid" }, { value: "WAIVED", label: "Waived" }] }]} /></div>
        <DataTable caption="Student fees" state={state} rows={rows} empty={<EmptyState icon={WalletCards} title="No fees here">Create a fee, or clear a filter.</EmptyState>} columns={[
          { key: "s", header: "Student", cell: (f) => <Link href={`/students/${f.studentId}`} className="font-semibold hover:underline">{f.student.firstName} {f.student.lastName}<span className="block font-normal text-muted">{f.student.class?.name}</span></Link> }, { key: "t", header: "Fee", cell: (f) => f.title }, { key: "dueDate", header: "Due", sort: true, cell: (f) => formatDate(f.dueDate) },
          { key: "amount", header: "Amount", sort: true, align: "end", cell: (f) => <>{formatMoney(Number(f.amount), currency)}{Number(f.discount) > 0 && <span className="block text-xs text-muted">less {formatMoney(Number(f.discount), currency)}</span>}</> }, { key: "b", header: "Balance", align: "end", cell: (f) => formatMoney(dueOf(f), currency) }, { key: "st", header: "Status", cell: (f) => <StatusBadge status={stateOf(f)} label={stateOf(f) === "PARTIAL" ? "Part paid" : undefined} /> },
          { key: "act", header: "Actions", cell: (f) => dueOf(f) === 0 ? <span className="text-muted">Settled</span> : <span className="flex gap-1"><FormDialog label="Record payment" triggerSize="sm" triggerVariant="secondary" title={`Payment from ${f.student.firstName} ${f.student.lastName}`} description={`${f.title}. Balance ${formatMoney(dueOf(f), currency)}.`} action={recordPayment} hidden={{ feeId: f.id }} submitLabel="Record payment" fields={[{ name: "amount", label: `Amount in ${currency}`, type: "number", required: true, half: true, min: 0.01, max: dueOf(f), step: 0.01, defaultValue: dueOf(f) }, { name: "method", label: "Paid by", type: "select", required: true, half: true, options: [{ value: "CASH", label: "Cash" }, { value: "BANK_TRANSFER", label: "Bank transfer" }] }]} /><FormDialog label="Discount" triggerSize="sm" triggerVariant="ghost" title="Set a discount" description="Covers the full balance? The fee is then marked as waived or paid." action={adjustFee} hidden={{ id: f.id }} submitLabel="Save discount" fields={[{ name: "discount", label: `Total discount in ${currency}`, type: "number", required: true, min: 0, max: Number(f.amount) - paidOf(f), step: 0.01, defaultValue: Number(f.discount) }]} /></span> },
        ]} />
        <Pagination state={state} total={total} />
      </Card>
    </>
  );
}

async function Structures({ viewer }: { viewer: Member }) {
  const rows = await db.feeStructure.findMany({ where: { institutionId: viewer.institutionId }, include: { _count: { select: { fees: true } } }, orderBy: { dueDate: "desc" } });
  return <Card><DataTable caption="Fee structures" rows={rows} empty={<EmptyState icon={WalletCards} title="No fee structures yet">A structure bills the same amount to a grade or the whole school.</EmptyState>} columns={[
    { key: "n", header: "Name", cell: (s) => <span className="font-semibold">{s.name}<span className="block font-normal text-muted">{titleCase(s.category)}, {s.academicYear}</span></span> }, { key: "g", header: "Applies to", cell: (s) => (s.grade ? `Grade ${s.grade}` : "Every grade") }, { key: "a", header: "Amount", align: "end", cell: (s) => formatMoney(Number(s.amount), viewer.institution.currency) }, { key: "d", header: "Due", cell: (s) => formatDate(s.dueDate) }, { key: "c", header: "Billed to", align: "end", cell: (s) => `${s._count.fees} students` },
    { key: "x", header: "Actions", cell: (s) => <ActionButton action={billStructure} data={{ id: s.id }} label="Bill new students" confirm={{ title: `Bill ${s.name}?`, description: "Only matching students who do not have this fee yet are billed.", label: "Bill students" }} /> },
  ]} /></Card>;
}

async function Payments({ viewer, params }: { viewer: Member; params: Params }) {
  const state = readList("/fees", params, { sorts: ["paidAt", "amount"], dir: "desc", filters: ["view"] });
  const where = { institutionId: viewer.institutionId };
  const [rows, total] = await Promise.all([db.payment.findMany({ where, include: { fee: { include: { student: true } } }, orderBy: { [state.sort]: state.dir }, skip: (state.page - 1) * PAGE_SIZE, take: PAGE_SIZE }), db.payment.count({ where })]);
  return <Card><DataTable caption="Payments" state={state} rows={rows} empty={<EmptyState icon={WalletCards} title="No payments yet" />} columns={[
    { key: "r", header: "Receipt", cell: (p) => <a download href={`/api/receipts/${p.id}`} className="tabular font-semibold text-link hover:underline">{p.receiptNo}</a> }, { key: "s", header: "Student", cell: (p) => <>{p.fee.student.firstName} {p.fee.student.lastName}<span className="block text-muted">{p.fee.title}</span></> }, { key: "paidAt", header: "Paid", sort: true, cell: (p) => formatDate(p.paidAt) }, { key: "m", header: "Method", cell: (p) => METHOD[p.method] }, { key: "amount", header: "Amount", sort: true, align: "end", cell: (p) => formatMoney(Number(p.amount), viewer.institution.currency) },
  ]} /><Pagination state={state} total={total} /></Card>;
}

async function Report({ viewer }: { viewer: Member }) {
  const currency = viewer.institution.currency;
  const [payments, classes] = await Promise.all([
    db.payment.findMany({ where: { institutionId: viewer.institutionId, paidAt: { gte: addDays(todayUtc(), -365) } }, select: { amount: true, paidAt: true, method: true } }),
    db.class.findMany({ where: { institutionId: viewer.institutionId }, select: { id: true, name: true }, orderBy: [{ grade: "asc" }, { section: "asc" }] }),
  ]);
  const months = new Map<string, number>();
  for (const p of payments) { const m = dayKey(p.paidAt).slice(0, 7); months.set(m, (months.get(m) ?? 0) + Number(p.amount)); }
  const byClass = await Promise.all(classes.map(async (c) => ({ id: c.id, name: c.name, ...(await feeTotals({ student: { classId: c.id } })) })));
  const byMethod = Object.entries(METHOD).map(([key, label]) => ({ id: key, label, total: payments.filter((p) => p.method === key).reduce((n, p) => n + Number(p.amount), 0) })).filter((m) => m.total > 0);
  return (
    <div className="grid items-start gap-6 xl:grid-cols-2">
      <ChartCard className="xl:col-span-2" kind="bars" title={`Collected by month, ${currency}`} description="Payments in the last 12 months" series={[{ key: "amount", label: "Collected" }]} data={[...months].sort(([a], [b]) => a.localeCompare(b)).map(([m, amount]) => ({ label: formatDate(`${m}-01`, "en", { month: "short", year: "2-digit", timeZone: "UTC" }), amount: Math.round(amount) }))} />
      <Card><CardHeader title="By class" /><div className="mt-3"><DataTable caption="Fees by class" rows={byClass} empty={<EmptyState title="No classes yet" />} columns={[{ key: "n", header: "Class", cell: (c) => <span className="font-semibold">{c.name}</span> }, { key: "b", header: "Billed", align: "end", cell: (c) => formatMoney(c.billed, currency) }, { key: "c", header: "Collected", align: "end", cell: (c) => formatMoney(c.collected, currency) }, { key: "r", header: "Rate", align: "end", cell: (c) => formatPercent(c.rate) }]} /></div></Card>
      <Card><CardHeader title="By method" /><div className="mt-3"><DataTable caption="Payments by method" rows={byMethod} empty={<EmptyState title="No payments yet" />} columns={[{ key: "m", header: "Method", cell: (m) => <span className="font-semibold">{m.label}</span> }, { key: "t", header: "Total", align: "end", cell: (m) => formatMoney(m.total, currency) }]} /></div></Card>
    </div>
  );
}

async function FamilyFees({ viewer, payment }: { viewer: Member; payment: string }) {
  const currency = viewer.institution.currency;
  const students = await db.student.findMany({ where: studentScope(viewer), include: { fees: { include: { payments: { orderBy: { paidAt: "desc" } } }, orderBy: { dueDate: "desc" } } }, orderBy: { firstName: "asc" } });
  const pay = can(viewer.role, "fees.pay");
  const online = stripe() ? "stripe" : demoMode() ? "demo" : null;
  const message = { success: ["good", "Test payment received. The receipt is in the list below."], pending: ["warn", "The payment has not been confirmed yet. Refresh in a minute."], cancelled: ["info", "Payment cancelled. Nothing was charged."], error: ["bad", "The payment could not be confirmed. Contact the school office."] }[payment] as ["good" | "warn" | "info" | "bad", string] | undefined;
  return (
    <>
      <PageHeader title="Fees" description={pay ? "Balances, payments and receipts for your children." : "Your balances and receipts."} />
      {message && <Notice tone={message[0]} className="mb-4">{message[1]}</Notice>}
      {pay && online && <Notice className="mb-6">{online === "stripe" ? "Payments open Stripe's test checkout. Use a Stripe test card, never a real one." : "This is a demo. Paying records a sandbox payment and moves no real money. You will never be asked for card details here."}</Notice>}
      {students.length === 0 && <Card><EmptyState title="No student linked yet">Ask the school office to link your account.</EmptyState></Card>}
      <div className="space-y-6">{students.map((s) => {
        const receipts = s.fees.flatMap((f) => f.payments.map((p) => ({ ...p, title: f.title }))).sort((a, b) => b.paidAt.getTime() - a.paidAt.getTime());
        const due = s.fees.reduce((n, f) => n + dueOf(f), 0);
        return (
          <Card key={s.id}><CardHeader title={`${s.firstName} ${s.lastName}`} description={due > 0 ? `${formatMoney(due, currency)} to pay` : "Everything is paid"} />
            <div className="mt-3"><DataTable caption={`Fees for ${s.firstName}`} rows={s.fees} empty={<EmptyState icon={WalletCards} title="No fees yet" />} columns={[
              { key: "t", header: "Fee", cell: (f) => <span className="font-semibold">{f.title}</span> }, { key: "d", header: "Due", cell: (f) => formatDate(f.dueDate) }, { key: "a", header: "Amount", align: "end", cell: (f) => formatMoney(Number(f.amount) - Number(f.discount), currency) }, { key: "b", header: "Balance", align: "end", cell: (f) => formatMoney(dueOf(f), currency) }, { key: "s", header: "Status", cell: (f) => <StatusBadge status={stateOf(f)} label={stateOf(f) === "PARTIAL" ? "Part paid" : undefined} /> },
              ...(pay ? [{ key: "p", header: "Pay", cell: (f: (typeof s.fees)[number]) => dueOf(f) === 0 ? <span className="text-muted">Settled</span> : online ? <FormDialog label={online === "demo" ? "Pay (demo)" : "Pay (test)"} triggerSize="sm" title={`Pay ${f.title}`} description={online === "demo" ? "Demo sandbox. No real money moves and no card details are asked for." : "You will continue on Stripe's test checkout page."} action={payFee} hidden={{ feeId: f.id }} submitLabel={online === "demo" ? "Record demo payment" : "Continue to test checkout"} fields={[{ name: "amount", label: `Amount in ${currency}`, type: "number", required: true, min: 0.01, max: dueOf(f), step: 0.01, defaultValue: dueOf(f), help: "Enter less to pay in instalments." }]} /> : <span className="text-muted">Pay at the office</span> }] : []),
            ]} /></div>
            {receipts.length > 0 && <div className="border-t border-line p-5"><h3 className="text-[0.9375rem]">Receipts</h3><ul className="mt-2 space-y-1.5 text-sm">{receipts.slice(0, 8).map((p) => <li key={p.id} className="flex flex-wrap justify-between gap-2"><span><a download href={`/api/receipts/${p.id}`} className="tabular font-semibold text-link hover:underline">{p.receiptNo}</a> <span className="text-muted">{p.title}, {METHOD[p.method].toLowerCase()}</span></span><span className="tabular">{formatMoney(Number(p.amount), currency)}, {formatDate(p.paidAt)}</span></li>)}</ul></div>}
          </Card>
        );
      })}</div>
    </>
  );
}
