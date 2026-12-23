import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { listHref, PAGE_SIZE, type ListState } from "@/lib/list";
import { cn } from "@/lib/utils";
import { ButtonLink } from "./ui/button";

export type Column<T> = { key: string; header: string; sort?: boolean; align?: "end"; cell: (row: T) => ReactNode };

export function DataTable<T extends { id: string }>({ caption, columns, rows, state, empty }: {
  caption: string; columns: Column<T>[]; rows: T[]; state?: ListState; empty: ReactNode;
}) {
  if (rows.length === 0) return <>{empty}</>;
  return (
    <table role="table" className="stack w-full text-sm">
      <caption className="sr-only">{caption}</caption>
      <thead role="rowgroup">
        <tr role="row" className="border-b border-line text-start">
          {columns.map((c) => {
            const active = state?.sort === c.key;
            const Icon = !active ? ChevronsUpDown : state?.dir === "asc" ? ArrowUp : ArrowDown;
            return (
              <th key={c.key} role="columnheader" scope="col" aria-sort={active ? (state?.dir === "asc" ? "ascending" : "descending") : undefined}
                className={cn("px-4 py-3 text-start font-semibold text-muted first:ps-5 last:pe-5", c.align === "end" && "text-end")}>
                {c.sort && state ? (
                  <Link href={listHref(state, { sort: c.key, dir: active && state.dir === "asc" ? "desc" : "asc", page: 1 })} scroll={false} className="inline-flex items-center gap-1 hover:text-ink">
                    {c.header}<Icon className="size-3.5" aria-hidden />
                  </Link>
                ) : c.header}
              </th>
            );
          })}
        </tr>
      </thead>
      <tbody role="rowgroup">
        {rows.map((row) => (
          <tr role="row" key={row.id} className="border-b border-line last:border-0 hover:bg-sunken/60">
            {columns.map((c) => (
              <td role="cell" key={c.key} data-label={c.header} className={cn("px-4 py-3 align-middle first:ps-5 last:pe-5", c.align === "end" && "tabular text-end")}>{c.cell(row)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Pagination({ state, total }: { state: ListState; total: number }) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const from = total === 0 ? 0 : (state.page - 1) * PAGE_SIZE + 1;
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3 text-sm">
      <p className="text-muted">{total === 0 ? "No results" : `${from} to ${Math.min(total, state.page * PAGE_SIZE)} of ${total}`}</p>
      {pages > 1 && (
        <div className="flex items-center gap-2">
          <ButtonLink variant="secondary" size="sm" scroll={false} aria-disabled={state.page <= 1 || undefined} tabIndex={state.page <= 1 ? -1 : undefined} href={listHref(state, { page: Math.max(1, state.page - 1) })}>Previous</ButtonLink>
          <span className="text-muted">Page {state.page} of {pages}</span>
          <ButtonLink variant="secondary" size="sm" scroll={false} aria-disabled={state.page >= pages || undefined} tabIndex={state.page >= pages ? -1 : undefined} href={listHref(state, { page: Math.min(pages, state.page + 1) })}>Next</ButtonLink>
        </div>
      )}
    </nav>
  );
}
