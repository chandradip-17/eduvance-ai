"use server";

import { z } from "zod";
import { AssignmentStatus, AttendanceStatus, EventType, ExamType, InterventionStatus } from "@/generated/prisma/enums";
import { conflictsBetween, formatMinute, parseTime, type Slot } from "@/lib/timetable";
import { addDays, dayKey, daysBetween, formatDate, todayUtc } from "@/lib/utils";
import { assessStudents } from "@/server/academics";
import { checkbox, dateField, id, int, memberAction, text, timeField, UserError } from "@/server/action";
import { audit } from "@/server/audit";
import { db } from "@/server/db";
import { familyUserIds, notify } from "@/server/notify";
import { ownClass, ownClassSubject, ownStudent } from "@/server/own";
import { refreshSupport } from "@/server/refresh";
import { classSubjectScope, studentScope } from "@/server/scope";
import { saveFile } from "@/server/storage";

const optionalFile = z.instanceof(File).optional();

// ── Attendance ──
export const saveRegister = memberAction({ permission: "attendance.mark", schema: z.object({ classId: id, session: id, date: dateField }) }, async ({ viewer, input, form }) => {
  const cls = await ownClass(viewer, input.classId);
  const age = daysBetween(input.date, todayUtc());
  if (age < 0) throw new UserError("You cannot take attendance for a future date.");
  if (age > 30 && viewer.role !== "INSTITUTION_ADMIN") throw new UserError("Registers older than 30 days can only be changed by an administrator.");
  let subjectName: string | null = null;
  if (input.session === "DAILY") {
    if (viewer.role === "TEACHER" && cls.classTeacherId !== viewer.teacherId) throw new UserError(`Only the class teacher takes the daily register for ${cls.name}. You can mark your own lesson.`);
  } else {
    const link = await ownClassSubject(viewer, input.session);
    if (link.classId !== cls.id) throw new UserError("That lesson belongs to another class.");
    subjectName = link.subject.name;
  }
  const students = await db.student.findMany({ where: { classId: cls.id, status: "ACTIVE" }, select: { id: true, firstName: true, lastName: true } });
  const previous = await db.attendance.findMany({ where: { classId: cls.id, date: input.date, sessionKey: input.session }, select: { studentId: true, status: true } });
  const before = new Map(previous.map((p) => [p.studentId, p.status]));
  const rows = students.map((s) => {
    const status = z.enum(AttendanceStatus).safeParse(form.get(`status:${s.id}`));
    if (!status.success) throw new UserError(`Mark ${s.firstName} ${s.lastName} before saving.`);
    const minutes = Number(form.get(`late:${s.id}`));
    return { studentId: s.id, name: `${s.firstName} ${s.lastName}`, status: status.data, minutesLate: status.data === "LATE" && minutes > 0 && minutes <= 300 ? Math.round(minutes) : null };
  });
  await db.$transaction(
    rows.map((r) =>
      db.attendance.upsert({
        where: { studentId_date_sessionKey: { studentId: r.studentId, date: input.date, sessionKey: input.session } },
        update: { status: r.status, minutesLate: r.minutesLate, markedById: viewer.id },
        create: { institutionId: viewer.institutionId, studentId: r.studentId, classId: cls.id, classSubjectId: input.session === "DAILY" ? null : input.session, sessionKey: input.session, date: input.date, status: r.status, minutesLate: r.minutesLate, markedById: viewer.id },
      }),
    ),
  );
  const newlyAbsent = rows.filter((r) => r.status === "ABSENT" && before.get(r.studentId) !== "ABSENT");
  for (const r of newlyAbsent) {
    await notify(await familyUserIds([r.studentId], { students: false }), {
      type: "ATTENDANCE", title: `${r.name} was marked absent`, body: `${formatDate(input.date)}${subjectName ? `, ${subjectName}` : ", daily register"}. Message the class teacher if this is a mistake.`, href: `/attendance?student=${r.studentId}`,
    });
  }
  await audit(viewer, "attendance.saved", "Class", cls.id, { date: dayKey(input.date), session: subjectName ?? "daily", absent: rows.filter((r) => r.status === "ABSENT").length });
  refreshSupport({ institutionId: viewer.institutionId, classId: cls.id });
  const absent = rows.filter((r) => r.status === "ABSENT").length;
  return { message: `Register saved. ${absent === 0 ? "Everyone is accounted for." : `${absent} absent.`}` };
});

