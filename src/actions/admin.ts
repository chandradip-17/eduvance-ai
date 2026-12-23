"use server";

import bcrypt from "bcryptjs";
import { z } from "zod";
import { UserStatus } from "@/generated/prisma/enums";
import { id, int, memberAction, text, UserError, viewerAction } from "@/server/action";
import { audit } from "@/server/audit";
import { db } from "@/server/db";
import { notify } from "@/server/notify";
import { ownClass } from "@/server/own";

const email = z.email("Enter an email like name@school.org.").max(200).transform((v) => v.toLowerCase());
const firstPassword = z.string("Enter a password.").min(10, "Use at least 10 characters.").max(72).regex(/\d/, "Include at least one number.");

// ── People ──
export const createTeacher = memberAction(
  { permission: "users.manage", schema: z.object({ name: text("a name", 100), email, password: firstPassword, designation: text("a job title", 60), department: text("a department", 60), phone: z.string().trim().max(30).optional() }) },
  async ({ viewer, input }) => {
    if (await db.user.findUnique({ where: { email: input.email } })) throw new UserError("An account with this email already exists.", "email");
    const passwordHash = await bcrypt.hash(input.password, 11);
    const teacher = await db.$transaction(async (tx) => {
      const count = await tx.teacher.count({ where: { institutionId: viewer.institutionId } });
      const user = await tx.user.create({ data: { institutionId: viewer.institutionId, name: input.name, email: input.email, passwordHash, roleKey: "TEACHER" } });
      const created = await tx.teacher.create({ data: { institutionId: viewer.institutionId, userId: user.id, employeeNo: `T-${String(count + 1).padStart(3, "0")}-${user.id.slice(-3)}`, designation: input.designation, department: input.department, phone: input.phone, joinedAt: new Date() } });
      await audit(viewer, "teacher.created", "Teacher", created.id, undefined, tx);
      return created;
    });
    return { message: `${input.name} added as ${teacher.employeeNo}` };
  },
);

export const approveUser = memberAction(
  { permission: "users.manage", schema: z.object({ id, studentId: z.string().optional(), studentIds: z.array(z.string()).default([]), relation: z.string().trim().max(40).optional(), designation: z.string().trim().max(60).optional(), department: z.string().trim().max(60).optional() }) },
  async ({ viewer, input }) => {
    const user = await db.user.findFirst({ where: { id: input.id, institutionId: viewer.institutionId, status: "PENDING" } });
    if (!user) throw new UserError("That request has already been handled.");
    await db.$transaction(async (tx) => {
      if (user.roleKey === "STUDENT") {
        if (!input.studentId) throw new UserError("Choose the student record this account belongs to.", "studentId");
        const linked = await tx.student.updateMany({ where: { id: input.studentId, institutionId: viewer.institutionId, userId: null }, data: { userId: user.id } });
        if (linked.count === 0) throw new UserError("That student record already has an account.", "studentId");
      } else if (user.roleKey === "GUARDIAN") {
        const students = await tx.student.findMany({ where: { id: { in: input.studentIds }, institutionId: viewer.institutionId }, select: { id: true } });
        if (students.length === 0) throw new UserError("Choose at least one child.", "studentIds");
        const existing = await tx.guardian.findFirst({ where: { institutionId: viewer.institutionId, email: user.email, userId: null } });
        const guardian = existing
          ? await tx.guardian.update({ where: { id: existing.id }, data: { userId: user.id } })
          : await tx.guardian.create({ data: { institutionId: viewer.institutionId, userId: user.id, name: user.name, email: user.email } });
        await tx.studentGuardian.createMany({ data: students.map((s) => ({ studentId: s.id, guardianId: guardian.id, relation: input.relation ?? "Guardian" })), skipDuplicates: true });
      } else {
        if (!input.designation || !input.department) throw new UserError("Enter a job title and department.", input.designation ? "department" : "designation");
        await tx.teacher.create({ data: { institutionId: viewer.institutionId, userId: user.id, employeeNo: `T-${user.id.slice(-6)}`, designation: input.designation, department: input.department, joinedAt: new Date() } });
      }
      await tx.user.update({ where: { id: user.id }, data: { status: "ACTIVE" } });
      await audit(viewer, "account.approved", "User", user.id, { role: user.roleKey }, tx);
    });
    return { message: `${user.name} can now sign in` };
  },
);

