"use server";

import { z } from "zod";
import { FeeCategory } from "@/generated/prisma/enums";
import { demoMode } from "@/lib/demo";
import { checkRules } from "@/lib/scholarships";
import { formatDate, formatMoney, todayUtc } from "@/lib/utils";
import { dateField, checkbox, id, int, memberAction, money, text, UserError } from "@/server/action";
import { audit } from "@/server/audit";
import { db } from "@/server/db";
import { learnerFacts } from "@/server/learners";
import { familyUserIds, notify } from "@/server/notify";
import { lockInstitution } from "@/server/own";
import { settleFee, stripe } from "@/server/payments";
import { studentScope } from "@/server/scope";

export const createFeeStructure = memberAction(
  { permission: "fees.manage", schema: z.object({ name: text("a name", 80), category: z.enum(FeeCategory, "Choose a category."), grade: int("the grade", 1, 13).optional(), amount: money, dueDate: dateField, bill: checkbox }) },
  async ({ viewer, input: { bill, ...input } }) => {
    const students = bill ? await db.student.findMany({ where: { institutionId: viewer.institutionId, status: "ACTIVE", ...(input.grade ? { class: { grade: input.grade } } : {}) }, select: { id: true } }) : [];
    await db.$transaction(async (tx) => {
      const structure = await tx.feeStructure.create({ data: { ...input, institutionId: viewer.institutionId, academicYear: viewer.institution.academicYear } });
      await tx.fee.createMany({ data: students.map((s) => ({ institutionId: viewer.institutionId, studentId: s.id, feeStructureId: structure.id, title: input.name, amount: input.amount, dueDate: input.dueDate })) });
      await audit(viewer, "fee_structure.created", "FeeStructure", structure.id, { billed: students.length }, tx);
    });
    if (students.length > 0) {
      await notify(await familyUserIds(students.map((s) => s.id), { students: false }), { type: "FEE", title: `New fee: ${input.name}`, body: `${formatMoney(input.amount, viewer.institution.currency)}, due ${formatDate(input.dueDate)}.`, href: "/fees" });
    }
    return { message: bill ? `${input.name} billed to ${students.length} students` : `${input.name} saved` };
  },
);

export const billStructure = memberAction({ permission: "fees.manage", schema: z.object({ id }) }, async ({ viewer, input }) => {
  const structure = await db.feeStructure.findFirst({ where: { id: input.id, institutionId: viewer.institutionId } });
  if (!structure) throw new UserError("That fee structure no longer exists.");
  const students = await db.student.findMany({ where: { institutionId: viewer.institutionId, status: "ACTIVE", ...(structure.grade ? { class: { grade: structure.grade } } : {}), fees: { none: { feeStructureId: structure.id } } }, select: { id: true } });
  if (students.length === 0) throw new UserError("Every matching student already has this fee.");
  await db.fee.createMany({ data: students.map((s) => ({ institutionId: viewer.institutionId, studentId: s.id, feeStructureId: structure.id, title: structure.name, amount: structure.amount, dueDate: structure.dueDate })), skipDuplicates: true });
  await audit(viewer, "fee_structure.billed", "FeeStructure", structure.id, { billed: students.length });
  return { message: `Billed to ${students.length} more students` };
});

export const recordPayment = memberAction({ permission: "fees.manage", schema: z.object({ feeId: id, amount: money, method: z.enum(["CASH", "BANK_TRANSFER"], "Choose how it was paid.") }) }, async ({ viewer, input }) => {
  const payment = await settleFee({ ...input, institutionId: viewer.institutionId, recordedById: viewer.id });
  return { message: `Payment recorded, receipt ${payment.receiptNo}` };
});