// ── Exams ──
export const createExam = memberAction(
  { permission: "exams.manage", schema: z.object({ name: text("an exam name", 80), type: z.enum(ExamType, "Choose a type."), term: text("a term", 30), startDate: dateField, endDate: dateField }).refine((v) => v.endDate >= v.startDate, { path: ["endDate"], message: "The end date must be on or after the start date." }) },
  async ({ viewer, input }) => {
    const exam = await db.examination.create({ data: { ...input, institutionId: viewer.institutionId } });
    await audit(viewer, "exam.created", "Examination", exam.id);
    return { message: `${exam.name} created. Add its papers next.`, redirectTo: `/exams/${exam.id}` };
  },
);

export const addPaper = memberAction(
  { permission: "exams.manage", schema: z.object({ examinationId: id, classSubjectId: id, date: dateField, start: timeField, durationMin: int("the duration", 15, 300), room: z.string().trim().max(30).optional(), maxMarks: int("the maximum marks", 1, 1000), passMarks: int("the pass mark", 0, 1000) }).refine((v) => v.passMarks <= v.maxMarks, { path: ["passMarks"], message: "The pass mark cannot be above the maximum." }) },
  async ({ viewer, input: { start, ...input } }) => {
    const exam = await db.examination.findFirst({ where: { id: input.examinationId, institutionId: viewer.institutionId } });
    if (!exam || (exam.status !== "DRAFT" && exam.status !== "SCHEDULED")) throw new UserError("Papers can only be added before marking starts.");
    if (input.date < exam.startDate || input.date > exam.endDate) throw new UserError(`Choose a date between ${formatDate(exam.startDate)} and ${formatDate(exam.endDate)}.`, "date");
    const link = await ownClassSubject(viewer, input.classSubjectId);
    const startMinute = parseTime(start);
    const sameDay = await db.examPaper.findMany({ where: { date: input.date, examination: { institutionId: viewer.institutionId } }, include: { classSubject: { include: { class: true, subject: true } } } });
    const clash = sameDay.find((p) => p.startMinute < startMinute + input.durationMin && startMinute < p.startMinute + p.durationMin && (p.classSubject.classId === link.classId || (input.room && p.room?.toLowerCase() === input.room.toLowerCase())));
    if (clash) throw new UserError(`This clashes with ${clash.classSubject.subject.name} for ${clash.classSubject.class.name} at ${formatMinute(clash.startMinute)}.`, "start");
    const paper = await db.examPaper.create({ data: { ...input, startMinute } });
    await audit(viewer, "exam.paper_added", "ExamPaper", paper.id);
    return { message: `${link.subject.name} for ${link.class.name} added` };
  },
);

export const removePaper = memberAction({ permission: "exams.manage", schema: z.object({ id }) }, async ({ viewer, input }) => {
  const paper = await db.examPaper.findFirst({ where: { id: input.id, examination: { institutionId: viewer.institutionId, status: { in: ["DRAFT", "SCHEDULED"] } } }, include: { _count: { select: { results: true } } } });
  if (!paper) throw new UserError("Papers can only be removed before marking starts.");
  if (paper._count.results > 0) throw new UserError("This paper already has marks.");
  await db.examPaper.delete({ where: { id: paper.id } });
  await audit(viewer, "exam.paper_removed", "ExamPaper", paper.id);
  return { message: "Paper removed" };
});

