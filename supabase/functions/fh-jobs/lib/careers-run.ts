// The careers task: for each company with a website and no board found by guessing, find its board on its own site
// (discover.ts), read that board the way board discovery does, and write its roles the way board discovery does.
// The database and the board reads are passed in (careers.ts and index.ts), so this runs under vitest with fakes.
// A dry run picks its sample with a plain read and writes nothing: no claim stamp, no roles, no company update.
// Only a board named like the company is ever written (board-links.ts); the board is taken for the company in one
// locked database call before any role is written, so two companies never get the same board (review, 2026-11-30).
// A claimed company that did not finish is handed back to its previous stamp in a finally.
// No Deno or Node imports.

import { type Ats, type AtsJob, PARSERS } from "./parse.ts";
import { type CareersCompany, type Discovery, discover, type Where } from "./discover.ts";
import type { Lookup } from "./dns.ts";
import type { Fetcher } from "./fetch-page.ts";
import { settleLimited } from "./pool.ts";

/** Companies read at once: each is a different site, so this only bounds the worker's own connections. */
const AT_ONCE = 5;
/** One company's site requests together, on top of each request's own timeout. */
const COMPANY_MS = 30_000;
/** No company is started this long after the call began; with COMPANY_MS and the board read, the call ends well
 *  inside the Edge Function's wall clock. */
const START_BEFORE_MS = 60_000;

export interface Target extends CareersCompany {
  id: number;
  /** careers_checked_at before this claim, restored when the company is handed back (null in a dry run). */
  previous: string | null;
}

export interface CareersStore {
  /** Takes the next due companies and stamps them read (fh_claim_careers). */
  claim(n: number): Promise<Target[]>;
  /** The same companies by a plain read, stamping nothing (dry runs). */
  sample(n: number, offset: number): Promise<Target[]>;
  /** Whether another company already has this board, in any letter case. A cheap early check; claimBoard decides. */
  boardTaken(id: number, ats: Ats, slug: string): Promise<boolean>;
  /** Sets the board on the company only if no other company has it, under a lock (fh_set_board_if_free). */
  claimBoard(id: number, ats: Ats, slug: string): Promise<boolean>;
  /** Puts the stamp back as it was, so a later call reads the company again. */
  handBack(id: number, previous: string | null): Promise<void>;
  /** Records the board found: the same write board discovery makes (ats, ats_slug, ats_jobs, is_hiring). */
  setBoard(c: { id: number; name: string }, ats: Ats, slug: string, jobs: number): Promise<void>;
}

export interface CareersIo {
  userAgent: string;
  fetch: Fetcher;
  /** Resolves a host name; without one every site is refused (dns-unchecked). */
  lookup?: Lookup;
  getBoard(ats: Ats, slug: string): Promise<{ raw: unknown | null; limited: boolean }>;
  withText(ats: Ats, slug: string, jobs: AtsJob[]): Promise<AtsJob[]>;
  writeRoles(c: { id: number; name: string }, ats: Ats, slug: string, jobs: AtsJob[]): Promise<number>;
}

interface Found { system: Ats; slug: string; jobs: number; where: Where }
export interface CompanyResult {
  id: number; name: string; website: string | null; fetches: number;
  found?: Found; reason?: string; system?: string; slug?: string;
}

/** What one company's found board gives: its jobs, or why they are not taken. Throws on a 429 outside a dry run, so
 *  the company is handed back, as board discovery does. */
async function readFound(t: Target, d: Discovery & { kind: "read" }, dry: boolean, db: CareersStore, io: CareersIo): Promise<Found | string> {
  if (await db.boardTaken(t.id, d.system, d.slug)) return "board taken";
  const board = await io.getBoard(d.system, d.slug);
  if (board.limited) {
    if (dry) return "board refused us (429)";
    throw new Error(`${d.system} refused us for now (429); handed back`);
  }
  if (board.raw === null) return "board did not answer";
  const jobs = PARSERS[d.system](board.raw, d.slug);
  if (jobs.length === 0) return "board has no jobs";
  if (dry) return { system: d.system, slug: d.slug, jobs: jobs.length, where: d.where };
  if (!(await db.claimBoard(t.id, d.system, d.slug))) return "board taken";
  const written = await io.writeRoles(t, d.system, d.slug, await io.withText(d.system, d.slug, jobs));
  await db.setBoard(t, d.system, d.slug, written);
  return { system: d.system, slug: d.slug, jobs: written, where: d.where };
}

