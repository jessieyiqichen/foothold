// The signed-in Companies page's first page, read on the server as the person (speed work, 2026-11-30): the request
// starts with the page instead of after it reaches the browser. Personal (the fit order is theirs), so never cached.
import { DEFAULT_COMPANY_FILTERS } from "../public/snapshot";
import { loadCompanies, type CompaniesDb } from "./remote";
import type { CompaniesPage, CompanyFilters } from "./types";

/** The database's limit for a signed-in request (role `authenticated`, statement_timeout 8 s, measured 2026-11-29). */
export const AUTHENTICATED_STATEMENT_TIMEOUT_MS = 8000;

/** Longest the page waits for the server's read: past the database's own limit, so it is the database that ends a
 *  slow query. Giving up earlier (3 s until 2026-11-30) left the query running while the browser started the same slow
 *  query again, and the two together took up to 19 s live. The skeleton shows while it waits. */
export const FIRST_PAGE_LIMIT_MS = AUTHENTICATED_STATEMENT_TIMEOUT_MS + 1000;

/** A server read slower than this is logged with its time. */
const SLOW_READ_MS = 1000;

/** What the screen shows first when signed in: its default filters, in the order that fits the person. */
export const firstFilters: CompanyFilters = { ...DEFAULT_COMPANY_FILTERS, sort: "fit" };

/** The server's first page, and whose it is. */
export interface CompaniesStart {
  userId: string;
  page: CompaniesPage;
}

/** The same read the browser makes first (loadCompanies, firstFilters, offset 0), as the signed-in person, asked once.
 *  Never throws and never waits past `limitMs` (FIRST_PAGE_LIMIT_MS, past the database's own limit): a failure means
 *  the browser reads the list itself, after this read has ended. */
export async function readFirstPageSafely(
  ask: () => Promise<{ db: CompaniesDb; userId: string } | null>,
  limitMs: number,
): Promise<CompaniesStart | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Aborted when the page stops waiting, so this read does not run on beside the browser's (review, 2026-11-30)
  const stop = new AbortController();
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      console.error(`Foothold: the server's first Companies page took over ${limitMs} ms; the browser reads it instead`);
      stop.abort();
      resolve(null);
    }, limitMs);
  });
  const began = Date.now();
  const read = (async () => {
    try {
      const asked = await ask();
      if (!asked) return null;
      // Once, no retry: after a timeout the browser asks, and only then, so two never run together
      const page = await loadCompanies(asked.db, firstFilters, 0, { retry: false, signal: stop.signal });
      // How long the server's read takes, so the share of visits that miss the limit can be counted
      if (Date.now() - began > SLOW_READ_MS) console.warn(`Foothold: the server's first Companies page took ${Date.now() - began} ms`);
      return page.ok ? { userId: asked.userId, page: page.value } : null;
    } catch (cause) {
      console.error(`Foothold: the server could not read the first Companies page: ${cause instanceof Error ? cause.message : String(cause)}`);
      return null;
    }
  })();
  try {
    return await Promise.race([read, late]);
  } finally {
    clearTimeout(timer);
  }
}

/** The server's first page if it may be shown: only for the person it was read for. While Clerk is still loading
 *  (`isLoaded` false) the request's own session is all there is, and that is whose page it is; once Clerk has loaded,
 *  only the same person, so a session that ended meanwhile reads the list afresh (review, 2026-11-30). */
export function servedFor(start: CompaniesStart | null, signedIn: string | null, isLoaded: boolean): CompaniesStart | null {
  if (!start) return null;
  if (!isLoaded) return start;
  return signedIn === start.userId ? start : null;
}

/** True the first time a server read is seen, false after. Next reuses a page's server answer on Back, so the same read
 *  comes again then; it is shown, but the list is read again in the browser, as before this change. */
export function takeFresh(seen: WeakSet<object>, start: CompaniesStart): boolean {
  if (seen.has(start)) return false;
  seen.add(start);
  return true;
}
