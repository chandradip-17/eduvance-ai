import { beforeAll, describe, expect, it } from "vitest";
import { createPlan, deleteChat, institutionBrief, supportIdeas, toggleTask } from "@/actions/ai";
import { saveClass } from "@/actions/admin";
import { savePortfolio, sendMessage, startConversation } from "@/actions/community";
import { applyScholarship, createFeeStructure, payFee, recordPayment, remindOverdue } from "@/actions/finance";
import { createStudent, importStudents } from "@/actions/students";
import { addPaper, addSlot, createAssignment, createExam, gradeSubmission, saveMarks, saveRegister, setExamStatus, submitAssignment } from "@/actions/teaching";
import { addDays, dayKey, todayUtc } from "@/lib/utils";
import { db } from "@/server/db";
import { settleFee } from "@/server/payments";
import { hitLimit } from "@/server/rate-limit";
import { reportCard } from "@/server/report-card";
import { ADMIN, as, PARENT, run, STUDENT, TEACHER, viewerOf } from "./helpers";

let institutionId: string, studentId: string, classId: string, mathsId: string;
beforeAll(async () => {
  const v = await viewerOf(STUDENT);
  [institutionId, studentId, classId] = [v.institutionId, v.studentId ?? "", v.classId ?? ""];
  mathsId = (await db.classSubject.findFirstOrThrow({ where: { classId, subject: { code: "MATH" } } })).id;
});
const future = (d: number) => dayKey(addDays(todayUtc(), d));

describe("student registration", () => {
  it("gives unique numbers even when two people register at once", async () => {
    await as(ADMIN);
    const base = { dateOfBirth: "2011-03-04" };
    const results = await Promise.all(["Ada", "Ben", "Cyd", "Dov", "Eli"].map((firstName) => run(createStudent, { ...base, firstName, lastName: "Parallel" })));
    expect(results.map((r) => r.ok)).toEqual([true, true, true, true, true]);
    const numbers = (await db.student.findMany({ where: { lastName: "Parallel" } })).map((s) => s.studentNo);
    expect(new Set(numbers).size).toBe(5);
  });
  it("explains what is wrong, field by field", async () => {
    await as(ADMIN);
    const r = await run(createStudent, { firstName: "", lastName: "X", dateOfBirth: "2999-01-01", email: "nope" });
    expect(Object.keys(r.fieldErrors ?? {}).sort()).toEqual(["dateOfBirth", "email", "firstName"]);
  });
  it("imports good rows and reports the rest", async () => {
    await as(ADMIN);
    const csv = "firstName,lastName,dateOfBirth,class\nIna,Import,2011-01-01,Grade 9-A\nIna,Import,2011-01-01,\nBad,Date,01/02/2011,\nNo,Class,2011-01-01,Grade 99";
    const r = await run(importStudents, { file: new File([csv], "s.csv") });
    expect(r.message).toContain("1 students imported, 3 rows skipped");
    expect(r.details).toHaveLength(3);
  });
  it("refuses to overfill a class", async () => {
    await as(ADMIN);
    const teacher = await db.teacher.findFirstOrThrow({ where: { institutionId } });
    await run(saveClass, { name: "Tiny", grade: "8", section: "Z", room: "1", capacity: "1", classTeacherId: teacher.id });
    const tiny = await db.class.findFirstOrThrow({ where: { institutionId, name: "Tiny" } });
    expect((await run(createStudent, { firstName: "One", lastName: "Tiny", dateOfBirth: "2012-01-01", classId: tiny.id })).ok).toBe(true);
    expect(await run(createStudent, { firstName: "Two", lastName: "Tiny", dateOfBirth: "2012-01-01", classId: tiny.id })).toMatchObject({ ok: false, message: expect.stringContaining("full") });
  });
});

