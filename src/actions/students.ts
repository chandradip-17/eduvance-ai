"use server";

import { z } from "zod";
import { FeeStatus, StudentStatus } from "@/generated/prisma/enums";
import { parseCsv } from "@/lib/csv";
import { checkbox, dateField, id, int, memberAction, text, UserError } from "@/server/action";
import { audit } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { lockInstitution, ownClass, ownStudent } from "@/server/own";
import { deleteStoredFile, saveFile } from "@/server/storage";
import type { Member } from "@/server/viewer";

const optionalEmail = z.email("Enter an email like name@school.org.").max(200).transform((v) => v.toLowerCase()).optional();
const StudentFields = z.object({
  firstName: text("a first name", 60),
  lastName: text("a last name", 60),
  dateOfBirth: dateField.refine((d) => d < new Date() && d > new Date("1940-01-01"), "Choose a real date of birth."),
  email: optionalEmail,
  phone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(200).optional(),
  classId: z.string().optional(),
  incomeBand: int("the income band", 1, 5).optional(),
});

async function nextStudentNumbers(tx: Tx, viewer: Member, count: number): Promise<string[]> {
  await lockInstitution(tx, viewer.institutionId);
  const letters = viewer.institution.name.split(/\s+/).map((w) => w[0]).join("").toUpperCase().slice(0, 4);
  const prefix = `${letters}-${viewer.institution.academicYear.slice(0, 4)}-`;
  const last = await tx.student.findFirst({ where: { institutionId: viewer.institutionId, studentNo: { startsWith: prefix } }, orderBy: { studentNo: "desc" }, select: { studentNo: true } });
  const start = last ? Number(last.studentNo.slice(prefix.length)) : 0;
  return Array.from({ length: count }, (_, i) => `${prefix}${String(start + i + 1).padStart(4, "0")}`);
}

async function placeInClass(tx: Tx, classId: string, moving: number) {
  const [cls, size, top] = await Promise.all([
    tx.class.findUniqueOrThrow({ where: { id: classId } }),
    tx.student.count({ where: { classId, status: "ACTIVE" } }),
    tx.student.aggregate({ where: { classId }, _max: { rollNo: true } }),
  ]);
  if (size + moving > cls.capacity) throw new UserError(`${cls.name} is full (${size} of ${cls.capacity} places taken).`, "classId");
  return (top._max.rollNo ?? 0) + 1;
}

export const createStudent = memberAction({ permission: "students.manage", schema: StudentFields }, async ({ viewer, input }) => {
  if (input.classId) await ownClass(viewer, input.classId);
  const student = await db.$transaction(async (tx) => {
    const [studentNo] = await nextStudentNumbers(tx, viewer, 1);
    const rollNo = input.classId ? await placeInClass(tx, input.classId, 1) : null;
    const created = await tx.student.create({ data: { ...input, institutionId: viewer.institutionId, studentNo, rollNo, admittedAt: new Date() } });
    await audit(viewer, "student.created", "Student", created.id, { studentNo }, tx);
    return created;
  });
  return { message: `${student.firstName} ${student.lastName} registered as ${student.studentNo}`, redirectTo: `/students/${student.id}` };
});

export const updateStudent = memberAction({ permission: "students.manage", schema: StudentFields.extend({ id }) }, async ({ viewer, input: { id: studentId, ...input } }) => {
  const current = await ownStudent(viewer, studentId);
  if (input.classId) await ownClass(viewer, input.classId);
  await db.$transaction(async (tx) => {
    const moved = (input.classId ?? null) !== current.classId;
    const rollNo = moved ? (input.classId ? await placeInClass(tx, input.classId, 1) : null) : current.rollNo;
    // Cleared optional fields arrive as undefined, which Prisma would ignore, so they are set to null here.
    await tx.student.update({
      where: { id: studentId },
      data: { ...input, email: input.email ?? null, phone: input.phone ?? null, address: input.address ?? null, classId: input.classId ?? null, incomeBand: input.incomeBand ?? null, rollNo },
    });
    await audit(viewer, "student.updated", "Student", studentId, { moved }, tx);
  });
  return { message: "Student record saved", redirectTo: `/students/${studentId}` };
});

