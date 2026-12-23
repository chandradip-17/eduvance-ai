import { describe, expect, it } from "vitest";
import { assessSupport, attendanceRate, levelFor, outlook, suggestInterventions, type AttendanceMark, type SupportInput } from "@/lib/support-engine";

const days = (marks: AttendanceMark[]) => marks.map((status, i) => ({ date: `d${String(i).padStart(3, "0")}`, status }));
const many = (n: number, status: AttendanceMark) => Array<AttendanceMark>(n).fill(status);
const exam = (average: number, name = "Exam") => ({ name, date: "2026-01-01", average, subjects: [{ name: "Physics", percent: average }] });
const work = (submitted: boolean, late = false, percent: number | null = 80) => ({ subject: "Physics", topic: "Waves", submitted, late, percent });
const steady: SupportInput = { attendance: days(many(30, "PRESENT")), exams: [exam(82), exam(83), exam(84)], assignments: Array.from({ length: 6 }, () => work(true)) };

describe("student support engine", () => {
  it("scores a steady student at zero and names strengths", () => {
    const r = assessSupport(steady);
    expect(r.score).toBe(0);
    expect(r.level).toBe("ON_TRACK");
    expect(r.confidence).toBe(100);
    expect(r.strengths.length).toBeGreaterThan(1);
  });

  it("scores the worst case at 100 and never above", () => {
    const r = assessSupport({ attendance: days([...many(20, "PRESENT"), ...many(10, "ABSENT")]), exams: [exam(80), exam(78), exam(30)], assignments: Array.from({ length: 6 }, () => work(false, false, null)) });
    expect(r.score).toBe(100);
    expect(r.level).toBe("PRIORITY");
  });

  it("explains every point: factor points add up to the score when all signals exist", () => {
    const r = assessSupport({ attendance: days([...many(24, "PRESENT"), ...many(6, "ABSENT")]), exams: [exam(70), exam(60)], assignments: [work(true), work(false, false, null), work(true, true)] });
    expect(r.factors.reduce((n, f) => n + f.points, 0)).toBe(r.score);
    for (const f of r.factors) {
      expect(f.points).toBeLessThanOrEqual(f.maxPoints);
      expect(f.evidence).not.toBe("");
      expect(f.rule).not.toBe("");
    }
  });

  it("does not penalize missing data, but lowers confidence and says so", () => {
    const r = assessSupport({ attendance: [], exams: [], assignments: [] });
    expect(r.score).toBe(0);
    expect(r.confidence).toBe(0);
    expect(r.limitations.length).toBeGreaterThanOrEqual(3);
  });

  it("scales to the available signals", () => {
    const r = assessSupport({ attendance: days([...many(20, "PRESENT"), ...many(10, "ABSENT")]), exams: [], assignments: [] });
    expect(r.score).toBeGreaterThan(80);
    expect(r.limitations.join(" ")).toContain("scaled");
  });

  it("always states that records cannot show the reason", () => {
    expect(assessSupport(steady).limitations.join(" ")).toContain("Ask before you conclude");
  });

  it("goes down when attendance and results recover", () => {
    const before = assessSupport({ ...steady, exams: [exam(80), exam(55)], attendance: days([...many(20, "PRESENT"), ...many(6, "ABSENT"), ...many(4, "PRESENT")]) });
    const after = assessSupport({ ...steady, exams: [exam(80), exam(55), exam(76)], attendance: days(many(30, "PRESENT")) });
    expect(after.score).toBeLessThan(before.score);
  });

  it("counts late as attended and leaves excused days out", () => {
    expect(attendanceRate([{ status: "LATE" }, { status: "ABSENT" }, { status: "EXCUSED" }])).toBe(50);
    expect(attendanceRate([{ status: "EXCUSED" }])).toBeNull();
  });

  it("uses fixed level boundaries", () => {
    expect([0, 19, 20, 39, 40, 59, 60, 100].map(levelFor)).toEqual(["ON_TRACK", "ON_TRACK", "WATCH", "WATCH", "SUPPORT", "SUPPORT", "PRIORITY", "PRIORITY"]);
  });

  it("gives an outlook only with three exams, as a range inside 0 to 100", () => {
    expect(outlook([50, 60])).toBeNull();
    const up = outlook([90, 95, 100]);
    expect(up?.high).toBe(100);
    expect(up && up.low < up.high).toBe(true);
  });

  it("suggests support only for factors that contributed", () => {
    expect(suggestInterventions(assessSupport(steady))).toEqual([]);
    const list = suggestInterventions(assessSupport({ ...steady, assignments: Array.from({ length: 6 }, () => work(false, false, null)) }));
    expect(list.map((s) => s.factor)).toEqual(["coursework"]);
  });

  it("finds weak topics from graded work", () => {
    expect(assessSupport({ ...steady, assignments: [work(true, false, 40), work(true, false, 50)] }).weakTopics).toEqual([{ subject: "Physics", topic: "Waves", percent: 45 }]);
  });
});
