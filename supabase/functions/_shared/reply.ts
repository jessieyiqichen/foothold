// How a public worker answers and whether it records the call, shared by fh-jobs and fh-scout (fh-roles does the
// same inline). The functions have no key of their own, so a stranger can call them: a call that wrote nothing
// leaves no fh_runs row to fill the table with, and a failure tells the caller only that it failed. The full message
// stays in the function log and in fh_runs. No Deno or Node imports.

export const GENERIC_ERROR = "failed, see the function log";

export function reply(a: { task: string; ok: boolean; written: number; out: Record<string, unknown>; ms: number }): {
  record: boolean; status: number; body: Record<string, unknown>;
} {
  if (!a.ok) return { record: true, status: 502, body: { task: a.task, ok: false, written: a.written, error: GENERIC_ERROR } };
  return { record: a.written > 0, status: 200, body: { ...a.out, task: a.task, ok: true, written: a.written, ms: a.ms } };
}
