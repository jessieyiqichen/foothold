// The person's graduation month: the one they set on their profile, else the one their resume states (user,
// 2026-11-29, option A). Pure.

import { ym, type YearMonth } from "./dates";
import { resumeGraduation } from "./resume";

export interface PersonGraduation {
  month: YearMonth;
  /** The resume's words for it; null when the person set it */
  quote: string | null;
  source: "you" | "resume";
}

/** "2027-07" as a month, or null for anything else. */
export function parseStored(value: unknown): YearMonth | null {
  const m = typeof value === "string" ? /^(20\d\d)-(0[1-9]|1[0-2])$/.exec(value) : null;
  return m ? ym(Number(m[1]), Number(m[2])) : null;
}

/** A month as the column stores it: "2027-07". */
export const toStored = (month: YearMonth): string => `${Math.floor(month / 12)}-${String((month % 12) + 1).padStart(2, "0")}`;

export function personGraduation(profile: { graduation: string | null; resumeText: string } | null): PersonGraduation | null {
  if (!profile) return null;
  const set = parseStored(profile.graduation);
  if (set !== null) return { month: set, quote: null, source: "you" };
  const read = resumeGraduation(profile.resumeText);
  return read ? { month: read.month, quote: read.quote, source: "resume" } : null;
}
