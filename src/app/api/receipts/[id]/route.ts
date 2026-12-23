import { formatDate, formatMoney } from "@/lib/utils";
import { db } from "@/server/db";
import { apiMember, missing } from "@/server/http";
import { pdfResponse, renderPdf } from "@/server/pdf";
import { studentScope } from "@/server/scope";

const METHOD = { CASH: "Cash", BANK_TRANSFER: "Bank transfer", DEMO_SANDBOX: "Demo sandbox (no real money)", STRIPE_TEST: "Card, Stripe test mode (no real money)" };

export async function GET(_request: Request, { params }: RouteContext<"/api/receipts/[id]">) {
  const { viewer, response } = await apiMember("fees.view");
  if (response) return response;
  const payment = await db.payment.findFirst({ where: { id: (await params).id, fee: { student: studentScope(viewer) } }, include: { fee: { include: { student: true, payments: true } } } });
  if (!payment) return missing();
  const { fee } = payment;
  const money = (n: number) => formatMoney(n, viewer.institution.currency);
  const due = fee.status === "WAIVED" ? 0 : Number(fee.amount) - Number(fee.discount) - fee.payments.reduce((n, p) => n + Number(p.amount), 0);
  const bytes = await renderPdf({
    school: viewer.institution.name, title: `Receipt ${payment.receiptNo}`, subtitle: `Paid on ${formatDate(payment.paidAt)}`,
    facts: [["Received for", `${fee.student.firstName} ${fee.student.lastName}`], ["Student number", fee.student.studentNo], ["Fee", fee.title], ["Method", METHOD[payment.method]], ["Amount received", money(Number(payment.amount))], ["Balance today", money(Math.max(0, due))]],
    notes: ["This receipt was created by EDUVANCE AI. No card details are stored."],
  });
  return pdfResponse(bytes, `receipt-${payment.receiptNo}`);
}
