import { Plus, School } from "lucide-react";
import type { Metadata } from "next";
import { assignSubject, deleteClass, saveClass, saveCourse, saveSubject } from "@/actions/admin";
import { DataTable } from "@/components/data-table";
import { ActionButton, FormDialog, type Field } from "@/components/form";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui/primitives";
import { db } from "@/server/db";
import { requireMember } from "@/server/viewer";

export const metadata: Metadata = { title: "Classes and subjects" };

export default async function AcademicsPage() {
  const viewer = await requireMember("academics.manage");
  const where = { institutionId: viewer.institutionId };
  const [classes, subjects, courses, teachers] = await Promise.all([
    db.class.findMany({ where, include: { classTeacher: { include: { user: true } }, subjects: { include: { subject: true, teacher: { include: { user: true } } }, orderBy: { subject: { name: "asc" } } }, _count: { select: { students: { where: { status: "ACTIVE" } } } } }, orderBy: [{ grade: "asc" }, { section: "asc" }] }),
    db.subject.findMany({ where, include: { course: true }, orderBy: { name: "asc" } }),
    db.course.findMany({ where, include: { _count: { select: { enrollments: { where: { status: "ACTIVE" } }, subjects: true } } }, orderBy: { name: "asc" } }),
    db.teacher.findMany({ where: { ...where, user: { status: "ACTIVE" } }, include: { user: true }, orderBy: { user: { name: "asc" } } }),
  ]);
  const teacherOptions = teachers.map((t) => ({ value: t.id, label: t.user.name }));
  const classFields = (c?: (typeof classes)[number]): Field[] => [
    { name: "name", label: "Class name", required: true, defaultValue: c?.name, placeholder: "Grade 10-C" }, { name: "grade", label: "Grade", type: "number", required: true, half: true, min: 1, max: 13, defaultValue: c?.grade }, { name: "section", label: "Section", required: true, half: true, maxLength: 10, defaultValue: c?.section },
    { name: "room", label: "Home room", half: true, defaultValue: c?.room }, { name: "capacity", label: "Places", type: "number", required: true, half: true, min: 1, max: 200, defaultValue: c?.capacity ?? 40 }, { name: "classTeacherId", label: "Class teacher", type: "select", options: teacherOptions, defaultValue: c?.classTeacherId },
  ];
  return (
    <>
      <PageHeader title="Classes and subjects" description="The structure behind registers, timetables, exams and assignments."><FormDialog label="Add class" icon={<Plus aria-hidden />} title="Add a class" action={saveClass} submitLabel="Save class" fields={classFields()} /></PageHeader>
      <div className="space-y-6">
        {classes.length === 0 && <Card><EmptyState icon={School} title="Add your first class">Then add subjects and choose who teaches them.</EmptyState></Card>}
        <div className="grid items-start gap-6 xl:grid-cols-2">
          {classes.map((c) => (
            <Card key={c.id}>
              <CardHeader title={c.name} description={`${c._count.students} of ${c.capacity} places. ${c.classTeacher ? `Class teacher ${c.classTeacher.user.name}.` : "No class teacher yet."}`} action={<div className="flex gap-1"><FormDialog label="Edit" triggerVariant="ghost" triggerSize="sm" title={`Edit ${c.name}`} action={saveClass} hidden={{ id: c.id }} submitLabel="Save class" fields={classFields(c)} /><ActionButton action={deleteClass} data={{ id: c.id }} label="Delete" variant="ghost" danger confirm={{ title: `Delete ${c.name}?`, description: "This works only for a class with no students, exams or assignments.", label: "Delete class" }} /></div>} />
              <ul className="mt-3 divide-y divide-line border-t border-line">{c.subjects.map((s) => <li key={s.id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm"><span className="font-semibold">{s.subject.name}</span><span className="flex items-center gap-3 text-muted">{s.teacher?.user.name ?? "No teacher yet"}<FormDialog label="Change" triggerVariant="link" triggerSize="sm" title={`${s.subject.name} in ${c.name}`} action={assignSubject} hidden={{ classId: c.id, subjectId: s.subjectId }} submitLabel="Save" fields={[{ name: "teacherId", label: "Teacher", type: "select", options: teacherOptions, defaultValue: s.teacherId }]} /></span></li>)}</ul>
              <div className="border-t border-line p-4"><FormDialog label="Add subject to class" triggerVariant="secondary" triggerSize="sm" title={`Add a subject to ${c.name}`} action={assignSubject} hidden={{ classId: c.id }} submitLabel="Add subject" fields={[{ name: "subjectId", label: "Subject", type: "select", required: true, options: subjects.filter((s) => !c.subjects.some((x) => x.subjectId === s.id)).map((s) => ({ value: s.id, label: s.name })) }, { name: "teacherId", label: "Teacher", type: "select", options: teacherOptions }]} /></div>
            </Card>
          ))}
        </div>
        <div className="grid items-start gap-6 xl:grid-cols-2">
          <Card><CardHeader title="Subjects" action={<FormDialog label="Add subject" triggerSize="sm" triggerVariant="secondary" title="Add a subject" action={saveSubject} submitLabel="Add subject" fields={[{ name: "name", label: "Name", required: true }, { name: "code", label: "Code", required: true, half: true, maxLength: 12 }, { name: "courseId", label: "Part of course", type: "select", half: true, options: courses.map((c) => ({ value: c.id, label: c.name })) }]} />} /><div className="mt-3"><DataTable caption="Subjects" rows={subjects} empty={<EmptyState title="No subjects yet" />} columns={[{ key: "name", header: "Subject", cell: (s) => <span className="font-semibold">{s.name}</span> }, { key: "code", header: "Code", cell: (s) => s.code }, { key: "course", header: "Course", cell: (s) => s.course?.name ?? <span className="text-muted">None</span> }]} /></div></Card>
          <Card><CardHeader title="Courses" action={<FormDialog label="Add course" triggerSize="sm" triggerVariant="secondary" title="Add a course" action={saveCourse} submitLabel="Add course" fields={[{ name: "name", label: "Name", required: true }, { name: "code", label: "Code", required: true, maxLength: 12 }, { name: "description", label: "Description", type: "textarea", maxLength: 300 }]} />} /><div className="mt-3"><DataTable caption="Courses" rows={courses} empty={<EmptyState title="No courses yet" />} columns={[{ key: "name", header: "Course", cell: (c) => <span className="font-semibold">{c.name}</span> }, { key: "subjects", header: "Subjects", align: "end", cell: (c) => c._count.subjects }, { key: "students", header: "Enrolled", align: "end", cell: (c) => c._count.enrollments }]} /></div></Card>
        </div>
      </div>
    </>
  );
}
