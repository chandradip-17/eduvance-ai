export type SearchParams = Record<string, string | string[] | undefined>;
export const PAGE_SIZE = 12;

export type ListState = { q: string; page: number; sort: string; dir: "asc" | "desc"; filters: Record<string, string>; path: string };

/** Reads list state from the URL. Unknown sort keys fall back to the default, so they never reach a query. */
export function readList(path: string, params: SearchParams, options: { sorts: string[]; dir?: "asc" | "desc"; filters?: string[] }): ListState {
  const one = (key: string) => {
    const v = params[key];
    return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
  };
  return {
    path,
    q: one("q").slice(0, 100),
    page: Math.min(10_000, Math.max(1, Number.parseInt(one("page"), 10) || 1)),
    sort: options.sorts.includes(one("sort")) ? one("sort") : options.sorts[0],
    dir: one("dir") === "asc" || one("dir") === "desc" ? (one("dir") as "asc" | "desc") : (options.dir ?? "asc"),
    filters: Object.fromEntries((options.filters ?? []).map((f) => [f, one(f).slice(0, 60)])),
  };
}

export function listHref(state: ListState, change: Record<string, string | number | undefined>): string {
  const params = new URLSearchParams();
  const next: Record<string, string | number | undefined> = { q: state.q, sort: state.sort, dir: state.dir, ...state.filters, page: state.page, ...change };
  for (const [k, v] of Object.entries(next)) if (v !== undefined && v !== "" && !(k === "page" && Number(v) === 1)) params.set(k, String(v));
  return `${state.path}?${params}`;
}