export const rejectUser = memberAction({ permission: "users.manage", schema: z.object({ id }) }, async ({ viewer, input }) => {
  const removed = await db.user.deleteMany({ where: { id: input.id, institutionId: viewer.institutionId, status: "PENDING" } });
  if (removed.count === 0) throw new UserError("That request has already been handled.");
  await audit(viewer, "account.rejected", "User", input.id);
  return { message: "Request removed" };
});

export const setUserStatus = memberAction({ permission: "users.manage", schema: z.object({ id, status: z.enum([UserStatus.ACTIVE, UserStatus.SUSPENDED]) }) }, async ({ viewer, input }) => {
  if (input.id === viewer.id) throw new UserError("You cannot suspend your own account.");
  const user = await db.user.findFirst({ where: { id: input.id, institutionId: viewer.institutionId, status: { not: "PENDING" } } });
  if (!user) throw new UserError("That account no longer exists.");
  await db.user.update({ where: { id: user.id }, data: { status: input.status, sessionVersion: { increment: 1 } } });
  await audit(viewer, input.status === "ACTIVE" ? "account.reactivated" : "account.suspended", "User", user.id);
  return { message: input.status === "ACTIVE" ? `${user.name} can sign in again` : `${user.name} is signed out and suspended` };
});

// ── Classes, subjects and courses ──
const ClassFields = z.object({ name: text("a class name", 60), grade: int("the grade", 1, 13), section: text("a section", 10), room: z.string().trim().max(30).optional(), capacity: int("the capacity", 1, 200), classTeacherId: z.string().optional() });

async function checkTeacher(institutionId: string, teacherId?: string) {
  if (teacherId && !(await db.teacher.findFirst({ where: { id: teacherId, institutionId } }))) throw new UserError("That teacher does not work at this school.");
}

export const saveClass = memberAction({ permission: "academics.manage", schema: ClassFields.extend({ id: z.string().optional() }) }, async ({ viewer, input: { id: classId, ...input } }) => {
  await checkTeacher(viewer.institutionId, input.classTeacherId);
  if (classId) {
    await ownClass(viewer, classId);
    await db.class.update({ where: { id: classId }, data: { ...input, room: input.room ?? null, classTeacherId: input.classTeacherId ?? null } });
  } else await db.class.create({ data: { ...input, institutionId: viewer.institutionId } });
  await audit(viewer, classId ? "class.updated" : "class.created", "Class", classId, { name: input.name });
  return { message: `${input.name} saved` };
});

export const deleteClass = memberAction({ permission: "academics.manage", schema: z.object({ id }) }, async ({ viewer, input }) => {
  const cls = await ownClass(viewer, input.id);
  const [students, papers, assignments] = await Promise.all([
    db.student.count({ where: { classId: cls.id } }), db.examPaper.count({ where: { classSubject: { classId: cls.id } } }), db.assignment.count({ where: { classSubject: { classId: cls.id } } }),
  ]);
  if (students + papers + assignments > 0) throw new UserError(`${cls.name} still has students, exams or assignments. Move them first.`);
  await db.class.delete({ where: { id: cls.id } });
  await audit(viewer, "class.deleted", "Class", cls.id, { name: cls.name });
  return { message: `${cls.name} deleted` };
});

export const saveCourse = memberAction({ permission: "academics.manage", schema: z.object({ code: text("a code", 12).transform((v) => v.toUpperCase()), name: text("a name", 80), description: z.string().trim().max(300).optional() }) }, async ({ viewer, input }) => {
  const course = await db.course.create({ data: { ...input, institutionId: viewer.institutionId } });
  await audit(viewer, "course.created", "Course", course.id);
  return { message: `${input.name} added` };
});

