// What a call to the jobs worker may ask for. Only callers with the worker key get here (../../_shared/workerKey.ts);
// every number they send is still capped, and the database's claim functions add their own rate caps on top.
// No Deno or Node imports.

export const TASKS = ["vc", "ats", "tag", "refresh", "people", "hn-companies", "careers", "search"] as const;
export type Task = (typeof TASKS)[number];

/** Default and largest `limit` for the tasks that take one. */
const LIMITS = {
  ats: { fallback: 20, max: 25 }, tag: { fallback: 200, max: 300 }, refresh: { fallback: 25, max: 25 },
  careers: { fallback: 10, max: 10 }, search: { fallback: 10, max: 10 },
} as const;
/** How far into the list a dry careers or search run may start its sample. */
const OFFSET_MAX = 10_000;

export function readTask(body: unknown): Task | null {
  const t = body && typeof body === "object" && !Array.isArray(body) ? (body as { task?: unknown }).task : undefined;
  return TASKS.find((x) => x === t) ?? null;
}

export function pickLimit(task: keyof typeof LIMITS, v: unknown): number {
  const { fallback, max } = LIMITS[task];
  return Number.isInteger(v) ? Math.min(Math.max(v as number, 1), max) : fallback;
}

/** `dry` as sent: true, false (or absent), or null for any other value, which the worker refuses with a 400 so a
 *  mistyped dry run never runs for real (review, 2026-11-30). */
export function readDry(body: unknown): boolean | null {
  if (!body || typeof body !== "object" || Array.isArray(body) || !("dry" in body)) return false;
  const dry = (body as { dry?: unknown }).dry;
  return dry === true ? true : dry === false ? false : null;
}

/** Where a dry careers run starts in its list of companies, so the lead can measure a different sample each call. */
export function pickOffset(v: unknown): number {
  return Number.isInteger(v) && (v as number) >= 0 ? Math.min(v as number, OFFSET_MAX) : 0;
}
