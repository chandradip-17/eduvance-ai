import { beforeAll, describe, expect, it } from "vitest";
import * as admin from "@/actions/admin";
import * as ai from "@/actions/ai";
import * as community from "@/actions/community";
import * as finance from "@/actions/finance";
import * as students from "@/actions/students";
import * as teaching from "@/actions/teaching";
import { GET as exportCsv } from "@/app/api/export/[type]/route";
import { GET as getFile } from "@/app/api/files/[id]/route";
import { GET as reportPdf } from "@/app/api/report-card/[studentId]/route";
import { GET as success } from "@/app/api/v1/students/[id]/success/route";
import type { FormAction } from "@/lib/action-state";
import { assistantContext } from "@/server/ai/context";
import { db } from "@/server/db";
import { reportCard } from "@/server/report-card";
import { classScope, classSubjectScope, contactScope, studentScope } from "@/server/scope";
import { ADMIN, as, PARENT, RIVAL, rivalSchool, run, STUDENT, SUPER, TEACHER, viewerOf } from "./helpers";

let rival: Awaited<ReturnType<typeof rivalSchool>>;
beforeAll(async () => { rival = await rivalSchool(); });
const ctx = <T extends object>(p: T) => ({ params: Promise.resolve(p) }) as never;
const get = (path: string) => new Request(`http://localhost${path}`);

describe("row-level scope", () => {
  it("shows an administrator every student of their own school only", async () => {
    const viewer = await viewerOf(ADMIN);
    const rows = await db.student.findMany({ where: studentScope(viewer) });
    expect(rows.length).toBeGreaterThanOrEqual(30);
    expect(rows).toHaveLength(await db.student.count({ where: { institutionId: viewer.institutionId } }));
    expect(rows.every((s) => s.institutionId !== rival.school.id)).toBe(true);
  });
  it("shows a rival administrator none of ours", async () => {
    const rows = await db.student.findMany({ where: studentScope(await viewerOf(RIVAL)) });
    expect(rows.map((s) => s.id)).toEqual([rival.student.id]);
  });
  it("shows a student only themselves, and a guardian only their children", async () => {
    expect(await db.student.count({ where: studentScope(await viewerOf(STUDENT)) })).toBe(1);
    const parent = await viewerOf(PARENT);
    expect((await db.student.findMany({ where: studentScope(parent) })).map((s) => s.id).sort()).toEqual([...parent.childIds].sort());
    expect(parent.childIds).toHaveLength(2);
  });
  it("shows the platform operator no school records at all", async () => {
    const v = await viewerOf(SUPER);
    expect(await db.student.count({ where: studentScope(v) })).toBe(0);
    expect(await db.class.count({ where: classScope(v) })).toBe(0);
    expect(await db.classSubject.count({ where: classSubjectScope(v) })).toBe(0);
    expect(await db.user.count({ where: contactScope(v) })).toBe(0);
  });
  it("lets a student message teachers and the office, but not other families", async () => {
    const roles = new Set((await db.user.findMany({ where: contactScope(await viewerOf(STUDENT)) })).map((u) => u.roleKey));
    expect([...roles].sort()).toEqual(["INSTITUTION_ADMIN", "TEACHER"]);
  });
  it("combines scope with an attacker-chosen id", async () => {
    const parent = await viewerOf(PARENT);
    const other = await db.student.findFirstOrThrow({ where: { institutionId: parent.institutionId, id: { notIn: parent.childIds } } });
    expect(await reportCard(parent, other.id)).toBeNull();
    expect(await reportCard(await viewerOf(ADMIN), rival.student.id)).toBeNull();
  });
});

describe("every action checks the caller", () => {
  const modules = { admin, ai, community, finance, students, teaching } as Record<string, Record<string, FormAction>>;
  const all = Object.entries(modules).flatMap(([m, actions]) => Object.entries(actions).map(([name, action]) => ({ name: `${m}.${name}`, action })));
  it(`refuses all ${all.length} actions when signed out`, async () => {
    await as(null);
    for (const { name, action } of all) expect((await run(action, {})).ok, name).toBe(false);
  });
  const matrix: Record<string, string[]> = {
    [STUDENT]: ["admin.", "students.", "teaching.saveMarks", "teaching.saveRegister", "teaching.gradeSubmission", "teaching.createExam", "teaching.setExamStatus", "teaching.addSlot", "teaching.createIntervention", "finance.recordPayment", "finance.adjustFee", "finance.payFee", "finance.decideApplication", "community.createAnnouncement", "community.verifyPortfolioItem", "ai.supportIdeas", "ai.institutionBrief"],
    [PARENT]: ["admin.", "students.", "teaching.", "finance.recordPayment", "finance.adjustFee", "finance.applyScholarship", "finance.decideApplication", "community.createAnnouncement", "community.savePortfolio", "ai.createPlan", "ai.supportIdeas"],
    [TEACHER]: ["admin.", "students.", "finance.", "teaching.createExam", "teaching.setExamStatus", "teaching.addSlot", "ai.institutionBrief", "ai.createPlan"],
    [SUPER]: ["students.", "teaching.", "finance.", "community.", "ai."],
  };
  for (const [email, blocked] of Object.entries(matrix)) {
    it(`refuses ${email.split("@")[0]} everything outside their role`, async () => {
      await as(email);
      for (const { name, action } of all.filter((a) => blocked.some((b) => a.name.startsWith(b)))) {
        const r = await run(action, {});
        expect(r.ok, name).toBe(false);
        expect(r.message, name).toMatch(/permission|session/i);
      }
    });
  }
});

