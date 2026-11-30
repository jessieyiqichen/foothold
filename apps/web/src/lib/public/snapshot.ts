// The views every signed-out visitor sees first, read once on the server and kept for a few minutes (speed work,
// 2026-11-30): the first page of Jobs with no filter, the numbers strip and the first page of Companies. Only public
// functions are called, with no token, so nothing about any person can enter the cache. Any filter, any later page and
// anything signed in is read by the page itself, as before. Pure: the database is passed in.
import { COMPANIES_RPC } from "../companies/constants";
import { companiesArgs } from "../companies/remote";
import type { CompanyFilters } from "../companies/types";
import { parseFilters } from "../roles/filters";
import { publicRolesArgs, PUBLIC_ROLES_RPC, rpcWithRetry, STATS_RPC, type PublicDb } from "./remote";

/** How long a cached view is served before it is read again in the background. */
export const SNAPSHOT_SECONDS = 300;
/** The longest a page waits for a cache that has to be filled; past it the page reads the data itself. A kept view
 *  (fresh or stale) answers in milliseconds, so this only matters on a true miss (after a deploy or an eviction), where
 *  waiting longer only delays the page's own read (measured 2026-11-30: 1,500 ms made a miss slower than before). */
export const SNAPSHOT_DEADLINE_MS = 300;

/** What Companies shows a signed-out visitor before they touch anything (CompaniesScreen's starting state). */
export const DEFAULT_COMPANY_FILTERS: CompanyFilters = { query: "", stage: "", backer: "", hiring: true, sort: "recent" };

/** Raw answers, checked by the same readers the page uses when it reads them itself. */
export interface JobsSnapshot { roles: unknown[]; stats: unknown | null }

/** True only with no query string at all: `?kind=` (no kind of work) is a filter too. */
export const isDefaultView = (params: Record<string, string | string[] | undefined>): boolean => Object.keys(params).length === 0;

/** A default first page: never empty (tens of thousands of open roles), so an empty answer is a passing fault and is
 *  thrown, never kept for every visitor (review, 2026-11-30). */
async function list(db: PublicDb, name: string, args: object, allowEmpty = false): Promise<unknown[]> {
  const { data, error } = await rpcWithRetry(db, name, args);
  if (error) throw new Error(`${name}: ${error.message}`);
  if (!Array.isArray(data)) throw new Error(`${name}: the answer was not a list`);
  if (data.length === 0 && !allowEmpty) throw new Error(`${name}: the default page came back empty`);
  return data;
}

/** The default Jobs page and the numbers. Throws when the roles fail, so a failure is never kept; the numbers are a help,
 *  so their failure only leaves them out. */
export async function loadJobsSnapshot(db: PublicDb): Promise<JobsSnapshot> {
  const [roles, stats] = await Promise.all([
    list(db, PUBLIC_ROLES_RPC, publicRolesArgs(parseFilters(new URLSearchParams()), 0)),
    list(db, STATS_RPC, {}, true).catch((cause: unknown) => {
      console.error(`Foothold: the cached numbers could not be read: ${cause instanceof Error ? cause.message : String(cause)}`);
      return null;
    }),
  ]);
  return { roles, stats };
}

/** The default Companies page. Throws on any failure, so it is never kept. */
export const loadCompaniesSnapshot = (db: PublicDb): Promise<unknown[]> =>
  list(db, COMPANIES_RPC, companiesArgs(DEFAULT_COMPANY_FILTERS, 0));

/** The answer if it comes within `ms`, else null; null on an error too. Both are logged, so the miss rate can be
 *  counted. The read itself goes on; the page asks `after()` to wait for it, so it still fills the cache. */
export function withDeadline<T>(work: Promise<T>, ms: number, label = "view"): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      console.error(`Foothold: the cached public ${label} was not ready within ${ms} ms; the page reads it itself`);
      resolve(null);
    }, ms);
    work.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (cause: unknown) => {
        clearTimeout(timer);
        console.error(`Foothold: the cached public ${label} could not be read: ${cause instanceof Error ? cause.message : String(cause)}`);
        resolve(null);
      },
    );
  });
}

/** True once for a first page the server already served (the page skips its own first read), then false. */
export function consumeServed(flag: { current: boolean }): boolean {
  const served = flag.current;
  flag.current = false;
  return served;
}
