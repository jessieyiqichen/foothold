// The search task: for each company still without a board after guessing and the careers task, one Brave search for
// its board (search.ts), never visiting the company's site; a board found is taken and written exactly as the careers
// task does (careers-run.ts resultFor, board-take.ts). Searches go one at a time, at least SEARCH_GAP_MS apart, and
// each is first counted against the day's budget in the database (fh_take_search: at most 150 a UTC day across all
// calls, and none within a second of another). A dry run picks its sample with a plain read, stamps nothing and writes
// no role, but its searches are real and are counted.
// The database, the search and the board reads are passed in (search.ts at the top level, index.ts). No Deno or Node
// imports.

import { type BoardIo, type BoardStore, WORKABLE_PER_CALL } from "./board-take.ts";
import { type CompanyResult, runBatch, summarize, type Target } from "./batch.ts";
import type { Search } from "./brave.ts";
import { resultFor } from "./careers-run.ts";
import { boardFromSearch, searchQuery } from "./search.ts";

/** Brave's plan allows one request a second; a little more, so two calls' clocks never meet inside one second. */
export const SEARCH_GAP_MS = 1100;
/** No search is started this long after the call began. */
const START_BEFORE_MS = 60_000;

/** What the database answers when asked to spend one search. */
export type Take = "ok" | "daily budget" | "too soon";

export interface SearchStore extends BoardStore {
  /** Takes the next due companies and stamps them searched (fh_claim_search), with each one's previous stamp. */
  claim(n: number): Promise<Target[]>;
  /** The same companies by a plain read, stamping nothing (dry runs). */
  sample(n: number, offset: number): Promise<Target[]>;
  /** Spends one search of the day's budget (fh_take_search), dry runs too. */
  takeSearch(id: number): Promise<Take>;
  /** Puts the stamp back as it was, so a later call searches the company again. */
  handBack(id: number, previous: string | null): Promise<void>;
}

export interface SearchIo extends BoardIo {
  search: Search;
  sleep(ms: number): Promise<void>;
}

/** stopped: why the batch stopped searching (a Brave failure), else null; it becomes the run's error. */
interface State { last: number; spent: boolean; stopped: string | null; quota: { workable: number } }

/** A Brave failure as a company's reason: 429, refused (401, 402, 403: key, plan or credit) or failed (5xx, network). */
function failed(answer: { reason: "rate_limited" | "refused" | "unavailable"; status?: number }): string {
  const status = answer.status ? ` (${answer.status})` : "";
  return answer.reason === "rate_limited" ? "search limited (429)" : answer.reason === "refused" ? `search refused${status}` : `search failed${status}`;
}

/** Asks the database for one search, waiting out the gap since the last one (and once more if it says too soon). */
async function spend(t: Target, db: SearchStore, io: SearchIo, state: State): Promise<Take> {
  const wait = state.last + SEARCH_GAP_MS - Date.now();
  if (state.last > 0 && wait > 0) await io.sleep(wait);
  let take = await db.takeSearch(t.id);
  if (take === "too soon") {
    await io.sleep(SEARCH_GAP_MS);
    take = await db.takeSearch(t.id);
  }
  if (take === "daily budget") state.spent = true;
  if (take === "ok") state.last = Date.now();
  return take;
}

async function searchOne(t: Target, dry: boolean, db: SearchStore, io: SearchIo, state: State): Promise<CompanyResult> {
  const base: CompanyResult = { id: t.id, name: t.name, website: t.website, fetches: 0 };
  const query = searchQuery(t.name);
  if (!query) return { ...base, reason: "no name to search" };
  if (state.stopped) return { ...base, reason: "search stopped", retry: true };
  if (state.spent) return { ...base, reason: "daily budget", retry: true };
  const take = await spend(t, db, io, state);
  if (take !== "ok") return { ...base, reason: take, retry: true };
  const answer = await io.search(query);
  const searched = { ...base, fetches: 1 };
  if (!answer.ok) {
    // Any Brave failure stops the batch: no more searches, no more budget spent, the rest handed back (second review)
    state.stopped = `Brave stopped the search: ${failed(answer)}`;
    return { ...searched, reason: failed(answer), retry: true };
  }
  return resultFor(t, searched, boardFromSearch(answer.reply, t), dry, db, io, state.quota);
}

/** Runs the task over `limit` companies, one search at a time. */
export async function runSearch(db: SearchStore, io: SearchIo, o: { limit: number; dry: boolean; offset: number }) {
  const targets = o.dry ? await db.sample(o.limit, o.offset) : await db.claim(o.limit);
  const state: State = { last: 0, spent: false, stopped: null, quota: { workable: WORKABLE_PER_CALL } };
  const run = await runBatch(
    targets, { dry: o.dry, atOnce: 1, startBefore: Date.now() + START_BEFORE_MS },
    (t) => searchOne(t, o.dry, db, io, state), (id, previous) => db.handBack(id, previous),
  );
  // A stop is the run's error, so a real run is recorded as failed and shows (index.ts failureOf)
  return summarize(targets, state.stopped ? { ...run, errors: [state.stopped, ...run.errors] } : run, o.dry);
}
