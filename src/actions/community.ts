"use server";

import { z } from "zod";
import { PortfolioItemType, RoleKey } from "@/generated/prisma/enums";
import { can } from "@/lib/permissions";
import { todayUtc } from "@/lib/utils";
import { checkbox, dateField, id, memberAction, text, UserError } from "@/server/action";
import { audit } from "@/server/audit";
import { db } from "@/server/db";
import { announcementScope } from "@/server/feeds";
import { familyUserIds, notify } from "@/server/notify";
import { ownClass, ownStudent } from "@/server/own";
import { contactScope, studentScope } from "@/server/scope";
import { deleteStoredFile, saveFile } from "@/server/storage";

// ── Messages ──
export const startConversation = memberAction({ permission: "messages.use", perMinute: 15, schema: z.object({ recipientId: id, studentId: z.string().optional(), subject: text("a subject", 120), body: text("a message", 4000) }) }, async ({ viewer, input }) => {
  const recipient = await db.user.findFirst({ where: { AND: [contactScope(viewer), { id: input.recipientId }] }, select: { id: true, name: true } });
  if (!recipient) throw new UserError("You cannot message that person.", "recipientId");
  if (input.studentId) await ownStudent(viewer, input.studentId);
  const now = new Date();
  const conversation = await db.conversation.create({
    data: {
      institutionId: viewer.institutionId, studentId: input.studentId, subject: input.subject,
      participants: { create: [{ userId: viewer.id, lastReadAt: now }, { userId: recipient.id }] }, messages: { create: { senderId: viewer.id, body: input.body } },
    },
  });
  await notify([recipient.id], { type: "MESSAGE", title: `Message from ${viewer.name}`, body: input.subject, href: `/messages/${conversation.id}` });
  return { message: `Sent to ${recipient.name}`, redirectTo: `/messages/${conversation.id}` };
});

export const sendMessage = memberAction({ permission: "messages.use", perMinute: 30, schema: z.object({ conversationId: id, body: text("a message", 4000) }) }, async ({ viewer, input }) => {
  const conversation = await db.conversation.findFirst({ where: { id: input.conversationId, participants: { some: { userId: viewer.id } } }, include: { participants: true } });
  if (!conversation) throw new UserError("You are not part of that conversation.");
  const now = new Date();
  await db.$transaction([
    db.message.create({ data: { ...input, senderId: viewer.id } }),
    db.conversation.update({ where: { id: conversation.id }, data: { updatedAt: now } }),
    db.conversationParticipant.update({ where: { conversationId_userId: { conversationId: conversation.id, userId: viewer.id } }, data: { lastReadAt: now } }),
  ]);
  await notify(conversation.participants.filter((p) => p.userId !== viewer.id).map((p) => p.userId), { type: "MESSAGE", title: `Message from ${viewer.name}`, body: conversation.subject, href: `/messages/${conversation.id}` });
  return { message: "Message sent" };
});

export const markConversationRead = memberAction({ permission: "messages.use", schema: z.object({ id }) }, async ({ viewer, input }) => {
  await db.conversationParticipant.updateMany({ where: { conversationId: input.id, userId: viewer.id }, data: { lastReadAt: new Date() } });
  await db.notification.updateMany({ where: { userId: viewer.id, href: `/messages/${input.id}`, readAt: null }, data: { readAt: new Date() } });
  return { message: "Marked as read" };
});

// ── Announcements ──
export const createAnnouncement = memberAction(
  { permission: "announcements.create", perMinute: 10, schema: z.object({ title: text("a title", 120), body: text("the announcement", 4000), audience: z.array(z.enum([RoleKey.TEACHER, RoleKey.STUDENT, RoleKey.GUARDIAN])).min(1, "Choose who should see it."), classId: z.string().optional(), important: checkbox }) },
  async ({ viewer, input }) => {
    if (input.classId) await ownClass(viewer, input.classId);
    else if (viewer.role === "TEACHER") throw new UserError("Choose one of your classes.", "classId");
    const created = await db.announcement.create({ data: { ...input, institutionId: viewer.institutionId, authorId: viewer.id } });
    let users: (string | null)[];
    if (input.classId) {
      const students = await db.student.findMany({ where: { classId: input.classId, status: "ACTIVE" }, select: { id: true } });
      const teachers = input.audience.includes("TEACHER") ? await db.teacher.findMany({ where: { OR: [{ classesLed: { some: { id: input.classId } } }, { classSubjects: { some: { classId: input.classId } } }] }, select: { userId: true } }) : [];
      users = [...(await familyUserIds(students.map((s) => s.id), { students: input.audience.includes("STUDENT"), guardians: input.audience.includes("GUARDIAN") })), ...teachers.map((t) => t.userId)];
    } else users = (await db.user.findMany({ where: { institutionId: viewer.institutionId, status: "ACTIVE", roleKey: { in: input.audience } }, select: { id: true } })).map((u) => u.id);
    const recipients = users.filter((u) => u !== viewer.id);
    await notify(recipients, { type: "ANNOUNCEMENT", title: input.title, body: input.body.slice(0, 140), href: "/announcements" });
    await audit(viewer, "announcement.created", "Announcement", created.id);
    return { message: `Published to ${new Set(recipients.filter(Boolean)).size} people` };
  },
);