export const setStudentStatus = memberAction({ permission: "students.manage", schema: z.object({ id, status: z.enum(StudentStatus, "Choose a status.") }) }, async ({ viewer, input }) => {
  const student = await ownStudent(viewer, input.id);
  await db.student.update({ where: { id: student.id }, data: { status: input.status } });
  await audit(viewer, "student.status_changed", "Student", student.id, { from: student.status, to: input.status });
  return { message: "Status updated" };
});

const ImportRow = z.object({
  firstName: text("a first name", 60), lastName: text("a last name", 60),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "dateOfBirth must look like 2011-04-30").refine((v) => !Number.isNaN(Date.parse(v)), "dateOfBirth is not a real date"),
  email: z.union([z.literal(""), z.email("email is not valid")]).default(""), phone: z.string().max(30).default(""), class: z.string().default(""),
});

export const importStudents = memberAction({ permission: "students.manage", perMinute: 10, schema: z.object({ file: z.instanceof(File, { message: "Choose a CSV file." }) }) }, async ({ viewer, input }) => {
  if (input.file.size > 1_000_000) throw new UserError("Use a CSV file under 1 MB.", "file");
  const rows = parseCsv(await input.file.text());
  if (rows.length === 0) throw new UserError("That file has no rows.", "file");
  if (rows.length > 500) throw new UserError("Import up to 500 students at a time.", "file");
  if (!("firstName" in rows[0]) || !("lastName" in rows[0]) || !("dateOfBirth" in rows[0])) throw new UserError("The first row must contain firstName, lastName and dateOfBirth.", "file");
  const [classes, existing] = await Promise.all([
    db.class.findMany({ where: { institutionId: viewer.institutionId }, include: { _count: { select: { students: { where: { status: "ACTIVE" } } } } } }),
    db.student.findMany({ where: { institutionId: viewer.institutionId }, select: { firstName: true, lastName: true, dateOfBirth: true } }),
  ]);
  const key = (f: string, l: string, d: string) => `${f}|${l}|${d}`.toLowerCase();
  const seen = new Set(existing.map((s) => key(s.firstName, s.lastName, s.dateOfBirth.toISOString().slice(0, 10))));
  const room = new Map(classes.map((c) => [c.name.toLowerCase(), { id: c.id, free: c.capacity - c._count.students }]));
  const details: string[] = [];
  const valid: { firstName: string; lastName: string; dateOfBirth: Date; email: string | null; phone: string | null; classId: string | null }[] = [];
  rows.forEach((raw, i) => {
    const line = `Row ${i + 2}`;
    const parsed = ImportRow.safeParse(raw);
    if (!parsed.success) return void details.push(`${line}: ${parsed.error.issues[0].message}`);
    const r = parsed.data;
    const k = key(r.firstName, r.lastName, r.dateOfBirth);
    if (seen.has(k)) return void details.push(`${line}: ${r.firstName} ${r.lastName} is already registered`);
    const place = r.class ? room.get(r.class.toLowerCase()) : null;
    if (r.class && !place) return void details.push(`${line}: there is no class called ${r.class}`);
    if (place && place.free <= 0) return void details.push(`${line}: ${r.class} is full`);
    if (place) place.free--;
    seen.add(k);
    valid.push({ firstName: r.firstName, lastName: r.lastName, dateOfBirth: new Date(`${r.dateOfBirth}T00:00:00Z`), email: r.email.toLowerCase() || null, phone: r.phone || null, classId: place?.id ?? null });
  });
  if (valid.length > 0) {
    await db.$transaction(async (tx) => {
      const numbers = await nextStudentNumbers(tx, viewer, valid.length);
      await tx.student.createMany({ data: valid.map((v, i) => ({ ...v, institutionId: viewer.institutionId, studentNo: numbers[i], admittedAt: new Date() })) });
      await audit(viewer, "student.imported", "Student", undefined, { imported: valid.length, skipped: details.length }, tx);
    });
  }
  return { message: `${valid.length} students imported${details.length ? `, ${details.length} rows skipped` : ""}`, details };
});

