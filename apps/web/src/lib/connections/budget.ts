// How many alumni searches a person has left today, for Connections' pick limit (user, 2026-12-01). The route counts
// for real in fh_take_alumni_run (20261201100000_foothold_budget_guard.sql: 10 companies a UTC day, 2 on the account's
// first 24 hours); this reads the same two facts the person may read about themselves (their profile's created_at and
// their own fh_alumni_runs rows, both under row-level security) so the page never offers more than the route allows.
// It cannot see the cap for everyone together (15 a day): a search past that one says so on its own card.
import type { SupabaseClient } from "@supabase/supabase-js";
import { ALUMNI_FIRST_DAY, ALUMNI_PER_DAY } from "../alumni/copy";
import { fail, ok, type Result } from "../profile/types";
import { CONNECTIONS_COPY } from "./copy";

export const ALUMNI_RUNS_TABLE = "fh_alumni_runs";
const NEW_FOR_MS = 24 * 60 * 60 * 1000;

/** The start of the UTC day `now` is in, as fh_take_alumni_run counts it. */
export function utcDayStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/** Searches left: the day's allowance (smaller on the account's first day) less the searches made since the UTC day
 *  began. No profile means no search at all (the route refuses), so 0. */
export function searchesLeft(createdAt: string | null, runsToday: number, now: Date): number {
  if (createdAt === null || Number.isNaN(Date.parse(createdAt))) return 0;
  const isNew = Date.parse(createdAt) > now.getTime() - NEW_FOR_MS;
  return Math.max(0, (isNew ? ALUMNI_FIRST_DAY : ALUMNI_PER_DAY) - Math.max(0, runsToday));
}

export interface SearchesLeft {
  left: number;
  /** No profile: the route answers "Add your resume first", so the page says that instead of "none left". */
  hasProfile: boolean;
}

/** Reads the two facts as the signed-in person. */
export async function loadSearchesLeft(db: Pick<SupabaseClient, "from">, now: Date = new Date()): Promise<Result<SearchesLeft>> {
  try {
    const [profile, runs] = await Promise.all([
      db.from("fh_profiles").select("created_at").limit(1),
      db.from(ALUMNI_RUNS_TABLE).select("company_id", { count: "exact", head: true }).gte("at", utcDayStart(now).toISOString()),
    ]);
    if (profile.error || runs.error) throw new Error((profile.error ?? runs.error)?.message);
    const row = Array.isArray(profile.data) ? profile.data[0] : null;
    const createdAt = row && typeof row.created_at === "string" ? row.created_at : null;
    return ok({ left: searchesLeft(createdAt, runs.count ?? 0, now), hasProfile: createdAt !== null });
  } catch (cause) {
    console.error("Foothold: reading the alumni searches left failed", cause instanceof Error ? cause.message : cause);
    return fail(CONNECTIONS_COPY.budgetFailed);
  }
}