const NEXT = { DRAFT: ["SCHEDULED"], SCHEDULED: ["DRAFT", "MARKING"], MARKING: ["PUBLISHED"], PUBLISHED: ["MARKING"] } as const;
export const setExamStatus = memberAction({ permission: "exams.manage", schema: z.object({ id, status: z.enum(["DRAFT", "SCHEDULED", "MARKING", "PUBLISHED"]) }) }, async ({ viewer, input }) => {
  const exam = await db.examination.findFirst({ where: { id: input.id, institutionId: viewer.institutionId }, include: { papers: { include: { classSubject: { include: { class: { include: { students: { where: { status: "ACTIVE" }, select: { id: true } } } }, subject: true } }, results: { select: { studentId: true, marks: true, absent: true } } } } } });
  if (!exam) throw new UserError("That exam no longer exists.");
  if (!(NEXT[exam.status] as readonly string[]).includes(input.status)) throw new UserError("That step is not possible from the current status.");
  if (exam.papers.length === 0) throw new UserError("Add at least one paper first.");
  if (input.status === "PUBLISHED") {
    const incomplete = exam.papers.flatMap((p) => {
      const marked = new Set(p.results.filter((r) => r.absent || r.marks !== null).map((r) => r.studentId));
      const missing = p.classSubject.class.students.filter((s) => !marked.has(s.id)).length;
      return missing > 0 ? [`${p.classSubject.subject.name}, ${p.classSubject.class.name} (${missing})`] : [];
    });
    if (incomplete.length > 0) throw new UserError(`Marks are missing in: ${incomplete.slice(0, 4).join("; ")}${incomplete.length > 4 ? ` and ${incomplete.length - 4} more` : ""}.`);
  }
  await db.examination.update({ where: { id: exam.id }, data: { status: input.status, publishedAt: input.status === "PUBLISHED" ? new Date() : input.status === "MARKING" ? null : undefined } });
  await audit(viewer, `exam.${input.status.toLowerCase()}`, "Examination", exam.id);
  const studentIds = [...new Set(exam.papers.flatMap((p) => p.classSubject.class.students.map((s) => s.id)))];
  if (input.status === "PUBLISHED") {
    await notify(await familyUserIds(studentIds), { type: "RESULT", title: `${exam.name} results are published`, body: "Open the report card to see marks and grades.", href: "/exams" });
  }
  if (input.status === "SCHEDULED") {
    await notify(await familyUserIds(studentIds), { type: "RESULT", title: `${exam.name} is scheduled`, body: `Starts ${formatDate(exam.startDate)}. Dates and rooms are in the timetable.`, href: "/timetable?view=exams" });
  }
  if (input.status === "PUBLISHED" || exam.status === "PUBLISHED") refreshSupport({ institutionId: viewer.institutionId, studentIds });
  return { message: { DRAFT: "Moved back to draft", SCHEDULED: "Exam scheduled and families notified", MARKING: "Marks entry is open", PUBLISHED: "Results published and families notified" }[input.status] };
});

export const saveMarks = memberAction({ permission: "exams.mark", schema: z.object({ paperId: id }) }, async ({ viewer, input, form }) => {
  const paper = await db.examPaper.findFirst({ where: { id: input.paperId, classSubject: classSubjectScope(viewer) }, include: { examination: true, classSubject: { include: { subject: true, class: { include: { students: { where: { status: "ACTIVE" }, select: { id: true, firstName: true, lastName: true } } } } } } } });
  if (!paper) throw new UserError("You do not teach this paper.");
  if (paper.examination.status !== "MARKING") throw new UserError("Marks entry is not open for this exam.");
  const rows = paper.classSubject.class.students.map((s) => {
    const absent = form.get(`absent:${s.id}`) === "on";
    const raw = String(form.get(`marks:${s.id}`) ?? "").trim();
    const marks = raw === "" ? null : Number(raw);
    if (!absent && marks !== null && (!Number.isFinite(marks) || marks < 0 || marks > paper.maxMarks)) throw new UserError(`${s.firstName} ${s.lastName}: enter a mark from 0 to ${paper.maxMarks}.`);
    return { studentId: s.id, absent, marks: absent ? null : marks, remarks: String(form.get(`remarks:${s.id}`) ?? "").trim().slice(0, 200) || null };
  });
  await db.$transaction(rows.map((r) => db.result.upsert({
    where: { paperId_studentId: { paperId: paper.id, studentId: r.studentId } },
    update: { marks: r.marks, absent: r.absent, remarks: r.remarks, enteredById: viewer.id },
    create: { ...r, paperId: paper.id, enteredById: viewer.id },
  })));
  const left = rows.filter((r) => !r.absent && r.marks === null).length;
  await audit(viewer, "exam.marks_saved", "ExamPaper", paper.id, { entered: rows.length - left });
  return { message: left === 0 ? `All ${paper.classSubject.subject.name} marks are in` : `Saved. ${left} students still need a mark.` };
});

