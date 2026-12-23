/** Scholarship rules are checked in the open: every rule shows what it needs and what the record says. */
export type ScholarshipRules = { minAverage: number | null; minAttendance: number | null; maxIncomeBand: number | null; grades: number[]; deadline: Date };
export type LearnerFacts = { average: number | null; attendance: number | null; incomeBand: number | null; grade: number | null };
export type RuleCheck = { rule: string; record: string; met: boolean | null };

export function checkRules(s: ScholarshipRules, f: LearnerFacts): { checks: RuleCheck[]; outcome: "match" | "unknown" | "no" } {
  const checks: RuleCheck[] = [];
  if (s.grades.length > 0) checks.push({ rule: `Grade ${s.grades.join(", ")}`, record: f.grade === null ? "No class recorded" : `Grade ${f.grade}`, met: f.grade === null ? null : s.grades.includes(f.grade) });
  if (s.minAverage !== null) checks.push({ rule: `Latest exam average of ${s.minAverage}% or more`, record: f.average === null ? "No published exam" : `${Math.floor(f.average)}%`, met: f.average === null ? null : f.average >= s.minAverage });
  if (s.minAttendance !== null) checks.push({ rule: `Attendance of ${s.minAttendance}% or more`, record: f.attendance === null ? "No register yet" : `${Math.floor(f.attendance)}%`, met: f.attendance === null ? null : f.attendance >= s.minAttendance });
  if (s.maxIncomeBand !== null) checks.push({ rule: `Household income band ${s.maxIncomeBand} or lower`, record: f.incomeBand === null ? "Not on file. Ask the school office." : `Band ${f.incomeBand}`, met: f.incomeBand === null ? null : f.incomeBand <= s.maxIncomeBand });
  const outcome = checks.some((c) => c.met === false) ? "no" : checks.some((c) => c.met === null) ? "unknown" : "match";
  return { checks, outcome };
}