describe("attendance", () => {
  const marks = async (status: string) => Object.fromEntries((await db.student.findMany({ where: { classId, status: "ACTIVE" } })).map((s) => [`status:${s.id}`, s.id === studentId ? status : "PRESENT"]));
  it("saves a register, tells the guardian once, and can be corrected", async () => {
    await as(TEACHER);
    const parent = await viewerOf(PARENT);
    const count = () => db.notification.count({ where: { userId: parent.id, type: "ATTENDANCE", title: { contains: "marked absent" } } });
    const data = { classId, session: "DAILY", date: dayKey(todayUtc()) };
    await run(saveRegister, { ...data, ...(await marks("PRESENT")) });
    const before = await count();
    expect(await run(saveRegister, { ...data, ...(await marks("ABSENT")) })).toMatchObject({ ok: true });
    await run(saveRegister, { ...data, ...(await marks("ABSENT")) });
    expect(await count()).toBe(before + 1);
    await run(saveRegister, { ...data, ...(await marks("PRESENT")) });
    expect(await db.attendance.findFirst({ where: { studentId, date: todayUtc(), sessionKey: "DAILY" } })).toMatchObject({ status: "PRESENT" });
  });
  it("refuses the future, other teachers' classes and half-filled registers", async () => {
    await as(TEACHER);
    expect((await run(saveRegister, { classId, session: "DAILY", date: future(1), ...(await marks("PRESENT")) })).message).toMatch(/future/);
    expect((await run(saveRegister, { classId, session: "DAILY", date: future(0) })).message).toMatch(/before saving/);
    const other = await db.class.findFirstOrThrow({ where: { institutionId, name: "Grade 9-A" } });
    expect((await run(saveRegister, { classId: other.id, session: "DAILY", date: future(0) })).message).toMatch(/class teacher/);
  });
});

describe("exams", () => {
  it("runs from draft to a published report card, and hides marks until then", async () => {
    await as(ADMIN);
    await run(createExam, { name: "Workflow exam", type: "MIDTERM", term: "Term 9", startDate: future(1), endDate: future(5) });
    const exam = await db.examination.findFirstOrThrow({ where: { name: "Workflow exam" } });
    const paper = { examinationId: exam.id, classSubjectId: mathsId, date: future(2), start: "14:00", durationMin: "60", room: "Hall Z", maxMarks: "50", passMarks: "20" };
    expect(await run(addPaper, paper)).toMatchObject({ ok: true });
    const physics = await db.classSubject.findFirstOrThrow({ where: { classId, subject: { code: "PHYS" } } });
    expect((await run(addPaper, { ...paper, classSubjectId: physics.id })).ok).toBe(false); // same class, same time
    expect((await run(setExamStatus, { id: exam.id, status: "PUBLISHED" })).ok).toBe(false); // cannot skip steps
    await run(setExamStatus, { id: exam.id, status: "SCHEDULED" });
    await run(setExamStatus, { id: exam.id, status: "MARKING" });
    const { id: paperId } = await db.examPaper.findFirstOrThrow({ where: { examinationId: exam.id } });
    const pupils = await db.student.findMany({ where: { classId, status: "ACTIVE" } });
    await as(TEACHER);
    expect((await run(saveMarks, { paperId, [`marks:${studentId}`]: "51" })).ok).toBe(false);
    expect(await run(saveMarks, { paperId, [`marks:${studentId}`]: "45" })).toMatchObject({ ok: true });
    await as(ADMIN);
    expect((await run(setExamStatus, { id: exam.id, status: "PUBLISHED" })).message).toMatch(/mark/i); // marks missing
    const has = async () => (await reportCard(await viewerOf(PARENT), studentId))?.exams.find((e) => e.id === exam.id);
    expect(await has()).toBeUndefined();
    await as(TEACHER);
    await run(saveMarks, { paperId, ...Object.fromEntries(pupils.map((p, i) => (p.id === studentId ? [`marks:${p.id}`, "45"] : i === 3 ? [`absent:${p.id}`, "on"] : [`marks:${p.id}`, "30"]))) });
    await as(ADMIN);
    expect(await run(setExamStatus, { id: exam.id, status: "PUBLISHED" })).toMatchObject({ ok: true });
    expect((await has())?.summary).toMatchObject({ percent: 90, grade: "A+" });
    await as(TEACHER);
    expect((await run(saveMarks, { paperId, [`marks:${studentId}`]: "10" })).ok).toBe(false); // locked once published
  });
});

