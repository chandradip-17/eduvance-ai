"use client";

import { Table2 } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, LabelList, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";

/** Every chart ships with a legend for two or more series, a tooltip, and a table with the same numbers. */
export type Series = { key: string; label: string; color?: 1 | 2 | 3 | 4 };
type Row = { label: string } & Record<string, number | string | null>;
type Unit = "%" | "";

const colorOf = (s: Series, i: number) => `var(--chart-${s.color ?? i + 1})`;
const show = (v: unknown, unit: Unit) => (typeof v === "number" ? `${(Math.round(v * 10) / 10).toLocaleString("en")}${unit}` : "No data");
const compact = new Intl.NumberFormat("en", { notation: "compact" });
const axis = { tick: { fill: "var(--muted)", fontSize: 12 }, tickLine: false, axisLine: false } as const;

function Tip({ active, payload, label, unit }: { active?: boolean; payload?: readonly { name?: unknown; value?: unknown; color?: string; payload?: { fill?: string } }[]; label?: unknown; unit: Unit }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-control border border-line bg-surface px-3 py-2 text-sm text-ink shadow-card">
      <p className="font-semibold">{String(label)}</p>
      {payload.map((p, i) => (
        <p key={i} className="mt-0.5 flex items-center gap-2 text-muted">
          <span aria-hidden className="h-0.5 w-3 rounded" style={{ background: p.color }} />{String(p.name)}<span className="tabular ms-auto ps-3 font-semibold text-ink">{show(p.value, unit)}</span>
        </p>
      ))}
    </div>
  );
}

