import { describe, expect, it } from "vitest";
import { findPatterns, type PatternRow } from "@/lib/attendance-patterns";
import { parseCsv, toCsv } from "@/lib/csv";
import { gradeFor, summarizeMarks } from "@/lib/grading";
import { MESSAGES } from "@/lib/i18n/messages";
import { listHref, readList } from "@/lib/list";
import { navFor } from "@/lib/nav";
import { can, PERMISSIONS } from "@/lib/permissions";
import { buildPlan, type PlannerInput } from "@/lib/planner";
import { checkRules } from "@/lib/scholarships";
import { conflictsBetween, findConflicts, parseTime, type Slot } from "@/lib/timetable";
import { inspectFile } from "@/lib/file-type";

describe("grading", () => {
  it("grades on the boundary", () => expect([100, 90, 89.9, 40, 39.9, 0].map(gradeFor)).toEqual(["A+", "A+", "A", "E", "F", "F"]));
  it("counts an absence as zero and skips papers with no mark yet", () => {
    const base = { maxMarks: 100, passMarks: 40 };
    const r = summarizeMarks([{ ...base, marks: 80, absent: false }, { ...base, marks: null, absent: true }, { ...base, marks: null, absent: false }]);
    expect(r).toMatchObject({ total: 80, max: 200, percent: 40, passed: false });
  });
  it("has no percentage without marks", () => expect(summarizeMarks([]).percent).toBeNull());
});

describe("timetable conflicts", () => {
  const slot = (over: Partial<Slot>): Slot => ({ id: "a", dayOfWeek: 1, startMinute: 540, endMinute: 585, room: "201", classId: "c1", className: "10-A", teacherId: "t1", teacherName: "Teacher", subjectName: "Physics", ...over });
  it("reports class, teacher and room clashes", () => expect(conflictsBetween(slot({}), slot({ id: "b" })).map((c) => c.kind).sort()).toEqual(["class", "room", "teacher"]));
  it("allows back-to-back lessons and other days", () => expect(findConflicts([slot({}), slot({ id: "b", startMinute: 585, endMinute: 630 }), slot({ id: "c", dayOfWeek: 2 })])).toEqual([]));
  it("does not treat two unassigned teachers as one person", () => expect(conflictsBetween(slot({ teacherId: null }), slot({ id: "b", teacherId: null, classId: "c2", room: "9" }))).toEqual([]));
  it("reads times", () => expect(parseTime("09:45")).toBe(585));
});

describe("attendance patterns", () => {
  const dates = Array.from({ length: 28 }, (_, i) => new Date(Date.UTC(2026, 1, 2 + i))).filter((d) => d.getUTCDay() % 6 !== 0).map((d) => d.toISOString().slice(0, 10));
  const row = (n: number, date: string, status: PatternRow["status"], session: PatternRow["session"] = "DAILY"): PatternRow => ({ studentId: `s${n}`, studentName: `Student ${n}`, classId: "c", className: "10-A", date, status, session, subject: session === "SUBJECT" ? "Physics" : undefined });
  const normal = dates.flatMap((d) => Array.from({ length: 10 }, (_, n) => row(n, d, "PRESENT")));
  const withMarks = (test: (n: number, date: string, i: number) => PatternRow["status"] | null) => normal.map((r) => ({ ...r, status: test(Number(r.studentId.slice(1)), r.date, dates.indexOf(r.date)) ?? r.status }));
  const kinds = (rows: PatternRow[]) => findPatterns(rows).map((f) => f.kind);
  it("stays quiet on normal data", () => expect(findPatterns(normal)).toEqual([]));
  it("finds an open run of absences", () => expect(kinds(withMarks((n, _d, i) => (n === 1 && i >= dates.length - 3 ? "ABSENT" : null)))).toContain("streak"));
  it("finds absences on one weekday", () => expect(kinds(withMarks((n, d) => (n === 2 && new Date(d).getUTCDay() === 1 ? "ABSENT" : null)))).toContain("weekday"));
  it("finds an unusual class day", () => expect(kinds(withMarks((n, _d, i) => (i === 5 && n < 5 ? "ABSENT" : null)))).toEqual(["class_day"]));
  it("finds lessons missed after morning registration", () => expect(kinds([...normal, row(3, dates[0], "ABSENT", "SUBJECT"), row(3, dates[1], "ABSENT", "SUBJECT")])).toEqual(["missed_lessons"]));
});

describe("csv", () => {
  it("round-trips commas, quotes, line breaks and other scripts", () => {
    const value = 'Räu, "ber"\nঅন্বেষা';
    expect(parseCsv(toCsv(["name", "n"], [[value, 3]]))).toEqual([{ name: value, n: "3" }]);
  });
  it("stops spreadsheet formulas in exported text", () => expect(toCsv(["a"], [["=HYPERLINK(1)"], ["@x"]])).toContain("'=HYPERLINK(1)"));
  it("handles an empty file", () => expect(parseCsv("")).toEqual([]));
});