export const saveSubject = memberAction({ permission: "academics.manage", schema: z.object({ code: text("a code", 12).transform((v) => v.toUpperCase()), name: text("a name", 80), courseId: z.string().optional() }) }, async ({ viewer, input }) => {
  if (input.courseId && !(await db.course.findFirst({ where: { id: input.courseId, institutionId: viewer.institutionId } }))) throw new UserError("That course does not exist.", "courseId");
  const subject = await db.subject.create({ data: { ...input, institutionId: viewer.institutionId } });
  await audit(viewer, "subject.created", "Subject", subject.id);
  return { message: `${input.name} added` };
});

export const assignSubject = memberAction({ permission: "academics.manage", schema: z.object({ classId: id, subjectId: id, teacherId: z.string().optional() }) }, async ({ viewer, input }) => {
  await ownClass(viewer, input.classId);
  await checkTeacher(viewer.institutionId, input.teacherId);
  if (!(await db.subject.findFirst({ where: { id: input.subjectId, institutionId: viewer.institutionId } }))) throw new UserError("That subject does not exist.", "subjectId");
  const link = await db.classSubject.upsert({
    where: { classId_subjectId: { classId: input.classId, subjectId: input.subjectId } },
    update: { teacherId: input.teacherId ?? null }, create: { ...input, institutionId: viewer.institutionId },
  });
  await audit(viewer, "class_subject.saved", "ClassSubject", link.id, { teacherId: input.teacherId ?? null });
  return { message: "Teaching assignment saved" };
});

// ── Platform (super administrator) ──
export const createInstitution = viewerAction(
  {
    permission: "platform.manage",
    schema: z.object({
      name: text("a name", 120), code: text("a school code", 20).transform((v) => v.toUpperCase()).refine((v) => /^[A-Z0-9]+$/.test(v), "Use letters and numbers only."),
      type: text("a type", 40), city: text("a city", 60), country: text("a country", 60),
      currency: z.string("Enter a currency.").trim().toUpperCase().refine((v) => Intl.supportedValuesOf("currency").includes(v), "Use a three-letter code such as USD or INR."),
      academicYear: z.string("Enter the academic year.").regex(/^\d{4}-\d{2}$/, "Use a format like 2026-27."),
      adminName: text("the administrator's name", 100), adminEmail: email, adminPassword: firstPassword,
    }),
  },
  async ({ viewer, input }) => {
    const { adminName, adminEmail, adminPassword, ...institution } = input;
    if (await db.institution.findUnique({ where: { code: input.code } })) throw new UserError("Another school uses this code.", "code");
    if (await db.user.findUnique({ where: { email: adminEmail } })) throw new UserError("An account with this email already exists.", "adminEmail");
    const passwordHash = await bcrypt.hash(adminPassword, 11);
    const created = await db.institution.create({ data: { ...institution, users: { create: { name: adminName, email: adminEmail, passwordHash, roleKey: "INSTITUTION_ADMIN" } } }, include: { users: true } });
    await audit(viewer, "institution.created", "Institution", created.id, { code: created.code });
    await notify([created.users[0].id], { type: "SYSTEM", title: `Welcome to EDUVANCE AI`, body: "Start by adding classes, subjects and teachers.", href: "/academics" });
    return { message: `${created.name} is ready` };
  },
);

export const setInstitutionStatus = viewerAction({ permission: "platform.manage", schema: z.object({ id, status: z.enum(["ACTIVE", "SUSPENDED"]) }) }, async ({ viewer, input }) => {
  const institution = await db.institution.update({ where: { id: input.id }, data: { status: input.status } });
  await audit(viewer, input.status === "ACTIVE" ? "institution.reactivated" : "institution.suspended", "Institution", institution.id);
  return { message: input.status === "ACTIVE" ? `${institution.name} is active again` : `${institution.name} is suspended. Its members are signed out.` };
});
