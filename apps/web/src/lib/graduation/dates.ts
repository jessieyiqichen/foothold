// Months as one number, and the words postings and resumes use for them (graduation window, user 2026-11-29).
// A season is a span of months, as US schools use them: spring January to May, summer June to August, fall (autumn)
// September to December, winter December to February (a "Winter 2026" graduation is in December 2026). Pure.

/** A month as one number: year * 12 + (month - 1). Subtracting two gives the months between them. */
export type YearMonth = number;

export const ym = (year: number, month: number): YearMonth => year * 12 + (month - 1);

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December",
] as const;

export const monthLabel = (m: YearMonth): string => `${MONTH_NAMES[((m % 12) + 12) % 12]} ${Math.floor(m / 12)}`;

export const SEASONS: Record<string, { start: number; end: number; label: string }> = {
  spring: { start: 1, end: 5, label: "Spring" },
  summer: { start: 6, end: 8, label: "Summer" },
  fall: { start: 9, end: 12, label: "Fall" },
  autumn: { start: 9, end: 12, label: "Fall" },
  winter: { start: 12, end: 14, label: "Winter" },
};

/** "jan", "january", "sept" and the like to 1..12, or null. */
export function monthOf(word: string): number | null {
  const lower = word.toLowerCase().replace(/\.$/, "");
  const w = lower === "sept" ? "sep" : lower;
  if (w.length < 3) return null;
  const at = MONTH_NAMES.findIndex((name) => name.toLowerCase().startsWith(w));
  return at === -1 ? null : at + 1;
}

/** Month words for a pattern: full names and three-letter forms, with "sept". */
export const MONTH_WORD = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
export const SEASON_WORD = "spring|summer|fall|autumn|winter";