export const adjustFee = memberAction({ permission: "fees.manage", schema: z.object({ id, discount: z.coerce.number("Enter an amount.").min(0, "Use 0 or more.").multipleOf(0.01, "Use at most two decimals.") }) }, async ({ viewer, input }) => {
  await db.$transaction(async (tx) => {
    await lockInstitution(tx, viewer.institutionId);
    const fee = await tx.fee.findFirst({ where: { id: input.id, institutionId: viewer.institutionId }, include: { payments: true } });
    if (!fee || fee.status === "WAIVED") throw new UserError("That fee cannot be changed.");
    const paid = fee.payments.reduce((sum, p) => sum + Number(p.amount), 0);
    const room = Number(fee.amount) - paid;
    if (input.discount > room) throw new UserError(`The discount can be at most ${room.toFixed(2)}.`, "discount");
    const left = Math.round((room - input.discount) * 100);
    await tx.fee.update({ where: { id: fee.id }, data: { discount: input.discount, status: left === 0 ? (paid > 0 ? "PAID" : "WAIVED") : paid > 0 ? "PARTIAL" : "PENDING" } });
    await audit(viewer, "fee.discounted", "Fee", fee.id, { discount: input.discount }, tx);
  });
  return { message: "Discount saved" };
});

export const remindOverdue = memberAction({ permission: "fees.manage", perMinute: 5, schema: z.object({}) }, async ({ viewer }) => {
  const overdue = await db.fee.findMany({ where: { institutionId: viewer.institutionId, status: { in: ["PENDING", "PARTIAL"] }, dueDate: { lt: todayUtc() } }, select: { studentId: true } });
  if (overdue.length === 0) throw new UserError("No fees are overdue.");
  const users = await familyUserIds([...new Set(overdue.map((f) => f.studentId))], { students: false });
  const reached = new Set(users.filter(Boolean)).size;
  await notify(users, { type: "FEE", title: "A school fee is past its due date", body: "Open Fees to see the balance. If this month is difficult, message the office about instalments.", href: "/fees" });
  await audit(viewer, "fee.reminders_sent", "Fee", undefined, { guardians: reached });
  return { message: `Reminder sent to ${reached} guardians with an account` };
});

/** Pays with the labelled demo sandbox, or opens Stripe's hosted test checkout when a test key is set. */
export const payFee = memberAction({ permission: "fees.pay", perMinute: 10, schema: z.object({ feeId: id, amount: money }) }, async ({ viewer, input }) => {
  const fee = await db.fee.findFirst({ where: { id: input.feeId, student: studentScope(viewer) }, include: { payments: { select: { amount: true } } } });
  if (!fee) throw new UserError("That fee is not linked to your children.");
  const due = Number(fee.amount) - Number(fee.discount) - fee.payments.reduce((sum, p) => sum + Number(p.amount), 0);
  if (fee.status === "WAIVED" || due <= 0) throw new UserError("Nothing is due on this fee.");
  if (input.amount > due + 0.001) throw new UserError(`The balance is ${due.toFixed(2)}. Enter that amount or less.`, "amount");
  const provider = stripe();
  if (provider) {
    const origin = process.env.APP_URL ?? "http://localhost:3000";
    const session = await provider.checkout.sessions.create({
      mode: "payment",
      line_items: [{ quantity: 1, price_data: { currency: viewer.institution.currency.toLowerCase(), unit_amount: Math.round(input.amount * 100), product_data: { name: fee.title } } }],
      metadata: { feeId: fee.id, institutionId: viewer.institutionId, userId: viewer.id },
      success_url: `${origin}/api/payments/return?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/fees?payment=cancelled`,
    });
    if (!session.url) throw new Error("Stripe returned no checkout address");
    return { message: "Opening the test checkout", redirectTo: session.url };
  }
  if (!demoMode()) throw new UserError("Online payment is not set up. Pay at the school office.");
  const payment = await settleFee({ feeId: fee.id, institutionId: viewer.institutionId, amount: input.amount, method: "DEMO_SANDBOX", recordedById: viewer.id });
  return { message: `Demo payment recorded, receipt ${payment.receiptNo}. No real money moved.` };
});

// ── Scholarships ──
export const createScholarship = memberAction(
  { permission: "scholarships.manage", schema: z.object({ name: text("a name", 100), provider: text("who funds it", 100), description: text("a description", 600), amount: money, deadline: dateField.refine((d) => d >= todayUtc(), "Choose a deadline in the future."), minAverage: int("the average", 0, 100).optional(), minAttendance: int("the attendance", 0, 100).optional(), maxIncomeBand: int("the income band", 1, 5).optional(), grades: z.array(z.coerce.number().int().min(1).max(13)).default([]) }) },
  async ({ viewer, input }) => {
    const created = await db.scholarship.create({ data: { ...input, institutionId: viewer.institutionId } });
    await audit(viewer, "scholarship.created", "Scholarship", created.id);
    return { message: `${created.name} published` };
  },
);

