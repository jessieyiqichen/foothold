// What a call to the jobs worker may ask for. Only callers with the worker key get here (../../_shared/workerKey.ts);
// every number they send is still capped, and the database's claim functions add their own rate caps on top.
// No Deno or Node imports.

export const TASKS = ["vc", "ats", "tag", "refresh", "people", "hn-companies", "careers"] as const;
export type Task = (typeof TASKS)[number];

/** Default and largest `limit` for the tasks that take one. */
const LIMITS = {
  ats: { fallback: 20, max: 25 }, tag: { fallback: 200, max: 300 }, refresh: { fallback: 25, max: 25 }, careers: { fallback: 10, max: 25 },
} as const;
/** How far into the list a dry careers run may start its sample. */
const OFFSET_MAX = 10_000;

export function readTask(body: unknown): Task | null {
  const t = body && typeof body === "object" && !Array.isArray(body) ? (body as { task?: unknown }).task : undefined;
  return TASKS.find((x) => x === t) ?? null;
}

export function pickLimit(task: keyof typeof LIMITS, v: unknown): number {
  const { fallback, max } = LIMITS[task];
  return Number.isInteger(v) ? Math.min(Math.max(v as number, 1), max) : fallback;
}

/** A careers call is a dry run only when `dry` is exactly true; anything else is a real run. */
export function readDry(body: unknown): boolean {
  return !!body && typeof body === "object" && !Array.isArray(body) && (body as { dry?: unknown }).dry === true;
}

/** Where a dry careers run starts in its list of companies, so the lead can measure a different sample each call. */
export function pickOffset(v: unknown): number {
  return Number.isInteger(v) && (v as number) >= 0 ? Math.min(v as number, OFFSET_MAX) : 0;
}