describe("another school's ids", () => {
  it("cannot be read or changed by our administrator", async () => {
    await as(ADMIN);
    const tries: [string, FormAction, Record<string, string>][] = [
      ["update", students.updateStudent, { id: rival.student.id, firstName: "A", lastName: "B", dateOfBirth: "2010-01-01" }],
      ["status", students.setStudentStatus, { id: rival.student.id, status: "INACTIVE" }],
      ["guardian", students.addGuardian, { studentId: rival.student.id, name: "X", relation: "Aunt" }],
      ["fee", students.addStudentFee, { studentId: rival.student.id, title: "X", amount: "5", dueDate: "2030-01-01" }],
      ["class", admin.deleteClass, { id: rival.cls.id }],
    ];
    for (const [name, action, data] of tries) expect((await run(action, data)).ok, name).toBe(false);
    expect(await db.student.findUnique({ where: { id: rival.student.id } })).toMatchObject({ firstName: "Zoltan", status: "ACTIVE" });
    expect(await db.class.count({ where: { id: rival.cls.id } })).toBe(1);
  });
  it("cannot be used to place our student in their class", async () => {
    await as(ADMIN);
    const r = await run(students.createStudent, { firstName: "Test", lastName: "Person", dateOfBirth: "2010-02-02", classId: rival.cls.id });
    expect(r.ok).toBe(false);
  });
});

describe("api routes", () => {
  it("answers 401 signed out, 403 for the wrong role, 404 for out-of-scope ids", async () => {
    await as(null);
    expect((await exportCsv(get("/api/export/students"), ctx({ type: "students" }))).status).toBe(401);
    await as(STUDENT);
    expect((await exportCsv(get("/api/export/students"), ctx({ type: "students" }))).status).toBe(403);
    expect((await success(get("/x"), ctx({ id: (await viewerOf(STUDENT)).studentId ?? "" }))).status).toBe(403);
    await as(ADMIN);
    expect((await success(get("/x"), ctx({ id: rival.student.id }))).status).toBe(404);
    expect((await exportCsv(get("/x"), ctx({ type: "constructor" }))).status).toBe(404);
  });
  it("hides private contact details from a teacher's export", async () => {
    await as(TEACHER);
    const text = await (await exportCsv(get("/x"), ctx({ type: "students" }))).text();
    expect(text).toContain("studentNo");
    expect(text).not.toContain("dateOfBirth");
    await as(ADMIN);
    expect(await (await exportCsv(get("/x"), ctx({ type: "students" }))).text()).toContain("dateOfBirth");
  });
  it("keeps office documents away from learners, and all files away from other schools", async () => {
    const student = await viewerOf(STUDENT);
    await as(ADMIN);
    const saved = await run(students.uploadDocument, { studentId: student.studentId ?? "", label: "Record", file: new File(["Confidential note for staff"], "note.txt", { type: "text/plain" }) });
    expect(saved).toMatchObject({ ok: true });
    const file = await db.fileAsset.findFirstOrThrow({ where: { studentId: student.studentId, label: "Record" }, orderBy: { createdAt: "desc" } });
    expect(await db.fileBlob.count({ where: { storageKey: file.storageKey } }), "contents are in the database").toBe(1);
    const ok = await getFile(get("/x"), ctx({ id: file.id }));
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-disposition")).toMatch(/^attachment/);
    expect(await ok.text()).toContain("Confidential");
    for (const email of [STUDENT, PARENT, RIVAL]) { await as(email); expect((await getFile(get("/x"), ctx({ id: file.id }))).status, email).toBe(404); }
    await as(ADMIN);
    expect((await run(students.deleteDocument, { id: file.id })).ok).toBe(true);
    expect((await getFile(get("/x"), ctx({ id: file.id }))).status).toBe(404);
    expect(await db.fileBlob.count({ where: { storageKey: file.storageKey } }), "contents are deleted too").toBe(0);
  });
  it("makes a real PDF report card for the family", async () => {
    await as(PARENT);
    const r = await reportPdf(get("/x"), ctx({ studentId: (await viewerOf(PARENT)).childIds[0] }));
    expect(r.status).toBe(200);
    expect(Buffer.from(await r.arrayBuffer()).subarray(0, 5).toString()).toBe("%PDF-");
  });
});

describe("AI context", () => {
  it("holds no names, emails or ids of any person", async () => {
    const people = await db.user.findMany({ select: { id: true, name: true, email: true } });
    const pupils = await db.student.findMany({ select: { id: true, firstName: true, lastName: true, studentNo: true } });
    for (const email of [STUDENT, TEACHER, ADMIN]) {
      const words = JSON.stringify(await assistantContext(await viewerOf(email)));
      for (const p of people) for (const v of [p.id, p.name, p.email]) expect(words.includes(v), `${email}: ${v}`).toBe(false);
      for (const p of pupils) for (const v of [p.id, p.studentNo, `${p.firstName} ${p.lastName}`]) expect(words.includes(v), `${email}: ${v}`).toBe(false);
    }
  });
});