export function ChartCard({ title, description, series, data, unit = "", height = 260, kind, reference, domain, footer, className }: {
  title: string; description?: string; series: Series[]; data: Row[]; unit?: Unit; height?: number;
  kind: "line" | "area" | "bars" | "rows"; reference?: { value: number; label: string }; domain?: [number, number]; footer?: ReactNode; className?: string;
}) {
  const [asTable, setAsTable] = useState(false);
  const id = useId();
  const yDomain = domain ?? (unit === "%" ? [0, 100] : undefined);
  const line = reference && <ReferenceLine {...(kind === "rows" ? { x: reference.value } : { y: reference.value })} stroke="var(--muted)" strokeWidth={1.5} strokeDasharray="6 4" label={{ value: `${reference.label} ${reference.value}${unit}`, position: kind === "rows" ? "top" : "insideTopRight", fill: "var(--muted)", fontSize: 12 }} />;
  const tooltip = <Tooltip cursor={kind === "line" || kind === "area" ? { stroke: "var(--muted)", strokeWidth: 1 } : { fill: "var(--sunken)" }} content={(p) => <Tip active={p.active} payload={p.payload as never} label={p.label} unit={unit} />} />;
  const rowsHeight = kind === "rows" ? Math.max(120, data.length * 44 + 30) : height;

  return (
    <section aria-labelledby={id} className={cn("card flex min-w-0 flex-col p-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id={id} className="text-base">{title}</h2>
          {description && <p className="mt-1 text-sm text-muted">{description}</p>}
        </div>
        {data.length > 0 && (
          <Button variant="ghost" size="icon" className="no-print -me-2 -mt-2" aria-pressed={asTable} aria-label={asTable ? `Show ${title} as a chart` : `Show ${title} as a table`} title={asTable ? "Show chart" : "Show table"} onClick={() => setAsTable(!asTable)}><Table2 /></Button>
        )}
      </div>
      {series.length > 1 && !asTable && data.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
          {series.map((s, i) => <li key={s.key} className="flex items-center gap-2"><span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: colorOf(s, i) }} />{s.label}</li>)}
        </ul>
      )}
      <div className="mt-4 flex-1">
        {data.length === 0 ? (
          <p className="py-14 text-center text-sm text-muted">Nothing to plot yet. This chart fills in as records are added.</p>
        ) : asTable ? (
          <div className="max-h-72 overflow-auto" tabIndex={0} role="region" aria-label={`${title}, table`}>
            <table className="w-full text-sm">
              <thead><tr className="border-b border-line text-muted"><th scope="col" className="py-2 text-start font-semibold">Label</th>{series.map((s) => <th key={s.key} scope="col" className="py-2 ps-3 text-end font-semibold">{s.label}</th>)}</tr></thead>
              <tbody>{data.map((d) => <tr key={d.label} className="border-b border-line last:border-0"><th scope="row" className="py-1.5 text-start font-medium">{d.label}</th>{series.map((s) => <td key={s.key} className="tabular py-1.5 ps-3 text-end">{show(d[s.key], unit)}</td>)}</tr>)}</tbody>
            </table>
          </div>
        ) : (
          <div role="img" aria-label={`${title}. ${description ?? ""} Use the table button for exact values.`} style={{ height: rowsHeight }}>
            <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 480, height: rowsHeight }}>
              {kind === "line" ? (
                <LineChart data={data} margin={{ top: 12, right: 12, bottom: 0, left: -14 }} accessibilityLayer={false}>
                  <CartesianGrid vertical={false} stroke="var(--grid)" /><XAxis dataKey="label" {...axis} minTickGap={24} padding={data.length <= 5 ? { left: 32, right: 32 } : undefined} /><YAxis {...axis} domain={yDomain} allowDecimals={false} width={46} tickFormatter={(v: number) => compact.format(v)} />{tooltip}{line}
                  {series.map((s, i) => <Line key={s.key} name={s.label} dataKey={s.key} type="linear" stroke={colorOf(s, i)} strokeWidth={2} strokeLinecap="round" connectNulls dot={data.length <= 12 ? { r: 4, fill: colorOf(s, i), stroke: "var(--surface)", strokeWidth: 2 } : false} activeDot={{ r: 5, stroke: "var(--surface)", strokeWidth: 2 }} isAnimationActive={false} />)}
                </LineChart>
              ) : kind === "area" ? (
                <AreaChart data={data} margin={{ top: 12, right: 12, bottom: 0, left: -14 }} accessibilityLayer={false}>
                  <CartesianGrid vertical={false} stroke="var(--grid)" /><XAxis dataKey="label" {...axis} minTickGap={24} /><YAxis {...axis} domain={yDomain} allowDecimals={false} width={46} tickFormatter={(v: number) => compact.format(v)} />{tooltip}{line}
                  {series.map((s, i) => <Area key={s.key} name={s.label} dataKey={s.key} type="linear" stroke={colorOf(s, i)} strokeWidth={2} fill={colorOf(s, i)} fillOpacity={0.1} connectNulls isAnimationActive={false} />)}
                </AreaChart>
              ) : kind === "bars" ? (
                <BarChart data={data} margin={{ top: 16, right: 8, bottom: 0, left: -14 }} barGap={2} accessibilityLayer={false}>
                  <CartesianGrid vertical={false} stroke="var(--grid)" /><XAxis dataKey="label" {...axis} interval={0} height={34} tick={{ ...axis.tick, width: 64 } as object} /><YAxis {...axis} domain={yDomain} allowDecimals={false} width={46} tickFormatter={(v: number) => compact.format(v)} />{tooltip}{line}
                  {series.map((s, i) => <Bar key={s.key} name={s.label} dataKey={s.key} fill={colorOf(s, i)} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />)}
                </BarChart>
              ) : (
                <BarChart data={data} layout="vertical" margin={{ top: reference ? 18 : 0, right: 44, bottom: 0, left: 0 }} accessibilityLayer={false}>
                  <XAxis type="number" hide domain={yDomain ?? [0, "dataMax"]} /><YAxis type="category" dataKey="label" {...axis} width={128} />{tooltip}
                  {series.map((s, i) => (
                    <Bar key={s.key} name={s.label} dataKey={s.key} fill={colorOf(s, i)} maxBarSize={18} radius={[0, 4, 4, 0]} isAnimationActive={false}>
                      {data.map((d) => <Cell key={d.label} fill={colorOf(s, i)} />)}
                      <LabelList dataKey={s.key} position="right" formatter={(v: unknown) => (typeof v === "number" ? `${Math.round(v)}${unit}` : "")} style={{ fill: "var(--ink)", fontSize: 12, fontWeight: 600 }} />
                    </Bar>
                  ))}
                  {line}
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        )}
      </div>
      {footer && <div className="mt-3 border-t border-line pt-3 text-sm text-muted">{footer}</div>}
    </section>
  );
}
