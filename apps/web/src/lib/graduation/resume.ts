// The person's graduation month, read from their resume (user, 2026-11-29, option A): the latest end date in the
// education section ("Sep 2025 – Jul 2027 (Expected)", "2025.09 - 2027.07", "Expected Graduation: 06/2027",
// "2025 - 2027"). The words it came from come back with it, so the profile can show them next to the month. Shown,
// never assumed: the person can change it on their profile. Pure.

import { MONTH_WORD, monthOf, ym, type YearMonth } from "./dates";

export interface ResumeGraduation {
  month: YearMonth;
  /** The resume's words for it */
  quote: string;
}

/** A year with no month ("2025 - 2027") reads as June, when most schools graduate; the profile shows the words. */
const YEAR_ONLY_MONTH = 6;
const HEADING_MAX = 60;
/** The education heading, alone or with its content after a colon: "EDUCATION & HONORS", "Education: UChicago ...". */
const EDUCATION_HEADING = /^\s*(?:education(?:al background)?|academic background|教育背景|教育经历|学历)(?![a-z])/i;
/** Another section's heading, any case: a short line that is a known section name ("Experience", "WORK EXPERIENCE"). */
const OTHER_HEADING = /^\s*(?:(?:work|professional|research|relevant|internship)\s+)?(?:experience|employment|projects?|skills?|awards?|honou?rs|publications|activities|leadership|certifications?|interests|languages|volunteering|summary|工作经历|实习经历|项目经历|技能|获奖)(?![a-z])[^a-z]{0,20}(?:&\s*\w+)?\s*:?\s*$/i;
const DASH = "\\s*(?:-|–|—|~|to|至)\\s*";
const NAMED = `(?:${MONTH_WORD})\\.?\\s+(?:19|20)\\d\\d`;
const DOTTED = "(?:19|20)\\d\\d[./-](?:0?[1-9]|1[0-2])";
const SLASHED = "(?:0?[1-9]|1[0-2])/(?:19|20)\\d\\d";
const DATE = `(?:${NAMED}|${DOTTED}|${SLASHED})`;
const RANGE = new RegExp(`(${DATE})${DASH}(${DATE})(\\s*\\(expected\\))?`, "gi");
const YEAR_RANGE = /\b((?:19|20)\d\d)\s*(?:-|–|—|~|to|至)\s*((?:19|20)\d\d)\b(?![./-]\d)/g;
const EXPECTED = new RegExp(`expected(?:\\s+graduation)?\\s*(?:date)?\\s*:?\\s*(${DATE})`, "i");

/** "Jul 2027", "2027.07" or "06/2027" as a month, or null. */
function monthIn(text: string): YearMonth | null {
  const t = text.trim();
  const dotted = /^((?:19|20)\d\d)[./-](\d{1,2})$/.exec(t);
  if (dotted) return ym(Number(dotted[1]), Number(dotted[2]));
  const slashed = /^(\d{1,2})\/((?:19|20)\d\d)$/.exec(t);
  if (slashed) return ym(Number(slashed[2]), Number(slashed[1]));
  const named = /^([a-z]+)\.?\s+((?:19|20)\d\d)$/i.exec(t);
  const month = named ? monthOf(named[1]) : null;
  return named && month !== null ? ym(Number(named[2]), month) : null;
}

const isOtherHeading = (line: string) => line.trim().length <= HEADING_MAX && OTHER_HEADING.test(line) && !EDUCATION_HEADING.test(line);

/** The lines of the education section, its heading line included (its content may follow a colon); none without one. */
export function educationLines(text: string): string[] {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => EDUCATION_HEADING.test(line));
  if (start === -1) return [];
  const rest = lines.slice(start + 1);
  const stop = rest.findIndex(isOtherHeading);
  return [lines[start], ...(stop === -1 ? rest : rest.slice(0, stop))];
}

/** Every graduation candidate on one line: range ends, an "expected" date, and year ranges. */
function candidatesIn(line: string): ResumeGraduation[] {
  const out: ResumeGraduation[] = [];
  for (const m of line.matchAll(RANGE)) {
    const end = monthIn(m[2]);
    if (end !== null) out.push({ month: end, quote: m[0].trim() });
  }
  const expected = EXPECTED.exec(line);
  const month = expected ? monthIn(expected[1]) : null;
  if (expected && month !== null) out.push({ month, quote: expected[0].trim() });
  if (out.length === 0) {
    for (const m of line.matchAll(YEAR_RANGE)) out.push({ month: ym(Number(m[2]), YEAR_ONLY_MONTH), quote: m[0].trim() });
  }
  return out;
}

/** The latest graduation month the resume's education section states, with its words; null when none. */
export function resumeGraduation(text: string): ResumeGraduation | null {
  if (typeof text !== "string") return null;
  const all = educationLines(text).flatMap(candidatesIn);
  return all.reduce<ResumeGraduation | null>((best, c) => (best === null || c.month > best.month ? c : best), null);
}
