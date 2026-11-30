// The signed-in Companies page's first page, read on the server as the person (speed work, 2026-11-30): the request
// starts with the page instead of after it reaches the browser. Personal (the fit order is theirs), so never cached.
import { DEFAULT_COMPANY_FILTERS } from "../public/snapshot";
import { loadCompanies, type CompaniesDb } from "./remote";
import type { CompaniesPage, CompanyFilters } from "./types";

/** What the screen shows first when signed in: its default filters, in the order that fits the person. */
export const firstFilters: CompanyFilters = { ...DEFAULT_COMPANY_FILTERS, sort: "fit" };

/** The server's first page, and whose it is. */
export interface CompaniesStart {
  userId: string;
  page: CompaniesPage;
}

/** The same read the browser makes first (loadCompanies, firstFilters, offset 0), as the signed-in person. Never
 *  throws and never waits past `limitMs`: a failure or a slow database means the browser reads the list itself. */
export async function readFirstPageSafely(
  ask: () => Promise<{ db: CompaniesDb; userId: string } | null>,
  limitMs: number,
): Promise<CompaniesStart | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      console.error(`Foothold: the server's first Companies page took over ${limitMs} ms; the browser reads it instead`);
      resolve(null);
    }, limitMs);
  });
  const read = (async () => {
    try {
      const asked = await ask();
      if (!asked) return null;
      const page = await loadCompanies(asked.db, firstFilters, 0);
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
 *  (`signedIn` null) the request's own session is all there is, and that is whose page it is. */
export function servedFor(start: CompaniesStart | null, signedIn: string | null): CompaniesStart | null {
  return start && (signedIn === null || signedIn === start.userId) ? start : null;
}

/** True the first time a server read is seen, false after. Next reuses a page's server answer on Back, so the same read
 *  comes again then; it is shown, but the list is read again in the browser, as before this change. */
export function takeFresh(seen: WeakSet<object>, start: CompaniesStart): boolean {
  if (seen.has(start)) return false;
  seen.add(start);
  return true;
}
