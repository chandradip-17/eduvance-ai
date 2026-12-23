export type Slot = {
  id: string;
  dayOfWeek: number;
  startMinute: number;
  endMinute: number;
  room: string;
  classId: string;
  className: string;
  teacherId: string | null;
  teacherName: string | null;
  subjectName: string;
};

export type Conflict = { kind: "class" | "teacher" | "room"; message: string; slotIds: [string, string] };

export const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function formatMinute(minute: number): string {
  return `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
}

export function parseTime(value: string): number {
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
}

/** Two slots clash when they overlap on the same day and share a class, teacher or room. */
export function conflictsBetween(a: Slot, b: Slot): Conflict[] {
  if (a.dayOfWeek !== b.dayOfWeek || a.startMinute >= b.endMinute || b.startMinute >= a.endMinute) return [];
  const when = `${DAYS[a.dayOfWeek - 1]} ${formatMinute(Math.max(a.startMinute, b.startMinute))}`;
  const pair: [string, string] = [a.id, b.id];
  const found: Conflict[] = [];
  if (a.classId === b.classId) {
    found.push({ kind: "class", slotIds: pair, message: `${a.className} has ${a.subjectName} and ${b.subjectName} at the same time, ${when}.` });
  }
  if (a.teacherId && a.teacherId === b.teacherId) {
    found.push({ kind: "teacher", slotIds: pair, message: `${a.teacherName} is booked for ${a.className} and ${b.className}, ${when}.` });
  }
  if (a.room.trim().toLowerCase() === b.room.trim().toLowerCase()) {
    found.push({ kind: "room", slotIds: pair, message: `Room ${a.room} is booked for ${a.className} and ${b.className}, ${when}.` });
  }
  return found;
}

export function findConflicts(slots: Slot[]): Conflict[] {
  return slots.flatMap((a, i) => slots.slice(i + 1).flatMap((b) => conflictsBetween(a, b)));
}
