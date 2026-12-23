import type { Field } from "@/components/form";
import type { Student } from "@/generated/prisma/client";
import { dayKey, todayUtc } from "@/lib/utils";

export function studentFields(classes: { id: string; name: string }[], s?: Student): Field[] {
  return [
    { name: "firstName", label: "First name", required: true, half: true, maxLength: 60, defaultValue: s?.firstName }, { name: "lastName", label: "Last name", required: true, half: true, maxLength: 60, defaultValue: s?.lastName },
    { name: "dateOfBirth", label: "Date of birth", type: "date", required: true, half: true, max: dayKey(todayUtc()), defaultValue: s ? dayKey(s.dateOfBirth) : undefined }, { name: "classId", label: "Class", type: "select", half: true, placeholder: "Place later", defaultValue: s?.classId, options: classes.map((c) => ({ value: c.id, label: c.name })) },
    { name: "email", label: "Email", type: "email", half: true, defaultValue: s?.email }, { name: "phone", label: "Phone", type: "tel", half: true, maxLength: 30, defaultValue: s?.phone }, { name: "address", label: "Address", maxLength: 200, defaultValue: s?.address },
    { name: "incomeBand", label: "Household income band", type: "select", placeholder: "Not provided", defaultValue: s?.incomeBand, help: "Used only to check scholarship rules. Families can decline to share it.", options: [1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: n === 1 ? "1, lowest" : n === 5 ? "5, highest" : String(n) })) },
  ];
}
