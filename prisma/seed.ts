/**
 * Synthetic demo school. Every person, result and payment here is invented, and dates
 * are relative to today so the demo always looks current. The script resets only the
 * demo institution and the demo super administrator.
 */
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
if (existsSync(".env") && !process.env.DATABASE_URL) process.loadEnvFile(".env");

import bcrypt from "bcryptjs";
import type { Prisma } from "../src/generated/prisma/client";
import type { AttendanceStatus, FeeStatus } from "../src/generated/prisma/enums";
import { saveRoles } from "./roles";
import { DEMO_PASSWORD } from "./seed-password";
import { buildPlan } from "../src/lib/planner";
import { suggestInterventions } from "../src/lib/support-engine";
import { addDays, dayKey, daysBetween, todayUtc } from "../src/lib/utils";

const CODE = "NORTHFIELD";

// Small seeded generator so every run produces the same school.
let state = 20261;
const rand = () => {
  state = (state * 1664525 + 1013904223) % 4294967296;
  return state / 4294967296;
};
const between = (min: number, max: number) => min + rand() * (max - min);
const pick = <T,>(items: readonly T[]) => items[Math.floor(rand() * items.length)];
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

const today = todayUtc();
const isSchoolDay = (d: Date) => d.getUTCDay() !== 0 && d.getUTCDay() !== 6;
const schoolDay = (offset: number) => {
  let d = addDays(today, offset);
  while (!isSchoolDay(d)) d = addDays(d, offset < 0 ? -1 : 1);
  return d;
};
const at = (d: Date, hour: number, minute = 0) => new Date(d.getTime() + (hour * 60 + minute) * 60_000);

type Pattern = "steady" | "strong" | "improving" | "slipping" | "attendance" | "results" | "mondays" | "lessons" | "late" | "away" | "recovered";

const PEOPLE: { first: string; last: string; pattern: Pattern; base: number }[] = [
  // Grade 10-A
  { first: "Maya", last: "Fernandes", pattern: "slipping", base: 78 },
  { first: "Arjun", last: "Nair", pattern: "strong", base: 88 },
  { first: "Chloe", last: "Bennett", pattern: "steady", base: 74 },
  { first: "Tariq", last: "Hassan", pattern: "mondays", base: 70 },
  { first: "Ingrid", last: "Solberg", pattern: "recovered", base: 54 },
  { first: "Mateo", last: "Vargas", pattern: "attendance", base: 69 },
  { first: "Priya", last: "Iyer", pattern: "strong", base: 90 },
  { first: "Kwame", last: "Boateng", pattern: "steady", base: 72 },
  { first: "Sofia", last: "Rossi", pattern: "steady", base: 80 },
  { first: "Hugo", last: "Lefevre", pattern: "late", base: 71 },
  // Grade 10-B
  { first: "Ananya", last: "Das", pattern: "strong", base: 87 },
  { first: "Ethan", last: "Clarke", pattern: "results", base: 73 },
  { first: "Fatima", last: "Zahra", pattern: "steady", base: 79 },
  { first: "Lukas", last: "Weber", pattern: "lessons", base: 68 },
  { first: "Aisha", last: "Mohammed", pattern: "improving", base: 64 },
  { first: "Noah", last: "Kim", pattern: "steady", base: 82 },
  { first: "Camila", last: "Torres", pattern: "steady", base: 75 },
  { first: "Dmitri", last: "Volkov", pattern: "attendance", base: 66 },
  { first: "Zara", last: "Khan", pattern: "steady", base: 77 },
  { first: "Oliver", last: "Grant", pattern: "steady", base: 70 },
  // Grade 9-A
  { first: "Leo", last: "Fernandes", pattern: "steady", base: 81 },
  { first: "Riya", last: "Sen", pattern: "strong", base: 89 },
  { first: "Samuel", last: "Okafor", pattern: "steady", base: 73 },
  { first: "Elena", last: "Petrova", pattern: "improving", base: 65 },
  { first: "Yusuf", last: "Demir", pattern: "away", base: 67 },
  { first: "Hannah", last: "Schmidt", pattern: "steady", base: 78 },
  { first: "Kabir", last: "Malhotra", pattern: "results", base: 75 },
  { first: "Amelie", last: "Dubois", pattern: "steady", base: 76 },
  { first: "Jonas", last: "Lindqvist", pattern: "steady", base: 71 },
  { first: "Nia", last: "Abebe", pattern: "steady", base: 83 },
];