export const applyScholarship = memberAction({ permission: "scholarships.apply", schema: z.object({ scholarshipId: id, statement: text("a short statement", 2000).refine((v) => v.length >= 40, "Write at least a couple of sentences.") }) }, async ({ viewer, input }) => {
  if (!viewer.studentId) throw new UserError("Your account is not linked to a student record.");
  const scholarship = await db.scholarship.findFirst({ where: { id: input.scholarshipId, institutionId: viewer.institutionId } });
  if (!scholarship) throw new UserError("That scholarship no longer exists.");
  if (scholarship.deadline < todayUtc()) throw new UserError("The deadline has passed.");
  const facts = (await learnerFacts([viewer.studentId])).get(viewer.studentId);
  if (!facts || checkRules(scholarship, facts).outcome === "no") throw new UserError("Your record does not meet every rule yet. See the checks on the card.");
  await db.scholarshipApplication.create({ data: { ...input, studentId: viewer.studentId } });
  const admins = await db.user.findMany({ where: { institutionId: viewer.institutionId, roleKey: "INSTITUTION_ADMIN" }, select: { id: true } });
  await notify(admins.map((a) => a.id), { type: "SYSTEM", title: `Scholarship application from ${viewer.name}`, body: scholarship.name, href: "/scholarships?view=applications" });
  return { message: "Application sent. The school decides who receives it." };
});

export const decideApplication = memberAction({ permission: "scholarships.manage", schema: z.object({ id, decision: z.enum(["AWARDED", "DECLINED"], "Choose a decision."), credit: checkbox }) }, async ({ viewer, input }) => {
  let credited = 0;
  const application = await db.$transaction(async (tx) => {
    await lockInstitution(tx, viewer.institutionId);
    const found = await tx.scholarshipApplication.findFirst({ where: { id: input.id, scholarship: { institutionId: viewer.institutionId }, status: "SUBMITTED" }, include: { scholarship: true } });
    if (!found) throw new UserError("That application has already been decided.");
    await tx.scholarshipApplication.update({ where: { id: found.id }, data: { status: input.decision, decidedAt: new Date() } });
    if (input.decision === "AWARDED" && input.credit) {
      let left = Math.round(Number(found.scholarship.amount) * 100);
      const fees = await tx.fee.findMany({ where: { studentId: found.studentId, status: { in: ["PENDING", "PARTIAL"] } }, include: { payments: true }, orderBy: { dueDate: "asc" } });
      for (const fee of fees) {
        if (left <= 0) break;
        const paid = fee.payments.reduce((sum, p) => sum + Math.round(Number(p.amount) * 100), 0);
        const due = Math.round((Number(fee.amount) - Number(fee.discount)) * 100) - paid;
        const use = Math.min(left, due);
        left -= use;
        credited += use;
        await tx.fee.update({ where: { id: fee.id }, data: { discount: Number(fee.discount) + use / 100, status: use === due ? (paid > 0 ? "PAID" : "WAIVED") : fee.status } });
      }
    }
    await audit(viewer, `scholarship.${input.decision.toLowerCase()}`, "ScholarshipApplication", found.id, { credited: credited / 100 }, tx);
    return found;
  });
  await notify(await familyUserIds([application.studentId]), {
    type: "SYSTEM", title: input.decision === "AWARDED" ? `Scholarship awarded: ${application.scholarship.name}` : `Decision on ${application.scholarship.name}`,
    body: input.decision === "AWARDED" ? "The school office will confirm the next steps." : "This application was not selected. Other scholarships may still be open.", href: "/scholarships",
  });
  return { message: input.decision === "AWARDED" ? `Awarded${credited > 0 ? `, ${formatMoney(credited / 100, viewer.institution.currency)} credited to open fees` : ""}` : "Application declined" };
});
