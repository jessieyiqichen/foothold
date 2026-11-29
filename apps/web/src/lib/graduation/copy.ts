// The words the role page and the profile say about graduation (user, 2026-11-29). Pure.

import type { GraduationResult } from "./check";
import { monthLabel, type YearMonth } from "./dates";
import type { GraduationWindow } from "./window";

export const GRADUATION_COPY = {
  profileTitle: "Graduation",
  fromResume: "read from your resume",
  setByYou: "set by you",
  change: "Change",
  add: "Add your graduation month",
  none: "No graduation date found in your resume. Add it, and roles that state a window are checked against it",
  month: "Month",
  year: "Year",
  save: "Save",
  cancel: "Cancel",
  useResume: "Use my resume's date",
  saved: "Saved",
} as const;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** "Graduating Fall 2026 to Summer 2027", "Graduating by June 2027", "Class of 2027". */
export const glanceLabel = (w: GraduationWindow): string => (w.label.startsWith("Class of") ? w.label : `Graduating ${w.label}`);

/** The line the action card shows for a role with a window: green when it fits, amber when close, red outside. */
export function checkLine(result: GraduationResult, person: YearMonth): string {
  const when = monthLabel(person);
  if (result.state === "fits") return `Fits your ${when} graduation`;
  if (result.state === "close") return `Close: you graduate ${when}, ${plural(result.monthsOff, "month")} after the window. Worth asking`;
  return `You graduate ${when}, ${result.side === "before" ? "before" : "after"} the window this role hires for`;
}
