import { formatDate, formatPercent } from "@/lib/utils";
import { apiMember, missing } from "@/server/http";
import { pdfResponse, renderPdf } from "@/server/pdf";
import { reportCard } from "@/server/report-card";

export async function GET(request: Request, { params }: RouteContext<"/api/report-card/[studentId]">) {
  const { viewer, response } = await apiMember("exams.view");
  if (response) return response;
  const data = await reportCard(viewer, (await params).studentId);
  const wanted = new URL(request.url).searchParams.get("exam");
  const exam = data?.exams.find((e) => e.id === wanted) ?? (wanted ? undefined : data?.exams[0]);
  if (!data || !exam) return missing();
  const { student } = data;
  const bytes = await renderPdf({
    school: viewer.institution.name, title: "Report card", subtitle: `${exam.name}, ${exam.term}, ${formatDate(exam.date)}`,
    facts: [["Student", `${student.firstName} ${student.lastName}`], ["Student number", student.studentNo], ["Class", student.class?.name ?? "Not placed"], ["Class teacher", student.class?.classTeacher?.user.name ?? "Not assigned"], ["Total", `${exam.summary.total} of ${exam.summary.max}`], ["Average and grade", `${formatPercent(exam.summary.percent)}, ${exam.summary.grade ?? "none"}`]],
    table: { headers: ["Subject", "Marks", "Percent", "Grade", "Remark"], widths: [130, 85, 60, 50, 170], rows: exam.rows.map((r) => [r.subject, r.absent ? "Absent" : r.marks === null ? "Pending" : `${r.marks} of ${r.maxMarks}`, formatPercent(r.percent), r.grade ?? "", r.remarks ?? ""]) },
    notes: [`Published ${exam.publishedAt ? formatDate(exam.publishedAt) : ""}. An absent paper counts as zero in the average.`],
  });
  return pdfResponse(bytes, `report-card-${student.studentNo}`);
}