describe("assignments", () => {
  it("goes from set to graded, and only the right people can touch it", async () => {
    await as(TEACHER);
    expect(await run(createAssignment, { classSubjectId: mathsId, title: "Workflow task", topic: "Probability", instructions: "Do it.", dueAt: `${future(3)}T16:00`, maxPoints: "10" })).toMatchObject({ ok: true });
    const physics = await db.classSubject.findFirstOrThrow({ where: { classId, subject: { code: "PHYS" } } });
    expect((await run(createAssignment, { classSubjectId: physics.id, title: "Not mine", topic: "x", instructions: "x", dueAt: `${future(3)}T16:00`, maxPoints: "10" })).ok).toBe(false);
    const { id } = await db.assignment.findFirstOrThrow({ where: { title: "Workflow task" } });
    await as(STUDENT);
    expect((await run(submitAssignment, { assignmentId: id })).ok).toBe(false);
    expect((await run(submitAssignment, { assignmentId: id, content: "x", file: new File(["<html>"], "a.pdf") })).ok).toBe(false);
    expect(await run(submitAssignment, { assignmentId: id, content: "My answer" })).toMatchObject({ ok: true });
    const sub = await db.submission.findFirstOrThrow({ where: { assignmentId: id } });
    expect((await run(gradeSubmission, { id: sub.id, points: "10" })).ok).toBe(false);
    await as("leila.haddad@northfield.example");
    expect((await run(gradeSubmission, { id: sub.id, points: "10" })).ok).toBe(false);
    await as(TEACHER);
    expect((await run(gradeSubmission, { id: sub.id, points: "11" })).ok).toBe(false);
    expect(await run(gradeSubmission, { id: sub.id, points: "8.5", feedback: "Good" })).toMatchObject({ ok: true });
    expect(Number((await db.submission.findUniqueOrThrow({ where: { id: sub.id } })).points)).toBe(8.5);
    await as(STUDENT);
    expect((await run(submitAssignment, { assignmentId: id, content: "Changed" })).ok).toBe(false);
  });
});

describe("fees", () => {
  it("bills, takes part payments, never overpays, and closes at zero", async () => {
    await as(ADMIN);
    expect(await run(createFeeStructure, { name: "Workflow fee", category: "ACTIVITY", amount: "100.10", dueDate: future(10), grade: "10", bill: "on" })).toMatchObject({ ok: true });
    const fee = await db.fee.findFirstOrThrow({ where: { studentId, title: "Workflow fee" } });
    await as(PARENT);
    expect((await run(payFee, { feeId: fee.id, amount: "100.11" })).ok).toBe(false);
    expect((await run(payFee, { feeId: fee.id, amount: "-5" })).ok).toBe(false);
    expect((await run(payFee, { feeId: fee.id, amount: "50.05" })).message).toMatch(/No real money moved/);
    await as(ADMIN);
    expect(await run(recordPayment, { feeId: fee.id, amount: "50.05", method: "CASH" })).toMatchObject({ ok: true });
    expect(await db.fee.findUnique({ where: { id: fee.id } })).toMatchObject({ status: "PAID" });
    expect((await run(recordPayment, { feeId: fee.id, amount: "1", method: "CASH" })).ok).toBe(false);
  });
  it("cannot be paid twice by two clicks at once", async () => {
    const fee = await db.fee.create({ data: { institutionId, studentId, title: "Race", amount: 40, dueDate: todayUtc() } });
    await as(PARENT);
    const results = await Promise.all([1, 2, 3].map(() => run(payFee, { feeId: fee.id, amount: "40" })));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await db.payment.count({ where: { feeId: fee.id } })).toBe(1);
  });
  it("records a repeated provider callback once", async () => {
    const fee = await db.fee.create({ data: { institutionId, studentId, title: "Callback", amount: 40, dueDate: todayUtc() } });
    const call = () => settleFee({ feeId: fee.id, institutionId, amount: 20, method: "STRIPE_TEST", reference: "cs_test_workflow" });
    expect((await call()).id).toBe((await call()).id);
    expect(await db.payment.count({ where: { feeId: fee.id } })).toBe(1);
  });
  it("blocks a guardian from paying another family's fee, and reminds overdue families", async () => {
    const other = await db.fee.findFirstOrThrow({ where: { institutionId, studentId: { notIn: (await viewerOf(PARENT)).childIds }, status: "PENDING" } });
    await as(PARENT);
    expect((await run(payFee, { feeId: other.id, amount: "1" })).ok).toBe(false);
    await as(ADMIN);
    expect((await run(remindOverdue, {})).message).toMatch(/Reminder sent to \d+/);
  });
});

