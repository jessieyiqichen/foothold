// What a call to the jobs worker may ask for. Only callers with the worker key get here (../../_shared/workerKey.ts);
// every number they send is still capped, and the database's claim functions add their own rate caps on top.
// No Deno or Node imports.

export const TASKS = ["vc", "ats", "tag", "refresh", "people", "hn-companies"] as const;
export type Task = (typeof TASKS)[number];

/** Default and largest `limit` for the tasks that take one. */
const LIMITS = { ats: { fallback: 20, max: 25 }, tag: { fallback: 200, max: 300 }, refresh: { fallback: 25, max: 25 } } as const;

export function readTask(body: unknown): Task | null {
  const t = body && typeof body === "object" && !Array.isArray(body) ? (body as { task?: unknown }).task : undefined;
  return TASKS.find((x) => x === t) ?? null;
}

export function pickLimit(task: keyof typeof LIMITS, v: unknown): number {
  const { fallback, max } = LIMITS[task];
  return Number.isInteger(v) ? Math.min(Math.max(v as number, 1), max) : fallback;
}
