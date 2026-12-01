// Taking a board found by the careers or the search task: read it the way board discovery does, take it for the
// company in one locked database call (fh_set_board_if_free) before any role is written, then write the roles and
// the company row the way board discovery does. Workable is read here (not by the guessing loop): its requests go one
// at a time, at least 11 s apart (index.ts), and at most WORKABLE_PER_CALL a call, so one call cannot wait minutes on
// it; a company past that is handed back for the next call.
// No Deno or Node imports.

import { type Ats, type AtsJob, PARSERS } from "./parse.ts";

/** Workable boards read in one call: each waits 11 s for its turn. */
export const WORKABLE_PER_CALL = 2;

export interface BoardStore {
  /** Whether another company already has this board, in any letter case. A cheap early check; claimBoard decides. */
  boardTaken(id: number, ats: Ats, slug: string): Promise<boolean>;
  /** Sets the board on the company only if no other company has it, under a lock (fh_set_board_if_free). */
  claimBoard(id: number, ats: Ats, slug: string): Promise<boolean>;
  /** Undoes claimBoard after a failed write: ats and ats_slug back to null, only if they are still this board. */
  releaseBoard(id: number, ats: Ats, slug: string): Promise<void>;
  /** Records the board found: the same write board discovery makes (ats, ats_slug, ats_jobs, is_hiring). */
  setBoard(c: { id: number; name: string }, ats: Ats, slug: string, jobs: number): Promise<void>;
}

export interface BoardIo {
  getBoard(ats: Ats, slug: string): Promise<{ raw: unknown | null; limited: boolean }>;
  withText(ats: Ats, slug: string, jobs: AtsJob[]): Promise<AtsJob[]>;
  writeRoles(c: { id: number; name: string }, ats: Ats, slug: string, jobs: AtsJob[]): Promise<number>;
}

export interface Found { system: Ats; slug: string; jobs: number; where: string }
/** What taking a board gave: its jobs, why not (`miss`), or that the company should be tried again next call. */
export type Taken = { found: Found } | { miss: string } | { retry: string };

/** Throws on a 429 outside a dry run, so the company is handed back and the run is seen to fail, as board discovery
 *  does. `quota` is the call's, shared by its companies. */
export async function takeBoard(
  t: { id: number; name: string }, d: { system: Ats; slug: string; where: string }, dry: boolean,
  db: BoardStore, io: BoardIo, quota: { workable: number },
): Promise<Taken> {
  if (await db.boardTaken(t.id, d.system, d.slug)) return { miss: "board taken" };
  if (d.system === "workable") {
    if (quota.workable <= 0) return { retry: "workable, next call" };
    quota.workable--;
  }
  const board = await io.getBoard(d.system, d.slug);
  if (board.limited) {
    if (dry) return { miss: "board refused us (429)" };
    throw new Error(`${d.system} refused us for now (429); handed back`);
  }
  if (board.raw === null) return { miss: "board did not answer" };
  const jobs = PARSERS[d.system](board.raw, d.slug);
  if (jobs.length === 0) return { miss: "board has no jobs" };
  if (dry) return { found: { system: d.system, slug: d.slug, jobs: jobs.length, where: d.where } };
  if (!(await db.claimBoard(t.id, d.system, d.slug))) return { miss: "board taken" };
  try {
    const written = await io.writeRoles(t, d.system, d.slug, await io.withText(d.system, d.slug, jobs));
    await db.setBoard(t, d.system, d.slug, written);
    return { found: { system: d.system, slug: d.slug, jobs: written, where: d.where } };
  } catch (e) {
    // Give the board back, so the company is claimed again next time (second review). Roles already upserted stay,
    // keyed by board and job id, and are rewritten then.
    const cause = e instanceof Error ? e.message : String(e);
    try { await db.releaseBoard(t.id, d.system, d.slug); } catch (r) {
      throw new Error(`${cause} (and the board could not be released: ${r instanceof Error ? r.message : String(r)})`);
    }
    throw e;
  }
}
