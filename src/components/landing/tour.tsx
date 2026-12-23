"use client";

import { AnimatePresence, motion } from "framer-motion";
import Image from "next/image";
import { Tabs } from "radix-ui";
import { useState } from "react";
import { cn } from "@/lib/utils";

const ROLES = [
  { key: "teacher", label: "Teacher", title: "Opens on who to talk to first", text: "Check-ins, today's lessons and ungraded work, for their own classes only." },
  { key: "student", label: "Student", title: "Opens on what to do next", text: "Work due, exam countdown and a study plan built from their own results." },
  { key: "parent", label: "Parent", title: "Opens on their child", text: "Attendance, results, assignments and fees, with teachers one message away." },
  { key: "admin", label: "Administrator", title: "Opens on the whole school", text: "Trends across classes, with the evidence and a suggested action for each." },
];

export function RoleTour() {
  const [role, setRole] = useState("teacher");
  const current = ROLES.find((r) => r.key === role) ?? ROLES[0];
  return (
    <Tabs.Root value={role} onValueChange={setRole} className="grid gap-8 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-12">
      <Tabs.List aria-label="Roles" className="flex gap-1 overflow-x-auto lg:flex-col">
        {ROLES.map((r) => (
          <Tabs.Trigger key={r.key} value={r.key} className={cn("rounded-control px-4 py-3 text-start font-display text-lg font-semibold whitespace-nowrap transition-colors", r.key === role ? "bg-rail text-white" : "text-muted hover:bg-sunken hover:text-ink")}>{r.label}</Tabs.Trigger>
        ))}
      </Tabs.List>
      <Tabs.Content value={role} forceMount className="min-w-0">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={role} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
            <h3 className="text-2xl">{current.title}</h3>
            <p className="mt-1.5 max-w-xl text-muted">{current.text}</p>
            <Image src={`/product/${role}.png`} alt={`${current.label} dashboard in the demo school`} width={1280} height={800} sizes="(min-width: 1024px) 860px, 100vw" className="mt-5 w-full rounded-card border border-line shadow-card" />
          </motion.div>
        </AnimatePresence>
      </Tabs.Content>
    </Tabs.Root>
  );
}