describe("timetable, messages and scholarships", () => {
  it("refuses a clashing lesson and says why", async () => {
    await as(ADMIN);
    const slot = await db.timetableSlot.findFirstOrThrow({ where: { classSubjectId: mathsId } });
    const time = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    const r = await run(addSlot, { classSubjectId: mathsId, dayOfWeek: String(slot.dayOfWeek), start: time(slot.startMinute), end: time(slot.endMinute), room: "X9" });
    expect(r.ok).toBe(false);
    expect(r.message.length).toBeGreaterThan(20);
  });
  it("lets a parent write to a teacher, not to another parent, and keeps outsiders out of the thread", async () => {
    await as(PARENT);
    const teacher = await viewerOf(TEACHER);
    const stranger = await viewerOf("suresh.nair@northfield.example");
    expect((await run(startConversation, { recipientId: stranger.id, subject: "Hi", body: "Hi" })).ok).toBe(false);
    expect(await run(startConversation, { recipientId: teacher.id, studentId, subject: "Workflow chat", body: "Hello" })).toMatchObject({ ok: true });
    const { id: conversationId } = await db.conversation.findFirstOrThrow({ where: { subject: "Workflow chat" } });
    await as("suresh.nair@northfield.example");
    expect((await run(sendMessage, { conversationId, body: "Let me in" })).ok).toBe(false);
    await as(TEACHER);
    expect(await run(sendMessage, { conversationId, body: "Hello back" })).toMatchObject({ ok: true });
  });
  it("checks scholarship rules on the server", async () => {
    const strict = await db.scholarship.create({ data: { institutionId, name: "Impossible", provider: "Test", description: "x", amount: 1, deadline: addDays(todayUtc(), 5), minAverage: 100, grades: [] } });
    await as(STUDENT);
    expect((await run(applyScholarship, { scholarshipId: strict.id, statement: "I would like this very much, please consider me." })).message).toMatch(/does not meet/);
  });
  it("saves a portfolio", async () => {
    await as(STUDENT);
    expect(await run(savePortfolio, { headline: "H", bio: "B", skills: "Python, chess, python" })).toMatchObject({ ok: true });
  });
});

describe("AI features without a provider", () => {
  it("builds, ticks and adapts a study plan, keeping one active plan", async () => {
    await as(STUDENT);
    expect(await run(createPlan, { goal: "Do better", hoursPerWeek: "3", weeks: "2" })).toMatchObject({ ok: true });
    const plan = await db.learningPlan.findFirstOrThrow({ where: { studentId, status: "ACTIVE" }, include: { tasks: true } });
    expect(plan.provider).toBe("rules");
    expect((await run(toggleTask, { id: plan.tasks[0].id })).ok).toBe(true);
    expect((await db.learningPlanTask.findUniqueOrThrow({ where: { id: plan.tasks[0].id } })).doneAt).not.toBeNull();
    await run(createPlan, { goal: "Do better still", hoursPerWeek: "2", weeks: "1" });
    expect(await db.learningPlan.count({ where: { studentId, status: "ACTIVE" } })).toBe(1);
  });
  it("labels rule-based suggestions as such", async () => {
    await as(TEACHER);
    expect(await run(supportIdeas, { studentId })).toMatchObject({ ok: true, message: "rules" });
    await as(ADMIN);
    const r = await run(institutionBrief, {});
    expect(r).toMatchObject({ ok: true, message: "rules" });
    expect(r.details?.length).toBeGreaterThan(0);
  });
  it("keeps chats private to their owner", async () => {
    const chat = await db.aIConversation.create({ data: { userId: (await viewerOf(STUDENT)).id, title: "Mine" } });
    await as(TEACHER);
    await run(deleteChat, { id: chat.id });
    expect(await db.aIConversation.count({ where: { id: chat.id } })).toBe(1);
  });
});

describe("rate limit", () => {
  it("counts atomically under parallel load", async () => {
    const hits = await Promise.all(Array.from({ length: 20 }, () => hitLimit("test:parallel", 12, 60)));
    expect(hits.filter(Boolean)).toHaveLength(8);
  });
});
