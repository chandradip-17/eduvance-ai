const BANDS = [
  [90, "A+", 4.0], [80, "A", 3.7], [70, "B", 3.0], [60, "C", 2.3], [50, "D", 1.7], [40, "E", 1.0], [0, "F", 0],
] as const;

export function gradeFor(percent: number): string {
  return (BANDS.find(([min]) => percent >= min) ?? BANDS[BANDS.length - 1])[1];
}

export function gradePoint(percent: number): number {
  return (BANDS.find(([min]) => percent >= min) ?? BANDS[BANDS.length - 1])[2];
}

export const GRADE_SCALE = BANDS.map(([min, grade]) => ({ min, grade }));

export type MarkRow = { marks: number | null; absent: boolean; maxMarks: number; passMarks: number };

/** An absent paper counts as zero. A paper with no mark entered is left out. */
export function summarizeMarks(rows: MarkRow[]) {
  const counted = rows.filter((r) => r.absent || r.marks !== null);
  const total = counted.reduce((sum, r) => sum + (r.absent ? 0 : (r.marks ?? 0)), 0);
  const max = counted.reduce((sum, r) => sum + r.maxMarks, 0);
  const percent = max === 0 ? null : (total / max) * 100;
  return {
    total,
    max,
    percent,
    grade: percent === null ? null : gradeFor(percent),
    passed: counted.length > 0 && counted.every((r) => !r.absent && (r.marks ?? 0) >= r.passMarks),
  };
}