const TEACHERS = [
  { name: "Daniel Whitmore", email: "teacher@northfield.example", subject: "Mathematics", designation: "Senior teacher" },
  { name: "Leila Haddad", email: "leila.haddad@northfield.example", subject: "Physics", designation: "Teacher" },
  { name: "Tomás Ibarra", email: "tomas.ibarra@northfield.example", subject: "Chemistry", designation: "Teacher" },
  { name: "Grace Adeyemi", email: "grace.adeyemi@northfield.example", subject: "English", designation: "Head of languages" },
  { name: "Vikram Rao", email: "vikram.rao@northfield.example", subject: "Computer Science", designation: "Teacher" },
];

// Guardian name, email, occupation, and the students they are linked to (indexes into PEOPLE).
const GUARDIANS: [string, string, string, number[], string][] = [
  ["Lucia Fernandes", "parent@northfield.example", "Nurse", [0, 20], "Mother"],
  ["Suresh Nair", "suresh.nair@northfield.example", "Architect", [1], "Father"],
  ["Yasmin Hassan", "yasmin.hassan@northfield.example", "Pharmacist", [3], "Mother"],
  ["Rosa Vargas", "rosa.vargas@northfield.example", "Shop owner", [5], "Mother"],
  ["Abena Boateng", "abena.boateng@northfield.example", "Accountant", [7], "Mother"],
  ["Marc Lefevre", "marc.lefevre@northfield.example", "Driver", [9], "Father"],
  ["Helen Clarke", "helen.clarke@northfield.example", "Librarian", [11], "Mother"],
  ["Jürgen Weber", "jurgen.weber@northfield.example", "Electrician", [13], "Father"],
  ["Irina Volkova", "irina.volkova@northfield.example", "Designer", [17], "Mother"],
  ["Emre Demir", "emre.demir@northfield.example", "Chef", [24], "Father"],
];

const SUBJECTS: Record<string, { code: string; course: "SCI" | "CORE"; topics: string[] }> = {
  Mathematics: { code: "MATH", course: "CORE", topics: ["Quadratic equations", "Trigonometry", "Probability"] },
  Physics: { code: "PHYS", course: "SCI", topics: ["Newton's laws", "Electric circuits", "Waves"] },
  Chemistry: { code: "CHEM", course: "SCI", topics: ["Chemical bonding", "Balancing equations", "Acids and bases"] },
  English: { code: "ENGL", course: "CORE", topics: ["Persuasive writing", "Reading inference", "Poetry analysis"] },
  "Computer Science": { code: "COMP", course: "SCI", topics: ["Loops and arrays", "Algorithms", "Data representation"] },
};
const SUBJECT_NAMES = Object.keys(SUBJECTS);

/**
 * Runs queries a few at a time and keeps their order. Prisma queries start only when awaited,
 * so a list of them is still waiting. One by one, a remote database would take minutes.
 */
async function inParallel<T>(queries: PromiseLike<T>[], limit = 8): Promise<T[]> {
  const results = new Array<T>(queries.length);
  let next = 0;
  await Promise.all(Array.from({ length: limit }, async () => {
    while (next < queries.length) {
      const i = next++;
      results[i] = await queries[i];
    }
  }));
  return results;
}

