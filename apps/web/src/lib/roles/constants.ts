/** Names and limits for All roles (`/matches`) and its filters (user, 2026-11-16). The database side is data-scout's
 *  fh_roles and fh_roles_facets. */
export const ROLES_RPC = "fh_roles";
export const FACETS_RPC = "fh_roles_facets";
export const ROLES_PAGE_SIZE = 50;
/** The age choices, in days; null is Any time. Any time is the default (user, 2026-12-01: "Yes, widen both"): a role
 *  still on the company's board is open whatever its date, since the daily refresh closes the ones taken down, so a
 *  60-day cut hid 16,849 open roles. */
export const DAY_CHOICES = [7, 30, 60, null] as const;
export type DayChoice = (typeof DAY_CHOICES)[number];
export const DEFAULT_DAYS: DayChoice = null;
export const SORTS = ["fit", "newest"] as const;
export type Sort = (typeof SORTS)[number];
/** The one place the database matches specially, not as text. */
export const REMOTE_PLACE = "remote";
/** The internship, new-grad and remote pages on Jobs (user, 2026-11-22). Plain strings here, not in landing.ts, so the
 *  proxy (lib/auth/routes.ts) does not pull the filter code in with it (review, 2026-11-22). */
export const LANDING_PATH = { internships: "/jobs/internships", newGrad: "/jobs/new-grad", remote: "/jobs/remote" } as const;
export const LANDING_PATHS: readonly string[] = Object.values(LANDING_PATH);
export const PLACE_PICKS = ["Remote", "San Francisco", "New York"] as const;
/** The visa filter: roles whose posting says it sponsors, or every role but those for citizens only. */
export const VISA_FILTERS = ["sponsors", "not_citizens_only"] as const;
export type VisaFilter = (typeof VISA_FILTERS)[number];
/** Minimum salary choices, USD a year; compared with the top of the posted range (docs/judge-signals.md). */
export const SALARY_CHOICES = [60000, 80000, 100000, 120000, 150000, 200000] as const;
export type SalaryChoice = (typeof SALARY_CHOICES)[number] | null;
/** Longest search and place kept from the URL or the field. */
export const MAX_TEXT = 100;
/** How long typing waits before the search runs. */
export const SEARCH_DEBOUNCE_MS = 300;