async function checkOne(t: Target, dry: boolean, db: CareersStore, io: CareersIo): Promise<CompanyResult> {
  const { result, fetches } = await discover(t, io.fetch, io.userAgent, { signal: AbortSignal.timeout(COMPANY_MS), lookup: io.lookup });
  const base = { id: t.id, name: t.name, website: t.website, fetches };
  if (result.kind === "none") return { ...base, reason: result.reason };
  if (result.kind === "unread") {
    return { ...base, reason: result.system === "workable" ? "workable, not read" : "detection-only", system: result.system, slug: result.slug };
  }
  if (result.kind === "unnamed") return { ...base, reason: "unnamed", system: result.system, slug: result.slug };
  const found = await readFound(t, result, dry, db, io);
  return typeof found === "string" ? { ...base, reason: found, system: result.system, slug: result.slug } : { ...base, found };
}

/** Each company's result; a company not started before the deadline, or that failed, is not in `finished`. */
async function checkAll(targets: Target[], dry: boolean, db: CareersStore, io: CareersIo, startBefore: number, finished: Set<number>) {
  const errors: string[] = [];
  const settled = await settleLimited(targets, AT_ONCE, async (t): Promise<CompanyResult> => {
    if (Date.now() >= startBefore) return { id: t.id, name: t.name, website: t.website, fetches: 0, reason: "not started" };
    const r = await checkOne(t, dry, db, io);
    finished.add(t.id);
    return r;
  });
  const results: CompanyResult[] = settled.map((s, i) => {
    if (s.status === "fulfilled") return s.value;
    errors.push(`${targets[i].name}: ${s.reason instanceof Error ? s.reason.message : String(s.reason)}`.slice(0, 200));
    return { id: targets[i].id, name: targets[i].name, website: targets[i].website, fetches: 0, reason: "error" };
  });
  return { results, errors };
}

/** Puts back every claimed company that did not finish; a failure here is reported, never thrown over the run's own. */
async function handBackUnfinished(db: CareersStore, targets: Target[], finished: Set<number>, errors: string[]) {
  for (const t of targets.filter((x) => !finished.has(x.id))) {
    try { await db.handBack(t.id, t.previous); } catch (e) { errors.push(`${t.name}: hand back failed: ${e instanceof Error ? e.message : String(e)}`.slice(0, 200)); }
  }
}

const countBy = (keys: string[]) => keys.reduce<Record<string, number>>((m, k) => ({ ...m, [k]: (m[k] ?? 0) + 1 }), {});

/** Runs the task over `limit` companies. A dry run returns every company's result; a real one only the found ones. */
export async function runCareers(db: CareersStore, io: CareersIo, o: { limit: number; dry: boolean; offset: number; startBeforeMs?: number }) {
  const targets = o.dry ? await db.sample(o.limit, o.offset) : await db.claim(o.limit);
  const finished = new Set<number>();
  const cleanup: string[] = [];
  let run: { results: CompanyResult[]; errors: string[] } = { results: [], errors: [] };
  try {
    run = await checkAll(targets, o.dry, db, io, Date.now() + (o.startBeforeMs ?? START_BEFORE_MS), finished);
  } finally {
    if (!o.dry) await handBackUnfinished(db, targets, finished, cleanup);
  }
  const { results } = run;
  const found = results.filter((r) => r.found);
  return {
    dry: o.dry, claimed: targets.length, found: found.length,
    written: o.dry ? 0 : found.reduce((a, r) => a + (r.found?.jobs ?? 0), 0),
    fetches: results.reduce((a, r) => a + r.fetches, 0),
    reasons: countBy(results.map((r) => (r.found ? "found" : r.reason ?? "unknown"))),
    detected: countBy(results.filter((r) => r.reason === "detection-only" || r.reason === "workable, not read").map((r) => r.system ?? "")),
    errors: [...run.errors, ...cleanup],
    companies: o.dry ? results : found.map((r) => ({ id: r.id, name: r.name, system: r.found!.system, slug: r.found!.slug, jobs: r.found!.jobs })),
  };
}