export const deleteAnnouncement = memberAction({ permission: "announcements.create", schema: z.object({ id }) }, async ({ viewer, input }) => {
  const removed = await db.announcement.deleteMany({ where: { AND: [announcementScope(viewer), { id: input.id }, viewer.role === "INSTITUTION_ADMIN" ? {} : { authorId: viewer.id }] } });
  if (removed.count === 0) throw new UserError("You can only delete your own announcements.");
  await audit(viewer, "announcement.deleted", "Announcement", input.id);
  return { message: "Announcement deleted" };
});

// ── Portfolio ──
const commaList = z.string().max(400).default("").transform((v) => [...new Set(v.split(",").map((s) => s.trim()).filter(Boolean))].slice(0, 20));

export const savePortfolio = memberAction({ permission: "portfolio.edit", schema: z.object({ headline: text("a headline", 120), bio: text("a short introduction", 1000), skills: commaList }) }, async ({ viewer, input }) => {
  if (!viewer.studentId) throw new UserError("Your account is not linked to a student record.");
  await db.studentPortfolio.upsert({ where: { studentId: viewer.studentId }, update: input, create: { ...input, studentId: viewer.studentId } });
  return { message: "Portfolio saved" };
});

export const addPortfolioItem = memberAction(
  { permission: "portfolio.edit", perMinute: 20, schema: z.object({ type: z.enum(PortfolioItemType, "Choose a type."), title: text("a title", 120), description: text("a description", 1000), issuer: z.string().trim().max(100).optional(), url: z.url({ protocol: /^https$/, error: "Enter a full web address, starting with https://." }).max(300).optional(), date: dateField.refine((d) => d <= todayUtc(), "Choose a date that has passed."), file: z.instanceof(File).optional() }) },
  async ({ viewer, input: { file, ...input } }) => {
    const portfolio = await db.studentPortfolio.findUnique({ where: { studentId: viewer.studentId ?? "" } });
    if (!portfolio) throw new UserError("Write your introduction first, then add items.");
    const item = await db.portfolioItem.create({ data: { ...input, portfolioId: portfolio.id } });
    if (file) await saveFile(viewer, file, { portfolioItemId: item.id });
    return { message: `${item.title} added` };
  },
);

export const deletePortfolioItem = memberAction({ permission: "portfolio.edit", schema: z.object({ id }) }, async ({ viewer, input }) => {
  const item = await db.portfolioItem.findFirst({ where: { id: input.id, portfolio: { studentId: viewer.studentId ?? "" } }, include: { files: true } });
  if (!item) throw new UserError("That item is not in your portfolio.");
  await db.portfolioItem.delete({ where: { id: item.id } });
  await Promise.all(item.files.map((f) => deleteStoredFile(f.storageKey)));
  return { message: "Item removed" };
});

export const verifyPortfolioItem = memberAction({ permission: "portfolio.verify", schema: z.object({ id, verified: checkbox }) }, async ({ viewer, input }) => {
  const item = await db.portfolioItem.findFirst({ where: { id: input.id, portfolio: { student: studentScope(viewer) } }, include: { portfolio: true } });
  if (!item || !can(viewer.role, "portfolio.verify")) throw new UserError("That item is not in your classes.");
  await db.portfolioItem.update({ where: { id: item.id }, data: { verifiedById: input.verified ? viewer.id : null } });
  await audit(viewer, input.verified ? "portfolio.verified" : "portfolio.unverified", "PortfolioItem", item.id);
  if (input.verified) await notify(await familyUserIds([item.portfolio.studentId], { guardians: false }), { type: "SYSTEM", title: "Portfolio item verified", body: `${viewer.name} confirmed "${item.title}".`, href: "/portfolio" });
  return { message: input.verified ? "Item verified" : "Verification removed" };
});
