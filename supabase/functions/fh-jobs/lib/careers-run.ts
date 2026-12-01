// The careers task: for each company with a website and no board found by guessing, find its board on its own site
// (discover.ts), read that board the way board discovery does, and write its roles the way board discovery does.
// The database and the board reads are passed in (careers.ts and index.ts), so this runs under vitest with fakes.
// A dry run picks its sample with a plain read and writes nothing: no claim stamp, no roles, no company update.
// No Deno or Node imports.

import { type Ats, type AtsJob, PARSERS } from "./parse.ts";
import { type CareersCompany, type Discovery, discover, type Where } from "./discover.ts";
import type { Fetcher } from "./fetch-page.ts";
import { settleLimited } from "./pool.ts";

/** Companies read at once: each is a different site, so this only bounds the worker's own connections. */
const AT_ONCE = 6;
/** One company's site requests together, on top of each request's own timeout. */
const COMPANY_MS = 30_000;

export interface Target extends CareersCompany { id: number }

export interface CareersStore {
  /** Takes the next due companies and stamps them read (fh_claim_careers). */
  claim(n: number): Promise<Target[]>;
  /** The same companies by a plain read, stamping nothing (dry runs). */
  sample(n: number, offset: number): Promise<Target[]>;
  /** Whether another company already has this board: writing it here would move that company's roles. */
  boardTaken(id: number, ats: Ats, slug: string): Promise<boolean>;
  /** Clears the stamp, so a later call reads the company again. */
  handBack(id: number): Promise<void>;
  /** Records the board found: the same write board discovery makes (ats, ats_slug, ats_jobs, is_hiring). */
  setBoard(c: { id: number; name: string }, ats: Ats, slug: string, jobs: number): Promise<void>;
}

export interface CareersIo {
  userAgent: string;
  fetch: Fetcher;
  getBoard(ats: Ats, slug: string): Promise<{ raw: unknown | null; limited: boolean }>;
  withText(ats: Ats, slug: string, jobs: AtsJob[]): Promise<AtsJob[]>;
  writeRoles(c: { id: number; name: string }, ats: Ats, slug: string, jobs: AtsJob[]): Promise<number>;
}

interface Found { system: Ats; slug: string; jobs: number; where: Where }
export interface CompanyResult {
  id: number; name: string; website: string | null; fetches: number;
  found?: Found; reason?: string; system?: string; slug?: string;
}

/** What one company's found board gives: its jobs, or why they are not taken. Throws on a 429 outside a dry run, after
 *  handing the company back, as board discovery does. */
async function readFound(t: Target, d: Discovery & { kind: "read" }, dry: boolean, db: CareersStore, io: CareersIo): Promise<Found | string> {
  if (await db.boardTaken(t.id, d.system, d.slug)) return "board taken";
  const board = await io.getBoard(d.system, d.slug);
  if (board.limited) {
    if (dry) return "board refused us (429)";
    await db.handBack(t.id);
    throw new Error(`${d.system} refused us for now (429); handed back`);
  }
  if (board.raw === null) return "board did not answer";
  const jobs = PARSERS[d.system](board.raw, d.slug);
  if (jobs.length === 0) return "board has no jobs";
  if (dry) return { system: d.system, slug: d.slug, jobs: jobs.length, where: d.where };
  const written = await io.writeRoles(t, d.system, d.slug, await io.withText(d.system, d.slug, jobs));
  await db.setBoard(t, d.system, d.slug, written);
  return { system: d.system, slug: d.slug, jobs: written, where: d.where };
}

async function checkOne(t: Target, dry: boolean, db: CareersStore, io: CareersIo): Promise<CompanyResult> {
  const { result, fetches } = await discover(t, io.fetch, io.userAgent, AbortSignal.timeout(COMPANY_MS));
  const base = { id: t.id, name: t.name, website: t.website, fetches };
  if (result.kind === "none") return { ...base, reason: result.reason };
  if (result.kind === "unread") {
    return { ...base, reason: result.system === "workable" ? "workable, not read" : "detection-only", system: result.system, slug: result.slug };
  }
  const found = await readFound(t, result, dry, db, io);
  return typeof found === "string" ? { ...base, reason: found, system: result.system, slug: result.slug } : { ...base, found };
}

const countBy = (keys: string[]) => keys.reduce<Record<string, number>>((m, k) => ({ ...m, [k]: (m[k] ?? 0) + 1 }), {});

/** Runs the task over `limit` companies. A dry run returns every company's result; a real one only the found ones. */
export async function runCareers(db: CareersStore, io: CareersIo, o: { limit: number; dry: boolean; offset: number }) {
  const targets = o.dry ? await db.sample(o.limit, o.offset) : await db.claim(o.limit);
  const settled = await settleLimited(targets, AT_ONCE, (t) => checkOne(t, o.dry, db, io));
  const errors: string[] = [];
  const results: CompanyResult[] = settled.map((s, i) => {
    if (s.status === "fulfilled") return s.value;
    const message = `${targets[i].name}: ${s.reason instanceof Error ? s.reason.message : String(s.reason)}`.slice(0, 200);
    errors.push(message);
    return { id: targets[i].id, name: targets[i].name, website: targets[i].website, fetches: 0, reason: "error" };
  });
  const found = results.filter((r) => r.found);
  return {
    dry: o.dry, claimed: targets.length, found: found.length,
    written: o.dry ? 0 : found.reduce((a, r) => a + (r.found?.jobs ?? 0), 0),
    fetches: results.reduce((a, r) => a + r.fetches, 0),
    reasons: countBy(results.map((r) => (r.found ? "found" : r.reason ?? "unknown"))),
    detected: countBy(results.filter((r) => r.reason === "detection-only" || r.reason === "workable, not read").map((r) => r.system ?? "")),
    errors,
    companies: o.dry ? results : found.map((r) => ({ id: r.id, name: r.name, system: r.found!.system, slug: r.found!.slug, jobs: r.found!.jobs })),
  };
}