// ── Assignments ──
export const createAssignment = memberAction(
  { permission: "assignments.manage", schema: z.object({ classSubjectId: id, title: text("a title", 120), topic: text("a topic", 60), instructions: text("instructions", 4000), dueAt: z.string("Choose a due date.").regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Choose a due date and time.").transform((v) => new Date(v)).refine((d) => d > new Date(), "Choose a time in the future."), maxPoints: int("the points", 1, 1000), allowLate: checkbox, file: optionalFile }) },
  async ({ viewer, input: { file, ...input } }) => {
    const link = await ownClassSubject(viewer, input.classSubjectId);
    const assignment = await db.assignment.create({ data: { ...input, institutionId: viewer.institutionId } });
    if (file) await saveFile(viewer, file, { assignmentId: assignment.id });
    await audit(viewer, "assignment.created", "Assignment", assignment.id);
    const students = await db.student.findMany({ where: { classId: link.classId, status: "ACTIVE" }, select: { id: true } });
    await notify(await familyUserIds(students.map((s) => s.id), { guardians: false }), { type: "ASSIGNMENT", title: `New ${link.subject.name} assignment`, body: `${assignment.title}, due ${formatDate(assignment.dueAt)}`, href: `/assignments/${assignment.id}` });
    return { message: "Assignment published to the class", redirectTo: `/assignments/${assignment.id}` };
  },
);

export const setAssignmentStatus = memberAction({ permission: "assignments.manage", schema: z.object({ id, status: z.enum([AssignmentStatus.PUBLISHED, AssignmentStatus.CLOSED]) }) }, async ({ viewer, input }) => {
  const changed = await db.assignment.updateMany({ where: { id: input.id, classSubject: classSubjectScope(viewer) }, data: { status: input.status } });
  if (changed.count === 0) throw new UserError("That assignment is not yours to change.");
  await audit(viewer, `assignment.${input.status.toLowerCase()}`, "Assignment", input.id);
  return { message: input.status === "CLOSED" ? "Assignment closed. No new work can be handed in." : "Assignment reopened" };
});

export const submitAssignment = memberAction({ permission: "assignments.submit", perMinute: 20, schema: z.object({ assignmentId: id, content: z.string().trim().max(10_000).default(""), file: optionalFile }) }, async ({ viewer, input }) => {
  if (!viewer.studentId) throw new UserError("Your account is not linked to a student record.");
  const studentId = viewer.studentId;
  const assignment = await db.assignment.findFirst({ where: { id: input.assignmentId, status: { not: "DRAFT" }, classSubject: classSubjectScope(viewer) }, include: { classSubject: { include: { teacher: true, subject: true } } } });
  if (!assignment) throw new UserError("That assignment is not for your class.");
  if (assignment.status === "CLOSED") throw new UserError("This assignment is closed.");
  const now = new Date();
  const late = now > assignment.dueAt;
  if (late && !assignment.allowLate) throw new UserError("The deadline has passed and late work is not accepted.");
  const existing = await db.submission.findUnique({ where: { assignmentId_studentId: { assignmentId: assignment.id, studentId } }, include: { files: true } });
  if (existing?.status === "GRADED") throw new UserError("This work is already graded.");
  if (!input.content && !input.file && !existing?.files.length) throw new UserError("Write an answer or attach a file.", "content");
  const data = { content: input.content, submittedAt: now, status: late ? ("LATE" as const) : ("SUBMITTED" as const) };
  const submission = await db.submission.upsert({ where: { assignmentId_studentId: { assignmentId: assignment.id, studentId } }, update: data, create: { ...data, assignmentId: assignment.id, studentId } });
  if (input.file) await saveFile(viewer, input.file, { submissionId: submission.id });
  await notify([assignment.classSubject.teacher?.userId], { type: "ASSIGNMENT", title: `${viewer.name} handed in work`, body: assignment.title, href: `/assignments/${assignment.id}` });
  refreshSupport({ institutionId: viewer.institutionId, studentIds: [studentId] });
  return { message: late ? "Handed in late" : "Handed in on time" };
});

export const gradeSubmission = memberAction({ permission: "assignments.manage", schema: z.object({ id, points: z.coerce.number("Enter the points.").min(0, "Use 0 or more."), feedback: z.string().trim().max(2000).optional() }) }, async ({ viewer, input }) => {
  const submission = await db.submission.findFirst({ where: { id: input.id, assignment: { classSubject: classSubjectScope(viewer) } }, include: { assignment: true } });
  if (!submission) throw new UserError("That submission is not in your classes.");
  if (input.points > submission.assignment.maxPoints) throw new UserError(`The maximum is ${submission.assignment.maxPoints}.`, "points");
  await db.submission.update({ where: { id: submission.id }, data: { points: input.points, feedback: input.feedback ?? null, status: "GRADED", gradedAt: new Date(), gradedById: viewer.id } });
  await audit(viewer, "submission.graded", "Submission", submission.id, { points: input.points });
  await notify(await familyUserIds([submission.studentId], { guardians: false }), { type: "ASSIGNMENT", title: "Your work was graded", body: `${submission.assignment.title}: ${input.points} of ${submission.assignment.maxPoints}`, href: `/assignments/${submission.assignmentId}` });
  refreshSupport({ institutionId: viewer.institutionId, studentIds: [submission.studentId] });
  return { message: "Grade and feedback saved" };
});

// ── Timetable and calendar ──
export const addSlot = memberAction({ permission: "timetable.manage", schema: z.object({ classSubjectId: id, dayOfWeek: int("the day", 1, 7), start: timeField, end: timeField, room: text("a room", 30) }).refine((v) => v.end > v.start, { path: ["end"], message: "The end must be after the start." }) }, async ({ viewer, input }) => {
  const link = await ownClassSubject(viewer, input.classSubjectId);
  const candidate: Slot = { id: "new", dayOfWeek: input.dayOfWeek, startMinute: parseTime(input.start), endMinute: parseTime(input.end), room: input.room, classId: link.classId, className: link.class.name, teacherId: link.teacherId, teacherName: link.teacher?.user.name ?? null, subjectName: link.subject.name };
  const sameDay = await db.timetableSlot.findMany({ where: { institutionId: viewer.institutionId, dayOfWeek: input.dayOfWeek }, include: { classSubject: { include: { class: true, subject: true, teacher: { include: { user: true } } } } } });
  const clashes = sameDay.flatMap((s) => conflictsBetween(candidate, { ...s, classId: s.classSubject.classId, className: s.classSubject.class.name, teacherId: s.classSubject.teacherId, teacherName: s.classSubject.teacher?.user.name ?? null, subjectName: s.classSubject.subject.name }));
  if (clashes.length > 0) throw new UserError([...new Set(clashes.map((c) => c.message))].slice(0, 2).join(" "));
  const slot = await db.timetableSlot.create({ data: { institutionId: viewer.institutionId, classSubjectId: link.id, dayOfWeek: input.dayOfWeek, startMinute: candidate.startMinute, endMinute: candidate.endMinute, room: input.room } });
  await audit(viewer, "timetable.slot_added", "TimetableSlot", slot.id);
  return { message: "Lesson added with no clashes" };
});

export const deleteSlot = memberAction({ permission: "timetable.manage", schema: z.object({ id }) }, async ({ viewer, input }) => {
  const removed = await db.timetableSlot.deleteMany({ where: { id: input.id, institutionId: viewer.institutionId } });
  if (removed.count === 0) throw new UserError("That lesson is already gone.");
  await audit(viewer, "timetable.slot_deleted", "TimetableSlot", input.id);
  return { message: "Lesson removed" };
});

export const addEvent = memberAction({ permission: "timetable.manage", schema: z.object({ title: text("a title", 100), type: z.enum(EventType, "Choose a type."), date: dateField, description: z.string().trim().max(300).optional() }) }, async ({ viewer, input }) => {
  const event = await db.calendarEvent.create({ data: { ...input, institutionId: viewer.institutionId } });
  await audit(viewer, "event.created", "CalendarEvent", event.id);
  const users = await db.user.findMany({ where: { institutionId: viewer.institutionId, status: "ACTIVE", id: { not: viewer.id } }, select: { id: true } });
  await notify(users.map((u) => u.id), { type: "ANNOUNCEMENT", title: event.title, body: `${formatDate(event.date)}${event.description ? `. ${event.description}` : ""}`, href: "/timetable?view=calendar" });
  return { message: "Event added and everyone notified" };
});

export const deleteEvent = memberAction({ permission: "timetable.manage", schema: z.object({ id }) }, async ({ viewer, input }) => {
  const removed = await db.calendarEvent.deleteMany({ where: { id: input.id, institutionId: viewer.institutionId } });
  if (removed.count === 0) throw new UserError("That event is already gone.");
  await audit(viewer, "event.deleted", "CalendarEvent", input.id);
  return { message: "Event removed" };
});

// ── Student success ──
export const createIntervention = memberAction(
  { permission: "success.act", schema: z.object({ studentId: id, title: text("a title", 120), description: text("what you will do", 1000), factor: z.string().max(40).optional(), source: z.enum(["ENGINE", "EDUCATOR"]).default("EDUCATOR"), reviewAt: dateField.refine((d) => d > todayUtc(), "Choose a review date in the future.") }) },
  async ({ viewer, input }) => {
    const student = await ownStudent(viewer, input.studentId);
    const result = (await assessStudents([student.id])).get(student.id);
    const record = await db.interventionRecord.create({ data: { ...input, institutionId: viewer.institutionId, createdById: viewer.id, status: "ACTIVE", baselineScore: result?.score ?? 0 } });
    await audit(viewer, "intervention.created", "InterventionRecord", record.id, { studentId: student.id });
    return { message: `Support started. Review on ${formatDate(input.reviewAt)}.` };
  },
);

export const closeIntervention = memberAction({ permission: "success.act", schema: z.object({ id, status: z.enum([InterventionStatus.COMPLETED, InterventionStatus.DISMISSED], "Choose what happened."), outcomeNote: text("what you saw", 1000) }) }, async ({ viewer, input }) => {
  const record = await db.interventionRecord.findFirst({ where: { id: input.id, student: studentScope(viewer), status: { in: ["PLANNED", "ACTIVE"] } } });
  if (!record) throw new UserError("That support record is already closed.");
  const result = (await assessStudents([record.studentId])).get(record.studentId);
  await db.interventionRecord.update({ where: { id: record.id }, data: { status: input.status, outcomeNote: input.outcomeNote, outcomeScore: result?.score ?? null, closedAt: new Date() } });
  await audit(viewer, "intervention.closed", "InterventionRecord", record.id, { status: input.status });
  const change = (result?.score ?? record.baselineScore) - record.baselineScore;
  return { message: `Closed. The support score is ${change === 0 ? "unchanged" : change < 0 ? `${-change} points lower than` : `${change} points higher than`}${change === 0 ? "" : " at the start"}.` };
});

export const extendIntervention = memberAction({ permission: "success.act", schema: z.object({ id }) }, async ({ viewer, input }) => {
  const record = await db.interventionRecord.findFirst({ where: { id: input.id, student: studentScope(viewer), status: { in: ["PLANNED", "ACTIVE"] } } });
  if (!record) throw new UserError("That support record is already closed.");
  const reviewAt = addDays(record.reviewAt > todayUtc() ? record.reviewAt : todayUtc(), 14);
  await db.interventionRecord.update({ where: { id: record.id }, data: { reviewAt } });
  await audit(viewer, "intervention.extended", "InterventionRecord", record.id);
  return { message: `Next review is ${formatDate(reviewAt)}` };
});
