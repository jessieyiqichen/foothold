// The lines of one role in the Jobs list (user, 2026-11-30: a list on the left and the chosen role on the right, after
// Simplify): each value reads on its own, so no column names are needed. Pure.
import { ageLine } from "../cards/age";
import { SIGNALS_COPY } from "../signals/copy";
import { salaryLabel } from "../signals/format";
import { familyLabel, placesLine } from "./copy";
import type { Match } from "./types";

export interface CardLines {
  company: string | null;
  /** "San Francisco · Research" */
  where: string;
  /** "$400k–$500k · 6 days ago"; pay is left out for a posting not read yet, which claims nothing */
  pay: string;
}

/** The pay a read posting states, "Pay not stated" when it states none, null when it has not been read. */
function payOf(signals: Match["signals"]): string | null {
  if (!signals || Object.keys(signals).length === 0) return null;
  return signals.salary ? salaryLabel(signals.salary) : SIGNALS_COPY.payNotStated;
}

export function cardLines(match: Match, now: Date = new Date()): CardLines {
  return {
    company: match.companyName,
    where: [placesLine(match.locations), familyLabel(match.family)].join(" · "),
    pay: [payOf(match.signals), ageLine(match.postedAt, now)].filter(Boolean).join(" · "),
  };
}

/** The role shown beside the Jobs list: the one the address names when it is on this page, else the first that has a
 *  page (a Hacker News post with no company has none). */
export function chosenRole(matches: readonly Match[], asked: string | null): Match | null {
  const pickable = matches.filter((m) => m.companyId !== null);
  return pickable.find((m) => m.id === asked) ?? pickable[0] ?? null;
}
