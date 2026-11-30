// How a worker answers and whether it records the call, shared by fh-jobs and fh-scout (fh-roles and fh-signals do the
// same inline). Only callers with the worker key get this far (./workerKey.ts); even so, a call that did nothing leaves
// no fh_runs row, and a failure tells the caller only that it failed. The full message stays in the function log and
// in fh_runs. No Deno or Node imports.

export const GENERIC_ERROR = "failed, see the function log";

/** `did`: the call did its work though it changed no row (it claimed companies, or ran the people task): it is recorded,
 *  because later calls read the last run (people) or a person reads the runs to see that a check happened. */
export function reply(a: { task: string; ok: boolean; written: number; out: Record<string, unknown>; ms: number; did?: boolean }): {
  record: boolean; status: number; body: Record<string, unknown>;
} {
  if (!a.ok) return { record: true, status: 502, body: { task: a.task, ok: false, written: a.written, error: GENERIC_ERROR } };
  return { record: a.written > 0 || a.did === true, status: 200, body: { ...a.out, task: a.task, ok: true, written: a.written, ms: a.ms } };
}
