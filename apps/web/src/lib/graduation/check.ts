// The person's graduation month against a role's window, in three states (user, 2026-11-29, option B): fits; close,
// when they graduate up to GRADUATION_CLOSE_MONTHS after the window ends (worth asking: many companies bend a month or
// two for a new grad start); outside, further after, or before the window starts (they would have graduated already,
// which an internship for students cannot take). Pure.

import type { YearMonth } from "./dates";
import type { GraduationWindow } from "./window";

export const GRADUATION_CLOSE_MONTHS = 3;

export type GraduationState = "fits" | "close" | "outside";

export interface GraduationResult {
  state: GraduationState;
  /** Months between the graduation and the nearest edge of the window; 0 when it fits */
  monthsOff: number;
  side: "before" | "after" | null;
}

export function graduationCheck(person: YearMonth, window: Pick<GraduationWindow, "from" | "to">): GraduationResult {
  if (window.from !== null && person < window.from) return { state: "outside", monthsOff: window.from - person, side: "before" };
  if (window.to !== null && person > window.to) {
    const off = person - window.to;
    return { state: off <= GRADUATION_CLOSE_MONTHS ? "close" : "outside", monthsOff: off, side: "after" };
  }
  return { state: "fits", monthsOff: 0, side: null };
}
