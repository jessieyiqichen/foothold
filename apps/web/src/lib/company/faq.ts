// Two company-wide answers in the "About" facts, counted from the company's open roles (user, 2026-11-30: the
// "Questions about" section went; only the two answers nothing else on the page gives were kept, as fact rows). No model
// writes these: each is a template filled with counts. A posting with no signal may say nothing or may not have been
// read yet, so a count says how many roles it covers and claims nothing about the rest. Pure.
import { daysBetween } from "../cards/age";
import type { CardRole } from "../cards/types";
import { FRESH_DAYS } from "../matches/constants";

/** The roles counted: posted in the last 60 days, or undated (a Hacker News post), as fh_open_role_count. */
export const countedRoles = (roles: readonly CardRole[], now: Date): CardRole[] =>
  roles.filter((r) => r.postedAt === null || Number.isNaN(Date.parse(r.postedAt)) || daysBetween(new Date(r.postedAt), now) <= FRESH_DAYS);

const joinAnd = (parts: string[]) => (parts.length <= 1 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`);

/** Yes or no on sponsoring, from the requirements reading (v3) where it is settled, else the older visa signal; null
 *  when neither says (unclear and not stated claim nothing). */
function sponsorAnswer(role: CardRole): "yes" | "no" | null {
  const sponsorship = role.signals?.requirements?.sponsorship.value;
  if (sponsorship === "yes" || sponsorship === "no") return sponsorship;
  const visa = role.signals?.visa?.value;
  return visa ? (visa === "sponsors" ? "yes" : "no") : null;
}

/** "3 of 12 roles say yes, 1 says no": what the postings say about sponsoring a visa; null when none says. */
export function visaFact(roles: readonly CardRole[], now: Date = new Date()): string | null {
  const listed = countedRoles(roles, now);
  const said = listed.map(sponsorAnswer).filter((v): v is "yes" | "no" => v !== null);
  if (said.length === 0) return null;
  const yes = said.filter((v) => v === "yes").length;
  const no = said.length - yes;
  const parts = [yes > 0 ? `${yes} ${yes === 1 ? "says" : "say"} yes` : null, no > 0 ? `${no} ${no === 1 ? "says" : "say"} no` : null]
    .filter((p): p is string => p !== null);
  return `Of ${listed.length} ${listed.length === 1 ? "role" : "roles"}, ${joinAnd(parts)}`;
}

/** "2 new grad, 1 internship of 12": early-career roles read from the job titles; "None of 12, by title" when there is
 *  none; null when no role is counted. */
export function earlyFact(roles: readonly CardRole[], now: Date = new Date()): string | null {
  const listed = countedRoles(roles, now);
  if (listed.length === 0) return null;
  const entry = listed.filter((r) => r.level === "entry").length;
  const intern = listed.filter((r) => r.level === "intern").length;
  if (entry + intern === 0) return `None of ${listed.length}, by title`;
  const parts = [entry > 0 ? `${entry} new grad` : null, intern > 0 ? `${intern} ${intern === 1 ? "internship" : "internships"}` : null]
    .filter((p): p is string => p !== null);
  return `${joinAnd(parts)} of ${listed.length}`;
}
