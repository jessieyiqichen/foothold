/** Connections (user, 2026-12-01): many companies as tiles; the person picks where to find alumni. A Tracker card's
 *  Find people opens it on that company. It took Companies' place in the navigation; /companies itself stays
 *  reachable. */
export const CONNECTIONS_PATH = "/connections";
/** Connections opened on one company: a Tracker card's Find people. */
export const connectionsHref = (companyId: number): string => `${CONNECTIONS_PATH}?company=${companyId}`;
/** The page's first name that night; it redirects here, so a link to it keeps working. */
export const OLD_PEOPLE_PATH = "/people";
/** Companies a search lists, and the fewest letters it waits for. */
export const SEARCH_RESULTS = 6;
export const SEARCH_MIN_CHARS = 2;
export const SEARCH_MAX_CHARS = 100;
