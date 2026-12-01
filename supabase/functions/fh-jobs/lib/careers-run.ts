// The careers task: for each company with a website and no board found by guessing, find its board on its own site
// (discover.ts), read that board the way board discovery does, and write its roles the way board discovery does.
// The database and the board reads are passed in (careers.ts and index.ts), so this runs under vitest with fakes.
// A dry run picks its sample with a plain read and writes nothing: no claim stamp, no roles, no company update.
// Only a board named like the company is ever written (board-links.ts); the board is taken for the company in one
// locked database call before any role is written, so two companies never get the same board (review, 2026-11-30;
// board-take.ts). A claimed company that did not finish is handed back to its previous stamp in a finally (batch.ts).
// No Deno or Node imports.

import { type BoardIo, type BoardStore, takeBoard, WORKABLE_PER_CALL } from "./board-take.ts";
import { type CompanyResult, runBatch, summarize, type Target } from "./batch.ts";
import { type Discovery, discover } from "./discover.ts";
import type { Lookup } from "./dns.ts";
import type { Fetcher } from "./fetch-page.ts";

export type { Target } from "./batch.ts";

/** Companies read at once: each is a different site, so this only bounds the worker's own connections. */
const AT_ONCE = 5;
/** One company's site requests together, on top of each request's own timeout. */
const COMPANY_MS = 30_000;
/** No company is started this long after the call began; with COMPANY_MS and the board read, the call ends well
 *  inside the Edge Function's wall clock. */
const START_BEFORE_MS = 60_000;

export interface CareersStore extends BoardStore {
  /** Takes the next due companies and stamps them read (fh_claim_careers), with each one's previous stamp. */
  claim(n: number): Promise<Target[]>;
  /** The same companies by a plain read, stamping nothing (dry runs). */
  sample(n: number, offset: number): Promise<Target[]>;
  /** Puts the stamp back as it was, so a later call reads the company again. */
  handBack(id: number, previous: string | null): Promise<void>;
}

export interface CareersIo extends BoardIo {
  userAgent: string;
  fetch: Fetcher;
  /** Resolves a host name; without one every site is refused (dns-unchecked). */
  lookup?: Lookup;
}

async function checkOne(t: Target, dry: boolean, db: CareersStore, io: CareersIo, quota: { workable: number }): Promise<CompanyResult> {
  const { result, fetches } = await discover(t, io.fetch, io.userAgent, { signal: AbortSignal.timeout(COMPANY_MS), lookup: io.lookup });
  return resultFor(t, { id: t.id, name: t.name, website: t.website, fetches }, result, dry, db, io, quota);
}

/** A company's result from what discovery (or search) found: the board taken, or why not. Shared with search-run.ts. */
export async function resultFor(
  t: Target, base: CompanyResult, result: Discovery | { kind: "none"; reason?: string }, dry: boolean,
  db: BoardStore, io: BoardIo, quota: { workable: number },
): Promise<CompanyResult> {
  if (result.kind === "none") return { ...base, reason: result.reason ?? "no board found" };
  if (result.kind === "unread") return { ...base, reason: "detection-only", system: result.system, slug: result.slug };
  if (result.kind === "unnamed") return { ...base, reason: "unnamed", system: result.system, slug: result.slug };
  const taken = await takeBoard(t, result, dry, db, io, quota);
  const named = { system: result.system, slug: result.slug };
  if ("found" in taken) return { ...base, found: taken.found };
  return "retry" in taken ? { ...base, ...named, reason: taken.retry, retry: true } : { ...base, ...named, reason: taken.miss };
}

/** Runs the task over `limit` companies. */
export async function runCareers(db: CareersStore, io: CareersIo, o: { limit: number; dry: boolean; offset: number; startBeforeMs?: number }) {
  const targets = o.dry ? await db.sample(o.limit, o.offset) : await db.claim(o.limit);
  const quota = { workable: WORKABLE_PER_CALL };
  const run = await runBatch(
    targets, { dry: o.dry, atOnce: AT_ONCE, startBefore: Date.now() + (o.startBeforeMs ?? START_BEFORE_MS) },
    (t) => checkOne(t, o.dry, db, io, quota), (id, previous) => db.handBack(id, previous),
  );
  return summarize(targets, run, o.dry);
}