export const addGuardian = memberAction(
  { permission: "students.manage", schema: z.object({ studentId: id, name: text("the guardian's name", 100), relation: text("the relationship", 40), email: optionalEmail, phone: z.string().trim().max(30).optional(), occupation: z.string().trim().max(60).optional(), isPrimary: checkbox }) },
  async ({ viewer, input: { studentId, relation, isPrimary, ...person } }) => {
    await ownStudent(viewer, studentId);
    await db.$transaction(async (tx) => {
      // An email already on file means the same parent, so siblings share one guardian record.
      const existing = person.email ? await tx.guardian.findFirst({ where: { institutionId: viewer.institutionId, email: person.email } }) : null;
      const guardian = existing ?? (await tx.guardian.create({ data: { ...person, institutionId: viewer.institutionId } }));
      if (isPrimary) await tx.studentGuardian.updateMany({ where: { studentId }, data: { isPrimary: false } });
      await tx.studentGuardian.create({ data: { studentId, guardianId: guardian.id, relation, isPrimary } });
      await audit(viewer, "guardian.linked", "Student", studentId, { guardianId: guardian.id }, tx);
    });
    return { message: `${person.name} linked` };
  },
);

export const removeGuardian = memberAction({ permission: "students.manage", schema: z.object({ studentId: id, guardianId: id }) }, async ({ viewer, input }) => {
  await ownStudent(viewer, input.studentId);
  await db.studentGuardian.delete({ where: { studentId_guardianId: input } });
  await audit(viewer, "guardian.unlinked", "Student", input.studentId, { guardianId: input.guardianId });
  return { message: "Guardian link removed" };
});

export const enrollStudent = memberAction({ permission: "students.manage", schema: z.object({ studentId: id, courseId: id }) }, async ({ viewer, input }) => {
  await ownStudent(viewer, input.studentId);
  const course = await db.course.findFirst({ where: { id: input.courseId, institutionId: viewer.institutionId } });
  if (!course) throw new UserError("That course does not exist.", "courseId");
  const academicYear = viewer.institution.academicYear;
  await db.enrollment.upsert({
    where: { studentId_courseId_academicYear: { ...input, academicYear } },
    update: { status: "ACTIVE" }, create: { ...input, academicYear },
  });
  await audit(viewer, "enrollment.saved", "Student", input.studentId, { course: course.code });
  return { message: `Enrolled in ${course.name}` };
});

export const withdrawEnrollment = memberAction({ permission: "students.manage", schema: z.object({ id }) }, async ({ viewer, input }) => {
  const found = await db.enrollment.findFirst({ where: { id: input.id, student: { institutionId: viewer.institutionId } } });
  if (!found) throw new UserError("That enrolment no longer exists.");
  await db.enrollment.update({ where: { id: found.id }, data: { status: "WITHDRAWN" } });
  await audit(viewer, "enrollment.withdrawn", "Student", found.studentId);
  return { message: "Enrolment withdrawn" };
});

export const uploadDocument = memberAction({ permission: "students.manage", perMinute: 20, schema: z.object({ studentId: id, label: text("a document name", 80), file: z.instanceof(File, { message: "Choose a file." }) }) }, async ({ viewer, input }) => {
  await ownStudent(viewer, input.studentId);
  const asset = await saveFile(viewer, input.file, { studentId: input.studentId, label: input.label });
  await audit(viewer, "document.uploaded", "Student", input.studentId, { fileId: asset.id });
  return { message: "Document saved" };
});

export const deleteDocument = memberAction({ permission: "students.manage", schema: z.object({ id }) }, async ({ viewer, input }) => {
  const asset = await db.fileAsset.findFirst({ where: { id: input.id, institutionId: viewer.institutionId, studentId: { not: null } } });
  if (!asset) throw new UserError("That document no longer exists.");
  await db.fileAsset.delete({ where: { id: asset.id } });
  await deleteStoredFile(asset.storageKey);
  await audit(viewer, "document.deleted", "Student", asset.studentId ?? undefined, { name: asset.name });
  return { message: "Document deleted" };
});

export const addStudentFee = memberAction({ permission: "fees.manage", schema: z.object({ studentId: id, title: text("a title", 80), amount: z.coerce.number("Enter an amount.").positive("Enter an amount above zero.").max(1_000_000), dueDate: dateField }) }, async ({ viewer, input }) => {
  await ownStudent(viewer, input.studentId);
  const fee = await db.fee.create({ data: { ...input, institutionId: viewer.institutionId, status: FeeStatus.PENDING } });
  await audit(viewer, "fee.created", "Fee", fee.id);
  return { message: "Fee added" };
});