describe("permissions and navigation", () => {
  it("keeps the platform operator out of every school module", () => {
    const allowed = (Object.keys(PERMISSIONS) as (keyof typeof PERMISSIONS)[]).filter((p) => can("SUPER_ADMIN", p));
    expect(allowed.sort()).toEqual(["account.self", "audit.view", "platform.manage"]);
  });
  it("never lets learners or guardians mark, grade, bill or see support scores", () => {
    for (const role of ["STUDENT", "GUARDIAN"] as const) for (const p of ["attendance.mark", "exams.mark", "assignments.manage", "fees.manage", "success.view", "students.view", "analytics.view", "users.manage"] as const) expect(can(role, p), `${role} ${p}`).toBe(false);
  });
  it("gives every role a menu", () => {
    for (const role of ["SUPER_ADMIN", "INSTITUTION_ADMIN", "TEACHER", "STUDENT", "GUARDIAN"] as const) expect(navFor(role, MESSAGES.en).flatMap((g) => g.items).length).toBeGreaterThan(3);
  });
});

describe("translations", () => {
  const paths = (value: unknown, prefix = ""): string[] => (value && typeof value === "object" ? Object.entries(value).flatMap(([k, v]) => paths(v, `${prefix}.${k}`)) : [prefix]);
  it("covers the same keys in all five languages, with no blanks", () => {
    const expected = paths(MESSAGES.en).sort();
    for (const [locale, messages] of Object.entries(MESSAGES)) {
      expect(paths(messages).sort(), locale).toEqual(expected);
      expect(JSON.stringify(messages), locale).not.toContain('""');
    }
  });
});

describe("list state", () => {
  it("ignores unknown sort keys and bad pages", () => expect(readList("/x", { sort: "passwordHash", page: "-4", dir: "drop" }, { sorts: ["name"] })).toMatchObject({ sort: "name", page: 1, dir: "asc" }));
  it("keeps filters in links", () => expect(listHref(readList("/x", { q: "a b", f: "1" }, { sorts: ["name"], filters: ["f"] }), { page: 2 })).toBe("/x?q=a+b&sort=name&dir=asc&f=1&page=2"));
});

describe("study planner", () => {
  const input: PlannerInput = { goal: "g", hoursPerWeek: 3, weeks: 4, focus: [], locale: "en", weakTopics: [{ subject: "Physics", topic: "Waves" }], carryOver: [], subjects: [{ id: "p", name: "Physics", percent: 40, change: -10, examInDays: 10 }, { id: "e", name: "English", percent: 90, change: 2, examInDays: null }] };
  const count = (id: string, i = input) => buildPlan(i).tasks.filter((t) => t.subjectId === id).length;
  it("fits the hours the learner has", () => { for (let w = 1; w <= 4; w++) expect(buildPlan(input).tasks.filter((t) => t.week === w).reduce((n, t) => n + t.minutes, 0)).toBeLessThanOrEqual(180); });
  it("gives the weaker subject more time without dropping the other", () => { expect(count("p")).toBeGreaterThan(count("e")); expect(count("e")).toBeGreaterThan(0); });
  it("respects the learner's own focus", () => expect(count("e", { ...input, focus: ["e"] })).toBeGreaterThan(count("e")));
  it("moves unfinished work to week one", () => expect(buildPlan({ ...input, carryOver: [{ subjectId: "p", title: "Old", detail: "", minutes: 45 }] }).tasks[0]).toMatchObject({ week: 1, title: "Old" }));
  it("writes in every language", () => { const titles = (["en", "hi", "bn", "es", "fr"] as const).map((locale) => buildPlan({ ...input, locale }).rationale); expect(new Set(titles).size).toBe(5); });
});

describe("scholarship rules", () => {
  const rules = { minAverage: 80, minAttendance: 90, maxIncomeBand: 2, grades: [10], deadline: new Date() };
  it("matches only when every rule is met", () => expect(checkRules(rules, { average: 80, attendance: 90, incomeBand: 2, grade: 10 }).outcome).toBe("match"));
  it("says unknown instead of guessing", () => expect(checkRules(rules, { average: 85, attendance: 95, incomeBand: null, grade: 10 }).outcome).toBe("unknown"));
  it("does not round a near miss up", () => {
    const r = checkRules(rules, { average: 79.9, attendance: 95, incomeBand: 1, grade: 10 });
    expect(r.outcome).toBe("no");
    expect(r.checks[1].record).toBe("79%");
  });
});

describe("upload inspection", () => {
  it("trusts the bytes, not the name", () => {
    expect(inspectFile(Buffer.from("%PDF-1.7"), "x.exe")?.ext).toBe("pdf");
    expect(inspectFile(Buffer.from("<script>alert(1)</script>"), "x.pdf")).toBeNull();
    expect(inspectFile(Buffer.from("MZ\0\0"), "x.txt")).toBeNull();
    expect(inspectFile(Buffer.from("<svg onload=alert(1)>"), "x.svg")).toBeNull();
  });
});