async function main() {
  const { db } = await import("../src/server/db");
  const { assessStudents, saveSnapshots } = await import("../src/server/academics");
  const started = Date.now();

  await saveRoles(db);

  // Reset only what this script owns.
  await db.institution.deleteMany({ where: { code: CODE } });
  await db.user.deleteMany({ where: { email: "super@eduvance.example" } });
  await db.rateLimit.deleteMany();

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 11);
  await db.user.create({ data: { email: "super@eduvance.example", name: "Noor Rahman", roleKey: "SUPER_ADMIN", passwordHash } });

  const year = today.getUTCMonth() >= 6 ? today.getUTCFullYear() : today.getUTCFullYear() - 1;
  const academicYear = `${year}-${String(year + 1).slice(2)}`;
  const school = await db.institution.create({
    data: { name: "Northfield International School", code: CODE, type: "Secondary school", city: "Rotterdam", country: "Netherlands", currency: "USD", academicYear },
  });
  const institutionId = school.id;
  const admin = await db.user.create({ data: { institutionId, email: "admin@northfield.example", name: "Amara Osei", roleKey: "INSTITUTION_ADMIN", passwordHash } });

  // ── Teachers, courses, subjects, classes ──
  const teachers: { id: string; userId: string }[] = await inParallel(
    TEACHERS.map((t, i) =>
      db.teacher.create({
        data: {
          employeeNo: `T-${String(i + 1).padStart(3, "0")}`, designation: t.designation, department: t.subject, phone: `+31 10 555 01${10 + i}`,
          joinedAt: addDays(today, -400 - i * 210),
          institution: { connect: { id: institutionId } },
          user: { create: { institutionId, email: t.email, name: t.name, roleKey: "TEACHER", passwordHash } },
        },
      }),
    ),
  );
  const core = await db.course.create({ data: { institutionId, code: "CORE", name: "Core programme", description: "Mathematics and English for every student." } });
  const science = await db.course.create({ data: { institutionId, code: "SCI", name: "Science and computing", description: "Physics, Chemistry and Computer Science." } });
  const subjects = await inParallel(SUBJECT_NAMES.map((name) =>
    db.subject.create({ data: { institutionId, name, code: SUBJECTS[name].code, courseId: SUBJECTS[name].course === "SCI" ? science.id : core.id } })));
  const classes = await Promise.all([
    { name: "Grade 10-A", grade: 10, section: "A", room: "201", lead: 0 },
    { name: "Grade 10-B", grade: 10, section: "B", room: "202", lead: 1 },
    { name: "Grade 9-A", grade: 9, section: "A", room: "105", lead: 3 },
  ].map(async (c, i) => {
    const created = await db.class.create({
      data: { institutionId, name: c.name, grade: c.grade, section: c.section, room: c.room, capacity: 24, classTeacherId: teachers[c.lead].id },
    });
    const links = await inParallel(subjects.map((subject, s) =>
      db.classSubject.create({ data: { institutionId, classId: created.id, subjectId: subject.id, teacherId: teachers[s].id } })));
    return { ...created, index: i, links };
  }));

  // ── Students and guardians ──
  const newStudents = PEOPLE.map((p, i) => {
    const cls = classes[Math.floor(i / 10)];
    const slug = `${p.first}.${p.last}`.toLowerCase();
    const email = i === 0 ? "student@northfield.example" : `${slug}@northfield.example`;
    return db.student.create({
      data: {
        studentNo: `NIS-${year}-${String(i + 1).padStart(4, "0")}`, rollNo: (i % 10) + 1, firstName: p.first, lastName: p.last,
        dateOfBirth: new Date(Date.UTC(today.getUTCFullYear() - (cls.grade + 5), Math.floor(rand() * 12), 1 + Math.floor(rand() * 28))),
        email, phone: `+31 6 5550 ${String(1000 + i * 37)}`, address: `${12 + i} Harbour Lane, Rotterdam`,
        incomeBand: 1 + Math.floor(rand() * 5), admittedAt: addDays(today, -300 - Math.floor(rand() * 400)),
        institution: { connect: { id: institutionId } }, class: { connect: { id: cls.id } },
        user: { create: { institutionId, email, name: `${p.first} ${p.last}`, roleKey: "STUDENT", passwordHash } },
        enrollments: { create: [{ courseId: core.id, academicYear }, { courseId: science.id, academicYear }] },
      },
    });
  });
  const students = (await inParallel(newStudents)).map((student, i) => ({ ...student, ...PEOPLE[i], index: i, cls: classes[Math.floor(i / 10)] }));
  await inParallel(GUARDIANS.map(([name, email, occupation, children, relation]) =>
    db.guardian.create({
      data: {
        name, email, occupation, phone: `+31 6 5551 ${1000 + Math.floor(rand() * 8999)}`,
        institution: { connect: { id: institutionId } },
        user: { create: { institutionId, email, name, roleKey: "GUARDIAN", passwordHash } },
        students: { create: children.map((c) => ({ studentId: students[c].id, relation, isPrimary: true })) },
      },
    })));
  const [maya] = students;

  // ── Attendance: about 12 weeks up to the last school day before today ──
  const days: Date[] = [];
  for (let offset = -84; offset < 0; offset++) if (isSchoolDay(addDays(today, offset))) days.push(addDays(today, offset));
  const outbreak = days[days.length - 9]; // one unusual day for Grade 10-B
  const attendance: Prisma.AttendanceCreateManyInput[] = [];
  for (const s of students) {
    for (const [i, date] of days.entries()) {
      const fromEnd = days.length - i;
      let absent = s.pattern === "strong" ? 0.01 : 0.035;
      let late = 0.03;
      if (s.pattern === "slipping") absent = fromEnd <= 10 ? 0.34 : fromEnd <= 20 ? 0.12 : 0.02;
      if (s.pattern === "attendance") absent = fromEnd <= 10 ? 0.4 : fromEnd <= 25 ? 0.2 : 0.06;
      if (s.pattern === "mondays") absent = date.getUTCDay() === 1 ? 0.62 : 0.02;
      if (s.pattern === "late") late = fromEnd <= 10 ? 0.6 : 0.12;
      if (s.pattern === "away") absent = fromEnd <= 4 ? 1 : 0.03;
      if (s.pattern === "recovered") absent = fromEnd > 33 && fromEnd <= 46 ? 0.24 : 0.04;
      const roll = rand();
      let status: AttendanceStatus = roll < absent ? "ABSENT" : roll < absent + late ? "LATE" : roll > 0.99 ? "EXCUSED" : "PRESENT";
      if (s.pattern === "away" && fromEnd <= 4) status = "ABSENT";
      if (date === outbreak && s.cls.index === 1 && s.index % 10 < 6) status = "ABSENT";
      attendance.push({
        institutionId, studentId: s.id, classId: s.cls.id, date, status, sessionKey: "DAILY",
        minutesLate: status === "LATE" ? 5 + Math.floor(rand() * 20) : null, markedById: teachers[[0, 1, 3][s.cls.index]].userId,
      });
      // Lesson registers for the last two weeks.
      if (fromEnd <= 10) {
        for (const [k, link] of s.cls.links.entries()) {
          if ((k + i) % 5 > 2) continue;
          const away = status === "ABSENT" || status === "EXCUSED";
          const skips = s.pattern === "lessons" && !away && k >= 3 && rand() < 0.6;
          attendance.push({
            institutionId, studentId: s.id, classId: s.cls.id, classSubjectId: link.id, sessionKey: link.id, date,
            status: away ? status : skips ? "ABSENT" : "PRESENT", markedById: teachers[k].userId,
          });
        }
      }
    }
  }
  await db.attendance.createMany({ data: attendance });

  // ── Examinations ──
  const exams = [
    { name: "Unit Test 1", type: "UNIT_TEST" as const, term: "Term 1", offset: -74, status: "PUBLISHED" as const, step: 0 },
    { name: "Mid-Term Examination", type: "MIDTERM" as const, term: "Term 1", offset: -46, status: "PUBLISHED" as const, step: 1 },
    { name: "Unit Test 2", type: "UNIT_TEST" as const, term: "Term 1", offset: -20, status: "PUBLISHED" as const, step: 2 },
    { name: "Progress Check", type: "UNIT_TEST" as const, term: "Term 1", offset: -5, status: "MARKING" as const, step: 3 },
    { name: "Term 1 Final", type: "FINAL" as const, term: "Term 1", offset: 18, status: "SCHEDULED" as const, step: 4 },
  ];
  const subjectOffset = [-3, -4, 0, 4, 3];
  const expected = (s: (typeof students)[number], subject: number, step: number) => {
    let v = s.base + subjectOffset[subject] + ((s.index * 7 + subject * 11) % 9) - 4;
    if (s.pattern === "slipping") v -= step * (subject < 2 ? 13 : 5);
    if (s.pattern === "results") v -= step * 8;
    if (s.pattern === "attendance") v -= step * 4;
    if (s.pattern === "improving") v += step * 6;
    if (s.pattern === "recovered") v += step * 7;
    return v;
  };
  const papers: Prisma.ExamPaperCreateManyInput[] = [];
  const results: Prisma.ResultCreateManyInput[] = [];
  for (const e of exams) {
    const start = schoolDay(e.offset);
    const dates: Date[] = [];
    for (let d = start; dates.length < 5; d = addDays(d, 1)) if (isSchoolDay(d)) dates.push(d);
    const maxMarks = e.type === "UNIT_TEST" ? 50 : 100;
    const publishedAt = e.status === "PUBLISHED" ? at(addDays(dates[4], 4), 15) : null;
    const exam = await db.examination.create({
      data: { institutionId, name: e.name, type: e.type, term: e.term, startDate: dates[0], endDate: dates[4], status: e.status, publishedAt },
    });
    for (const cls of classes) {
      for (const [k, link] of cls.links.entries()) {
        const paperId = randomUUID();
        papers.push({ id: paperId, examinationId: exam.id, classSubjectId: link.id, date: dates[k], startMinute: 9 * 60 + 30, durationMin: maxMarks === 50 ? 60 : 120, room: cls.room, maxMarks, passMarks: maxMarks * 0.4 });
        if (e.status === "SCHEDULED") continue;
        if (e.status === "MARKING" && k === 0) continue; // Mathematics is left for the live demo
        for (const s of students.filter((x) => x.cls.id === cls.id)) {
          const percent = clamp(expected(s, k, e.step) + between(-4, 4), 18, 99);
          results.push({ paperId, studentId: s.id, marks: Math.round((percent / 100) * maxMarks), enteredById: teachers[k].userId });
        }
      }
    }
  }
  await db.examPaper.createMany({ data: papers });
  await db.result.createMany({ data: results });

  // ── Assignments and submissions ──
  const feedback = ["Clear working. Show the final check next time.", "Good start. Revisit the second part and compare with the class notes.", "Strong answer with well-chosen evidence.", "The method is right. Watch the units and signs."];
  const assignments: Prisma.AssignmentCreateManyInput[] = [];
  const submissions: Prisma.SubmissionCreateManyInput[] = [];
  for (const cls of classes) {
    for (const [k, link] of cls.links.entries()) {
      const subject = SUBJECT_NAMES[k];
      for (const [n, offset] of [-36 + k * 2, -13 + k * 2, 4 + k].entries()) {
        const topic = SUBJECTS[subject].topics[n];
        const due = at(schoolDay(offset), 22);
        const assignmentId = randomUUID();
        assignments.push({
          id: assignmentId, institutionId, classSubjectId: link.id, topic, title: `${topic}: practice set`,
          instructions: `Answer all questions on ${topic.toLowerCase()}. Show your working or reasoning for each one, and finish with two sentences on what you found hardest.`,
          dueAt: due, maxPoints: 20, createdAt: addDays(due, -9),
        });
        const upcoming = offset > 0;
        for (const s of students.filter((x) => x.cls.id === cls.id)) {
          let skip = s.pattern === "strong" ? 0 : 0.06;
          if (s.pattern === "slipping") skip = n === 1 ? 0.6 : 0.1;
          if (s.pattern === "attendance") skip = n === 1 ? 0.5 : 0.2;
          if (s.pattern === "results" || s.pattern === "away") skip = 0.3;
          if (upcoming) skip = s === maya ? 1 : 0.75;
          // The demo student has a clear weak topic in the two subjects the story is about.
          const weakSpot = s === maya && k < 2 && n === 0 ? [52, 57][k] : null;
          if (rand() < skip && weakSpot === null) continue;
          const isLate = !upcoming && rand() < (s.pattern === "slipping" || s.pattern === "late" ? 0.35 : 0.06);
          const graded = !upcoming && !(n === 1 && s.index % 3 === 0);
          const percent = weakSpot ?? clamp(expected(s, k, n) + between(-9, 9), 20, 100);
          submissions.push({
            assignmentId, studentId: s.id,
            content: `My answers for ${topic.toLowerCase()} are worked through below, with the steps I used for each question. The hardest part was deciding which method to start with.`,
            submittedAt: upcoming ? at(addDays(today, -1), 17) : isLate ? at(addDays(due, 1), 10) : at(addDays(due, -1), 18),
            status: graded ? "GRADED" : isLate ? "LATE" : "SUBMITTED",
            points: graded ? Math.round((percent / 100) * 20) : null,
            feedback: graded ? pick(feedback) : null, gradedAt: graded ? at(addDays(due, 3), 16) : null, gradedById: graded ? teachers[k].userId : null,
          });
        }
      }
    }
  }
  await db.assignment.createMany({ data: assignments });
  await db.submission.createMany({ data: submissions });

  // ── Timetable: a rotation that never double-books a teacher or a room ──
  const slots: Prisma.TimetableSlotCreateManyInput[] = [];
  const starts = [540, 595, 665, 720, 810]; // 09:00, 09:55, 11:05, 12:00, 13:30
  for (let day = 1; day <= 5; day++) {
    for (const [p, startMinute] of starts.entries()) {
      for (const cls of classes) {
        slots.push({ institutionId, classSubjectId: cls.links[(p + day + cls.index) % 5].id, dayOfWeek: day, startMinute, endMinute: startMinute + 50, room: cls.room ?? "Hall" });
      }
    }
  }
  await db.timetableSlot.createMany({ data: slots });
  await db.calendarEvent.createMany({
    data: [
      { institutionId, title: "Parent and teacher evening", type: "MEETING", date: schoolDay(6), description: "15-minute slots from 16:00 in the main hall." },
      { institutionId, title: "Science and maker fair", type: "EVENT", date: schoolDay(11), description: "Project displays open to families from 14:00." },
      { institutionId, title: "Staff training day", type: "HOLIDAY", date: schoolDay(27), description: "No lessons for students." },
    ],
  });

  // ── Fees and payments ──
  const structures = [];
  for (const f of [
    { name: "Tuition, term 1", category: "TUITION" as const, grade: null, amount: 1200, offset: -70, paid: 1 },
    { name: "Tuition, term 2", category: "TUITION" as const, grade: null, amount: 1200, offset: -8, paid: 0.7 },
    { name: "Laboratory fee", category: "LABORATORY" as const, grade: 10, amount: 150, offset: 16, paid: 0.35 },
    { name: "Activity and clubs", category: "ACTIVITY" as const, grade: null, amount: 60, offset: 30, paid: 0.2 },
  ]) {
    const { offset, paid, ...rest } = f;
    structures.push({ ...(await db.feeStructure.create({ data: { ...rest, institutionId, dueDate: addDays(today, offset), academicYear } })), offset, paid });
  }
  let receipt = 1;
  const fees: Prisma.FeeCreateManyInput[] = [];
  const payments: Prisma.PaymentCreateManyInput[] = [];
  for (const s of students) {
    for (const f of structures) {
      if (f.grade !== null && f.grade !== s.cls.grade) continue;
      const amount = Number(f.amount);
      const discount = f.category === "TUITION" && s.pattern === "strong" ? 200 : 0;
      const net = amount - discount;
      const demoFamily = s.index === 0 || s.index === 20;
      const settled = demoFamily ? f.offset < -30 : rand() < f.paid;
      const partial = !settled && f.offset < 0 && (s.index === 0 || rand() < 0.4);
      const status: FeeStatus = settled ? "PAID" : partial ? "PARTIAL" : "PENDING";
      const paidAt = at(addDays(today, Math.min(-1, f.offset - Math.floor(between(1, 14)))), 11);
      const feeId = randomUUID();
      fees.push({ id: feeId, institutionId, studentId: s.id, feeStructureId: f.id, title: f.name, amount, discount, dueDate: f.dueDate, status, createdAt: addDays(f.dueDate, -30) });
      if (settled || partial) {
        payments.push({
          feeId, institutionId, amount: settled ? net : net / 2, method: pick(["BANK_TRANSFER", "CASH", "DEMO_SANDBOX"] as const),
          receiptNo: `R-${year}-${String(receipt++).padStart(5, "0")}`, paidAt, recordedById: admin.id,
        });
      }
    }
  }
  await db.fee.createMany({ data: fees });
  await db.payment.createMany({ data: payments });

  // ── Scholarships: fictional programmes, flagged as demo data in the interface ──
  const scholarships = [];
  for (const s of [
    { name: "Northfield Merit Award", provider: "Northfield International School", description: "Recognises sustained academic results across all subjects.", amount: 800, offset: 35, minAverage: 85, minAttendance: 90, maxIncomeBand: null, grades: [9, 10] },
    { name: "Open Doors Bursary", provider: "Northfield Community Fund (fictional)", description: "Helps with tuition where family income is a barrier to staying in school.", amount: 1000, offset: 28, minAverage: null, minAttendance: 75, maxIncomeBand: 2, grades: [9, 10] },
    { name: "Young Makers Grant", provider: "Harbour STEM Trust (fictional)", description: "Funds a student project in science, engineering or computing.", amount: 400, offset: 42, minAverage: 65, minAttendance: 80, maxIncomeBand: null, grades: [9, 10] },
    { name: "Steady Progress Prize", provider: "Northfield Alumni Circle (fictional)", description: "For students with reliable attendance and solid results.", amount: 300, offset: 21, minAverage: 70, minAttendance: 95, maxIncomeBand: null, grades: [10] },
  ]) {
    const { offset, ...rest } = s;
    scholarships.push(await db.scholarship.create({ data: { ...rest, institutionId, deadline: addDays(today, offset), isDemo: true } }));
  }
  await db.scholarshipApplication.createMany({
    data: [
      { scholarshipId: scholarships[0].id, studentId: students[6].id, statement: "I tutor younger students in mathematics twice a week and would use the award towards next year's tuition." },
      { scholarshipId: scholarships[2].id, studentId: students[10].id, statement: "My project is a low-cost air quality sensor for classrooms. The grant would pay for parts and calibration." },
    ],
  });

  // ── Portfolios ──
  const portfolios: [number, string, string, string[], [Prisma.PortfolioItemCreateWithoutPortfolioInput["type"], string, string, string, number, boolean][]][] = [
    [0, "Aspiring environmental engineer", "I like problems where maths meets the outdoors. I play midfield, sketch bridges and am learning to code.", ["Python", "Teamwork", "Technical drawing", "Portuguese"], [
      ["PROJECT", "Rainwater garden model", "Designed and built a scale model that filters roof run-off for the school garden.", "Science and maker fair", -150, true],
      ["CERTIFICATE", "Introduction to Python", "Completed a 20-hour beginner course with a final project on weather data.", "School coding club", -95, true],
      ["ACTIVITY", "Girls' football, midfield", "Second season with the under-16 team, two practices a week.", "Northfield Athletics", -60, false],
      ["AWARD", "Best team presentation", "Voted by judges for the clearest explanation of a technical idea.", "Science and maker fair", -148, true],
    ]],
    [1, "Mathematics olympiad regular", "I enjoy proofs, chess and explaining hard ideas simply.", ["Problem solving", "Chess", "Java"], [
      ["AWARD", "Regional mathematics olympiad, silver", "Placed second of 64 students in the junior division.", "Regional olympiad (demo)", -120, true],
      ["ACHIEVEMENT", "Peer tutor of the term", "Ran 18 lunchtime sessions for Grade 9.", "Northfield International School", -40, true],
    ]],
    [6, "Future physician", "Volunteer first-aider with a love of biology and long-distance running.", ["First aid", "Public speaking", "Tamil"], [
      ["CERTIFICATE", "First aid at school", "Two-day practical course with assessment.", "City health volunteers (demo)", -200, true],
      ["ACTIVITY", "Cross-country captain", "Leads a squad of 14 runners.", "Northfield Athletics", -80, false],
    ]],
    [10, "Hardware tinkerer", "Building sensors that make classrooms healthier.", ["Electronics", "C++", "Bengali"], [
      ["PROJECT", "Classroom air monitor", "A sensor that shows when a room needs fresh air. Tested in three classrooms.", "Independent project", -45, true],
    ]],
    [20, "Storyteller and illustrator", "I write and draw short comics about everyday heroes.", ["Illustration", "Creative writing"], [
      ["ACHIEVEMENT", "School magazine cover", "Cover art chosen for the autumn issue.", "Northfield Magazine", -70, true],
    ]],
    [21, "Debater and data fan", "I like arguments that come with evidence.", ["Debate", "Spreadsheets"], [
      ["AWARD", "Best speaker, junior debate", "Won the final round on city transport.", "City schools debate (demo)", -55, true],
    ]],
  ];
  await inParallel(portfolios.map(([i, headline, bio, skills, items]) =>
    db.studentPortfolio.create({
      data: {
        studentId: students[i].id, headline, bio, skills,
        items: { create: items.map(([type, title, description, issuer, offset, verified]) => ({ type, title, description, issuer, date: addDays(today, offset), verifiedById: verified ? teachers[i % 5].userId : null })) },
      },
    })));

  // ── Support snapshots: the real engine, run as of each of the last eight weeks ──
  const ids = students.map((s) => s.id);
  const weekly = await Promise.all([7, 6, 5, 4, 3, 2, 1, 0].map(async (week) => {
    const date = addDays(today, -7 * week);
    const scores = await assessStudents(ids, date);
    await saveSnapshots(scores, date);
    return scores;
  }));
  const latest = weekly[7];

  // ── Interventions ──
  const support = [...latest].filter(([id]) => id !== maya.id).sort((a, b) => b[1].score - a[1].score).slice(0, 2);
  for (const [studentId, result] of support) {
    const s = suggestInterventions(result)[0];
    if (!s) continue;
    await db.interventionRecord.create({
      data: { institutionId, studentId, createdById: teachers[0].userId, title: s.title, description: s.description, factor: s.factor, source: "ENGINE", status: "ACTIVE", baselineScore: result.score, reviewAt: addDays(today, 7), createdAt: addDays(today, -5) },
    });
  }
  const recovered = students[4];
  const first = await db.supportSnapshot.findFirst({ where: { studentId: recovered.id }, orderBy: { date: "asc" } });
  await db.interventionRecord.create({
    data: {
      institutionId, studentId: recovered.id, createdById: teachers[0].userId, title: "Start small-group practice", factor: "academic_level", source: "EDUCATOR", status: "COMPLETED",
      description: "Two 30-minute algebra sessions a week with a peer tutor.", baselineScore: first?.score ?? 40, outcomeScore: latest.get(recovered.id)?.score ?? 10,
      outcomeNote: "Confidence and results are both up. Moving to a monthly check.", reviewAt: addDays(today, -6), closedAt: addDays(today, -6), createdAt: addDays(today, -48),
    },
  });

  // ── Learning plan for the demo student ──
  const mayaResult = latest.get(maya.id);
  if (mayaResult) {
    const upcoming = await db.examPaper.findMany({ where: { classSubject: { classId: maya.cls.id }, examination: { status: "SCHEDULED" } }, include: { classSubject: true } });
    const plan = buildPlan({
      goal: "Get Mathematics and Physics back above 70% by the term final", hoursPerWeek: 5, weeks: 4, focus: [], carryOver: [], locale: "en",
      subjects: subjects.map((s) => {
        const weak = mayaResult.weakSubjects.find((w) => w.name === s.name);
        const exam = upcoming.find((p) => p.classSubject.subjectId === s.id);
        return { id: s.id, name: s.name, percent: weak?.percent ?? 72, change: weak?.change ?? 0, examInDays: exam ? daysBetween(today, exam.date) : null };
      }),
      weakTopics: mayaResult.weakTopics,
    });
    await db.learningPlan.create({
      data: {
        studentId: maya.id, goal: "Get Mathematics and Physics back above 70% by the term final", hoursPerWeek: 5, weeks: 4, startsOn: addDays(today, -3), rationale: plan.rationale, provider: "rules",
        tasks: { create: plan.tasks.map((t, i) => ({ ...t, doneAt: i < 2 ? at(addDays(today, -1), 18) : null })) },
      },
    });
  }

  // ── Communication ──
  const lucia = await db.user.findUniqueOrThrow({ where: { email: "parent@northfield.example" } });
  const daniel = teachers[0].userId;
  const thread = await db.conversation.create({
    data: {
      institutionId, subject: "Maya and mathematics", studentId: maya.id, updatedAt: at(addDays(today, -1), 16),
      participants: { create: [{ userId: lucia.id, lastReadAt: at(addDays(today, -2), 9) }, { userId: daniel, lastReadAt: new Date() }] },
    },
  });
  await db.message.createMany({
    data: [
      { conversationId: thread.id, senderId: lucia.id, body: "Hello Mr Whitmore. Maya seems worried about mathematics lately. Is there something we can do at home?", createdAt: at(addDays(today, -2), 9) },
      { conversationId: thread.id, senderId: daniel, body: "Thank you for writing. Her last two tests dipped on quadratic equations, and she has missed a few mornings. Could we talk at the parent evening? I can also offer two short practice sessions a week.", createdAt: at(addDays(today, -1), 16) },
    ],
  });
  const second = await db.conversation.create({
    data: { institutionId, subject: "Question about the practice set", updatedAt: at(addDays(today, -1), 15), participants: { create: [{ userId: maya.userId ?? "", lastReadAt: new Date() }, { userId: daniel }] } },
  });
  await db.message.create({ data: { conversationId: second.id, senderId: maya.userId, body: "Hi sir, for question 3 do we have to use the formula, or can we factorise?", createdAt: at(addDays(today, -1), 15) } });

  const everyone = ["INSTITUTION_ADMIN", "TEACHER", "STUDENT", "GUARDIAN"] as const;
  await db.announcement.createMany({
    data: [
      { institutionId, authorId: admin.id, title: "Term 1 final timetable is out", body: "Dates, times and rooms are in the timetable under Exam papers. Please report any clash to the office this week.", audience: [...everyone], important: true, createdAt: at(addDays(today, -2), 10) },
      { institutionId, authorId: admin.id, title: "Parent and teacher evening", body: "Book a 15-minute slot by messaging your child's class teacher. The main hall opens at 16:00.", audience: ["TEACHER", "GUARDIAN"], createdAt: at(addDays(today, -4), 12) },
      { institutionId, authorId: daniel, classId: classes[0].id, title: "Quadratics revision at lunch", body: "Drop in to room 201 on Tuesday and Thursday at 12:50. Bring one question you got stuck on.", audience: ["STUDENT"], createdAt: at(addDays(today, -1), 9) },
    ],
  });
  const notices: Prisma.NotificationCreateManyInput[] = [
    { userId: lucia.id, type: "MESSAGE", title: "New message from Daniel Whitmore", body: "Maya and mathematics", href: `/messages/${thread.id}`, createdAt: at(addDays(today, -1), 16) },
    { userId: lucia.id, type: "FEE", title: "Tuition, term 2 is past due", body: "Part of the fee for Maya is still open.", href: "/fees", createdAt: at(addDays(today, -7), 9) },
    { userId: daniel, type: "MESSAGE", title: "New message from Maya Fernandes", body: "Question about the practice set", href: `/messages/${second.id}`, createdAt: at(addDays(today, -1), 15) },
    { userId: daniel, type: "SUPPORT", title: "Weekly support review is ready", body: "See which students would benefit from a check-in this week.", href: "/success", createdAt: at(addDays(today, -1), 7) },
    { userId: admin.id, type: "SYSTEM", title: "Progress Check needs mathematics marks", body: "Other subjects are complete. Results can be published once marks are in.", href: "/exams", createdAt: at(addDays(today, -1), 8) },
  ];
  for (const s of students) if (s.userId) notices.push({ userId: s.userId, type: "RESULT", title: "Unit Test 2 results are published", body: "Open your report card to see marks and grades.", href: `/report-card/${s.id}`, createdAt: at(addDays(today, -9), 15) });
  await db.notification.createMany({ data: notices });
  await db.auditLog.create({ data: { institutionId, actorId: admin.id, action: "demo.seeded", entity: "Institution", entityId: institutionId } });

  const counts = { teachers: teachers.length, students: students.length, guardians: GUARDIANS.length, attendance: attendance.length };
  console.log(`Seeded ${school.name} (${dayKey(today)}) in ${((Date.now() - started) / 1000).toFixed(1)}s`, counts);
  console.log("Support scores:", students.map((s) => `${s.firstName} ${latest.get(s.id)?.score}`).join(", "));
  await db.$disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
