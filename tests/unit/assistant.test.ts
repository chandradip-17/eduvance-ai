import { describe, expect, it } from "vitest";
import { buildInsights } from "@/lib/ai/insights";
import { CONCEPTS } from "@/lib/ai/knowledge";
import { answerOffline, detectIntent, INTENTS, pickQuestions, summarize, type AssistantContext } from "@/lib/ai/offline";
import { MESSAGES } from "@/lib/i18n/messages";

const student: AssistantContext = {
  audience: "student", exams: [{ exam: "Finals", subject: "Physics", className: "10-A", inDays: 9 }],
  student: { latestAverage: 61, attendanceRate: 92, weakSubjects: [{ name: "Physics", percent: 48, change: -12 }], weakTopics: [{ subject: "Physics", topic: "Electric circuits", percent: 41 }], openAssignments: [{ title: "Circuit lab", subject: "Physics", inDays: 3 }] },
};
const empty: AssistantContext = { audience: "student", exams: [], student: { latestAverage: null, attendanceRate: null, weakSubjects: [], weakTopics: [], openAssignments: [] } };
const teacher: AssistantContext = { audience: "educator", exams: [], topics: [{ topic: "Waves", subject: "Physics", className: "10-A", percent: 52 }], classes: [{ name: "10-A", students: 12, attendance: 88, average: 64, averageChange: -5, checkIns: 3, subjects: [{ subject: "Physics", average: 51, change: -8 }] }] };
const rand = () => 0.42;

describe("rule-based assistant", () => {
  it("uses the learner's own numbers", () => expect(answerOffline("What are my weak subjects?", student, "en", null, rand)).toMatch(/Electric circuits[\s\S]*41/));
  it("does not invent weaknesses without data", () => expect(answerOffline("What are my weak subjects?", empty, "en", "weak", rand)).not.toMatch(/\d+%/));
  it("admits what it does not know", () => expect(answerOffline("Explain the causes of the French Revolution", student, "en", null, rand)).toMatch(/Quadratic|Physics|circuits/i));
  it("plans around open work", () => expect(answerOffline("Make me a study plan", student, "en", null, rand)).toContain("Circuit lab"));
  it("gives educators class figures", () => expect(answerOffline("Analyze classroom performance", teacher, "en", null, rand)).toMatch(/10-A[\s\S]*64%/));
  it("recognizes every suggested prompt in every language", () => {
    const wrong = Object.entries(MESSAGES).flatMap(([locale, m]) => INTENTS.filter((i) => detectIntent(m.assistant.prompts[i]) !== i).map((i) => `${locale} ${i}: ${m.assistant.prompts[i]} -> ${detectIntent(m.assistant.prompts[i])}`));
    expect(wrong).toEqual([]);
  });
  it("answers every intent in every language without leaking a placeholder", () => {
    for (const locale of ["en", "hi", "bn", "es", "fr"] as const) for (const intent of INTENTS) for (const context of [student, empty, teacher]) {
      const reply = answerOffline("Explain electric circuits", context, locale, intent, rand);
      expect(reply.length, `${locale} ${intent}`).toBeGreaterThan(10);
      expect(reply, `${locale} ${intent}`).not.toMatch(/undefined|NaN|\[object|null/);
    }
  });
  it("summarizes with the author's own sentences", () => {
    const source = "Plants make sugar by photosynthesis in their leaves. Chlorophyll absorbs light energy for photosynthesis. The process uses water and carbon dioxide from the air. Oxygen leaves the leaves as a by-product of photosynthesis. Animals depend on that oxygen to breathe every day. My cousin likes football on Sunday mornings.";
    const r = summarize(source, 3);
    expect(r?.sentences).toHaveLength(2);
    for (const s of r?.sentences ?? []) expect(source).toContain(s);
    expect(summarize("Too short.")).toBeNull();
  });
  it("has questions with answers for every topic", () => { for (const c of CONCEPTS) for (const q of pickQuestions(c, 5, Math.random)) { expect(q.q).not.toBe(""); expect(q.a).not.toMatch(/NaN|undefined/); } });
});

describe("institution insights", () => {
  it("returns nothing alarming for an empty school", () => expect(JSON.stringify(buildInsights({ classes: [], finance: null, workload: [] } as never))).not.toMatch(/NaN|undefined/));
});
