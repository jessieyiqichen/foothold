// The pages seen in this tab since it loaded, so a page can tell whether "back" stays inside Foothold (user,
// 2026-11-30: a role page had no way out). A client-side move leaves document.referrer as it was at load, so the count
// is kept here: one per change of path, noted by the navigation on every page. Module state, reset by a full load.

let seen = 0;
let last: string | null = null;

/** Notes a page; the same path noted twice in a row (a re-render, React's double effect in development) counts once. */
export function notePage(path: string): void {
  if (path === last) return;
  last = path;
  seen += 1;
}

/** True once the person has moved from one Foothold page to another in this tab: going back then stays in Foothold. */
export const cameFromFoothold = (): boolean => seen > 1;

/** For tests only. */
export function resetPages(): void {
  seen = 0;
  last = null;
}
