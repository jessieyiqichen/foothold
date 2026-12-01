// The part the careers and search tasks share: the claimed companies as checked rows, running a check over them with
// a start deadline, putting back (in a finally) every claimed company that did not finish, and the call's totals.
// No Deno or Node imports.

import type { Found } from "./board-take.ts";
import { settleLimited } from "./pool.ts";

export interface Target {
  id: number; name: string; website: string | null; domain: string | null; slug: string | null;
  /** The task's stamp before this claim, put back when the company is handed back (null in a dry run). */
  previous: string | null;
}

export interface CompanyResult {
  id: number; name: string; website: string | null; fetches: number;
  found?: Found; reason?: string; system?: string; slug?: string;
  /** Not done: put the company back so the next call takes it (a Workable board past the call's quota, a spent budget). */
  retry?: boolean;
}

type Row = { id: unknown; name: unknown; website: unknown; domain: unknown; slug: unknown; previous?: unknown };

/** Rows from the database, checked: an id and a name are required, the rest is a string or null. */
export const targetsFrom = (data: unknown): Target[] =>
  (Array.isArray(data) ? (data as Row[]) : []).flatMap((r) => {
    if (!r || typeof r.id !== "number" || typeof r.name !== "string") return [];
    const s = (v: unknown) => (typeof v === "string" ? v : null);
    return [{ id: r.id, name: r.name, website: s(r.website), domain: s(r.domain), slug: s(r.slug), previous: s(r.previous) }];
  });

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const notDone = (t: Target, reason: string): CompanyResult => ({ id: t.id, name: t.name, website: t.website, fetches: 0, reason });

/** Each company's result, `atOnce` at a time; none started after `startBefore` (ms since epoch). A company that threw,
 *  was not started or asked to be retried stays out of the finished set. */
async function checkAll(targets: Target[], check: (t: Target) => Promise<CompanyResult>, atOnce: number, startBefore: number, finished: Set<number>) {
  const errors: string[] = [];
  const settled = await settleLimited(targets, atOnce, async (t) => {
    if (Date.now() >= startBefore) return notDone(t, "not started");
    const r = await check(t);
    if (!r.retry) finished.add(t.id);
    return r;
  });
  const results = settled.map((s, i) => {
    if (s.status === "fulfilled") return s.value;
    errors.push(`${targets[i].name}: ${message(s.reason)}`.slice(0, 200));
    return notDone(targets[i], "error");
  });
  return { results, errors };
}

/** Runs `check` over the targets and, outside a dry run, hands back every one that did not finish, even if the run
 *  throws. A failed hand-back is reported, never thrown over the run's own error. */
export async function runBatch(
  targets: Target[], o: { dry: boolean; atOnce: number; startBefore: number },
  check: (t: Target) => Promise<CompanyResult>, handBack: (id: number, previous: string | null) => Promise<void>,
): Promise<{ results: CompanyResult[]; errors: string[] }> {
  const finished = new Set<number>();
  const cleanup: string[] = [];
  let run: { results: CompanyResult[]; errors: string[] } = { results: [], errors: [] };
  try {
    run = await checkAll(targets, check, o.atOnce, o.startBefore, finished);
  } finally {
    if (!o.dry) {
      for (const t of targets.filter((x) => !finished.has(x.id))) {
        try { await handBack(t.id, t.previous); } catch (e) { cleanup.push(`${t.name}: hand back failed: ${message(e)}`.slice(0, 200)); }
      }
    }
  }
  return { results: run.results, errors: [...run.errors, ...cleanup] };
}

/** What a run row records as its error: every error of a real run joined (a Brave stop comes first), or null. A dry
 *  run records nothing and so never fails; its errors are in its answer. */
export const runFailure = (errors: string[], dry = false): string | null =>
  !dry && errors.length > 0 ? errors.join(" | ").slice(0, 500) : null;

const countBy = (keys: string[]) => keys.reduce<Record<string, number>>((m, k) => ({ ...m, [k]: (m[k] ?? 0) + 1 }), {});

/** The call's answer. A dry run returns every company's result; a real one only the found ones. */
export function summarize(targets: Target[], run: { results: CompanyResult[]; errors: string[] }, dry: boolean) {
  const found = run.results.filter((r) => r.found);
  return {
    dry, claimed: targets.length, found: found.length,
    written: dry ? 0 : found.reduce((a, r) => a + (r.found?.jobs ?? 0), 0),
    fetches: run.results.reduce((a, r) => a + r.fetches, 0),
    reasons: countBy(run.results.map((r) => (r.found ? "found" : r.reason ?? "unknown"))),
    detected: countBy(run.results.filter((r) => r.reason === "detection-only").map((r) => r.system ?? "")),
    errors: run.errors,
    companies: dry ? run.results : found.map((r) => ({ id: r.id, name: r.name, system: r.found!.system, slug: r.found!.slug, jobs: r.found!.jobs })),
  };
}
