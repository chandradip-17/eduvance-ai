import { ButtonLink } from "@/components/ui/button";
import { Avatar, Card, DescriptionList, Delta, EmptyState } from "@/components/ui/primitives";
import { formatDate, formatMoney, formatPercent, todayUtc } from "@/lib/utils";
import { assessStudents } from "@/server/academics";
import { feeTotals } from "@/server/analytics";
import { db } from "@/server/db";
import { studentScope } from "@/server/scope";
import type { Member } from "@/server/viewer";
import { LatestAnnouncements, RecentNotifications, UpcomingExams } from "./shared";

export async function GuardianView({ viewer }: { viewer: Member }) {
  const children = await db.student.findMany({ where: studentScope(viewer), include: { class: { include: { classTeacher: { include: { user: { select: { id: true, name: true } } } } } } }, orderBy: { firstName: "asc" } });
  if (children.length === 0) return <EmptyState title="No children linked yet">Ask the school office to link your account to your child.</EmptyState>;
  const today = todayUtc();
  const [results, cards] = await Promise.all([
    assessStudents(children.map((c) => c.id)),
    Promise.all(children.map(async (c) => {
      const [fees, open, nextFee, todayMark] = await Promise.all([
        feeTotals({ studentId: c.id }),
        db.assignment.count({ where: { classSubject: { classId: c.classId ?? "" }, status: "PUBLISHED", submissions: { none: { studentId: c.id } }, OR: [{ dueAt: { gte: new Date() } }, { allowLate: true }] } }),
        db.fee.findFirst({ where: { studentId: c.id, status: { in: ["PENDING", "PARTIAL"] } }, orderBy: { dueDate: "asc" } }),
        db.attendance.findFirst({ where: { studentId: c.id, sessionKey: "DAILY", date: today } }),
      ]);
      return { fees, open, nextFee, todayMark };
    })),
  ]);
  return (
    <div className="space-y-6">
      {children.map((c, i) => {
        const r = results.get(c.id);
        const { fees, open, nextFee, todayMark } = cards[i];
        const teacher = c.class?.classTeacher?.user;
        return (
          <Card key={c.id} aria-labelledby={`child-${c.id}`}>
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line p-5">
              <div className="flex items-center gap-3"><Avatar name={`${c.firstName} ${c.lastName}`} className="size-11 text-sm" /><div><h2 id={`child-${c.id}`} className="text-lg">{c.firstName} {c.lastName}</h2><p className="text-sm text-muted">{c.class?.name ?? "No class yet"}{teacher ? `, class teacher ${teacher.name}` : ""}</p></div></div>
              <div className="flex flex-wrap gap-2">
                <ButtonLink size="sm" variant="secondary" href={`/report-card/${c.id}`}>Report card</ButtonLink>
                {teacher && <ButtonLink size="sm" href={`/messages?to=${teacher.id}&student=${c.id}`}>Message teacher</ButtonLink>}
              </div>
            </div>
            <DescriptionList className="p-5 lg:grid-cols-5" items={[
              ["Today", todayMark ? { PRESENT: "In school", LATE: `Arrived late${todayMark.minutesLate ? ` by ${todayMark.minutesLate} min` : ""}`, ABSENT: "Marked absent", EXCUSED: "Excused" }[todayMark.status] : "Register not taken yet"],
              ["Attendance", formatPercent(r?.metrics.attendanceRate)],
              ["Latest exam average", <span key="a">{formatPercent(r?.metrics.latestAverage)}<span className="block text-sm font-normal"><Delta value={r?.metrics.academicChange ?? null} /></span></span>],
              ["Work to hand in", String(open)],
              ["Fees due", fees.outstanding > 0 ? <span key="f">{formatMoney(fees.outstanding, viewer.institution.currency)}{nextFee && <span className={`block text-sm font-normal ${nextFee.dueDate < today ? "text-bad-ink" : "text-muted"}`}>{nextFee.dueDate < today ? "Was due" : "Next due"} {formatDate(nextFee.dueDate)}</span>}</span> : "All paid"],
            ]} />
          </Card>
        );
      })}
      <div className="grid gap-6 xl:grid-cols-3"><RecentNotifications userId={viewer.id} /><UpcomingExams viewer={viewer} /><LatestAnnouncements viewer={viewer} /></div>
    </div>
  );
}
