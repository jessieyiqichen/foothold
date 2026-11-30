import { FAMILIES, LEVELS, type Family, type Level } from "../profile/roles";
import { ageLine } from "../cards/age";
import { MATCHES_PAGE_SIZE, MAX_PLACES_SHOWN } from "./constants";

const count = (n: number) => n.toLocaleString("en-US");

/** What the matches page says. House style: no full stops, errors without "!" and each with what to do next
 *  (copy.test.ts). */
export const MATCHES_COPY = {
  placeNotStated: "Place not stated",
  title: "Jobs",
  loading: "Finding your matches…",
  tryAgain: "Try again",
  loadFailed: "Your matches didn't load, check your connection and try again",

  noResume: "Add your resume first, your matches are found from it",
  toProfile: "Add your resume",

  posting: "Posting",
  /** The Pay column of a read posting that gives no pay; the column name already says what is missing. */
  payNotStated: "Not stated",
  /** The Pay column of a posting Foothold has not read yet (new today): nothing is claimed about it. */
  payNotRead: "Not read yet",
  newTab: "(opens in a new tab)",
  showingMore: "Loading more…",
  moreFailed: "More matches didn't load, check your connection and try again",
};

/** The column names of the Jobs table (user, 2026-11-30, from a reference table): on a phone each becomes the small
 *  label in front of its value. */
export const JOBS_COLUMNS = { role: "Role", kind: "Kind of work", location: "Location", pay: "Pay" };

/** The lines that report a problem, for the style check. */
export const MATCHES_ERRORS = [MATCHES_COPY.loadFailed, MATCHES_COPY.moreFailed];

/** "Showing 50 of 1,234 matches", or just the count when all of them are on the page. */
export function countLine(shown: number, total: number): string {
  if (total === 0) return "No matches";
  if (shown < total) return `Showing ${count(shown)} of ${count(total)} matches`;
  return total === 1 ? "1 match" : `${count(total)} matches`;
}

/** The places a role is open in: a few by name, then how many more; "Place not stated" when the posting gives none
 *  (Clera study, lesson 21, user 2026-11-29). */
export function placesLine(locations: readonly string[]): string {
  if (locations.length === 0) return MATCHES_COPY.placeNotStated;
  const shown = locations.slice(0, MAX_PLACES_SHOWN).join(", ");
  const more = locations.length - MAX_PLACES_SHOWN;
  return more > 0 ? `${shown} +${more} more` : shown;
}

/** "Posted 3 weeks ago", from the reader's clock; nothing when the date is unknown. The age, not the date, so an old
 *  role reads as old (docs/architecture.md, freshness). */
export function postedLine(postedAt: string | null, now: Date = new Date()): string {
  const age = ageLine(postedAt, now);
  return age ? `Posted ${age}` : "";
}

export const familyLabel = (id: Family): string => FAMILIES.find((family) => family.id === id)?.label ?? id;
export const levelLabel = (id: Level): string => LEVELS.find((level) => level.id === id)?.label ?? id;

/** "Show 50 more", or fewer when fewer are left. */
export const showMoreLabel = (total: number, asked: number): string => `Show ${count(Math.min(MATCHES_PAGE_SIZE, Math.max(total - asked, 0)))} more`;

/** The grey line under Jobs' title: what the page is, in the order it shows roles (Clera study, lesson 15, user
 *  2026-11-29). */
export const jobsIntro = (signedIn: boolean): string =>
  signedIn ? "Open roles ranked by how well they fit your resume" : "Open roles at startups, newest first";
