import "server-only";
import Stripe from "stripe";
import type { PaymentMethod } from "@/generated/prisma/enums";
import { formatMoney } from "@/lib/utils";
import { UserError } from "./action";
import { audit } from "./audit";
import { db } from "./db";
import { notify } from "./notify";
import { lockInstitution } from "./own";

/** Money is handled in whole minor units while comparing, so rounding never leaves a stray cent. */
const minor = (n: number) => Math.round(n * 100);

/** Only a Stripe test key is accepted. This build must never move real money. */
export function stripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  if (!key.startsWith("sk_test_")) {
    console.error("STRIPE_SECRET_KEY is not a test key, so card payments stay off.");
    return null;
  }
  return new Stripe(key);
}

/** Records a payment once. `reference` is unique, so a repeated provider callback changes nothing. */
export async function settleFee(options: { feeId: string; institutionId: string; amount: number; method: PaymentMethod; reference?: string; recordedById?: string }) {
  const { feeId, institutionId, amount, method, reference, recordedById } = options;
  const outcome = await db.$transaction(async (tx) => {
    await lockInstitution(tx, institutionId);
    if (reference) {
      const seen = await tx.payment.findUnique({ where: { reference } });
      if (seen) return { payment: seen, repeated: true as const };
    }
    const fee = await tx.fee.findFirst({ where: { id: feeId, institutionId }, include: { payments: { select: { amount: true } }, student: { select: { firstName: true, userId: true, guardians: { select: { guardian: { select: { userId: true } } } } } } } });
    if (!fee) throw new UserError("That fee no longer exists.");
    if (fee.status === "WAIVED") throw new UserError("This fee was waived. Nothing is due.");
    const due = minor(Number(fee.amount) - Number(fee.discount)) - fee.payments.reduce((sum, p) => sum + minor(Number(p.amount)), 0);
    if (due <= 0) throw new UserError("This fee is already paid.");
    if (minor(amount) > due) throw new UserError(`The balance is ${(due / 100).toFixed(2)}. Enter that amount or less.`, "amount");
    const year = new Date().getFullYear();
    const last = await tx.payment.findFirst({ where: { institutionId, receiptNo: { startsWith: `R-${year}-` } }, orderBy: { receiptNo: "desc" }, select: { receiptNo: true } });
    const receiptNo = `R-${year}-${String((last ? Number(last.receiptNo.slice(7)) : 0) + 1).padStart(5, "0")}`;
    const payment = await tx.payment.create({ data: { institutionId, feeId, amount, method, reference, recordedById, receiptNo } });
    await tx.fee.update({ where: { id: feeId }, data: { status: minor(amount) === due ? "PAID" : "PARTIAL" } });
    return { payment, repeated: false as const, fee };
  });
  if (!outcome.repeated) {
    const { fee, payment } = outcome;
    const institution = await db.institution.findUniqueOrThrow({ where: { id: institutionId }, select: { currency: true } });
    await notify([fee.student.userId, ...fee.student.guardians.map((g) => g.guardian.userId)], { type: "FEE", title: `Payment received for ${fee.title}`, body: `${formatMoney(amount, institution.currency)}, receipt ${payment.receiptNo}.`, href: "/fees" });
    await audit({ id: recordedById ?? null, institutionId }, "payment.recorded", "Payment", payment.id, { amount, method });
  }
  return outcome.payment;
}
