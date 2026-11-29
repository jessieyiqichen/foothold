// The person's schools, read from their resume's education section (user, 2026-11-29: "从简历里解析出来多个学校可以都
// 找"): "The University of Chicago", "Columbia Business School", "Massachusetts Institute of Technology", "芝加哥大学".
// Shown on the profile, where the person can add or remove them; the alumni search looks for all of them. Pure.

import { educationLines } from "../graduation/resume";
import { searchName } from "./query";
import { letterCount } from "./text";

export const MAX_SCHOOLS = 4;
/** What the profile column allows (20261129200000_foothold_alumni.sql): at most 6 names of 2 to 120 characters. */
export const MAX_STORED_SCHOOLS = 6;
const NAME_MIN = 2;
const NAME_MAX = 120;
/** Fewer letters than this, once "The" and quotes are gone, could match anything ("A", '""'): refused (review). */
const LETTERS_MIN = 3;

const KEY = /\b(?:University|College|Institute|School|Polytechnic)\b/i;
const WORD = "[A-Z][\\w&'.-]*";
/** Up to four capitalised words (or "The") right before the key word: "The Chinese University", "Columbia Business School". */
const BEFORE = new RegExp(`((?:(?:The|${WORD})\\s+){0,4})$`);
/** "of Chicago", "OF CHICAGO", "of California, Berkeley": up to four capitalised words after "of" or "for", and a
 *  campus after a comma (a plain word, so not a degree like "S.B." or a state like "IL"). */
const AFTER = new RegExp(`^\\s+((?:[Oo][Ff]|[Ff][Oo][Rr])\\s+(?:the\\s+)?${WORD}(?:\\s+${WORD}){0,3}(?:,\\s+[A-Z][a-z]{2,}(?:\\s+[A-Z][a-z]+)?)?)`);
const CHINESE = /[一-龥]{1,12}(?:大学|学院)/;

/** "Hong Kong Hong Kong" or "Chicago, Chicago" (the school, then its city) end at the first word said again. */
function untilRepeat(words: string[]): string[] {
  const out: string[] = [];
  const bare = (w: string) => w.replace(/,$/, "").toLowerCase();
  for (const w of words) {
    if (out.some((o) => bare(o) === bare(w))) break;
    out.push(w);
  }
  return out;
}

/** The school one line names, or null. */
export function schoolIn(line: string): string | null {
  const zh = CHINESE.exec(line);
  const key = KEY.exec(line);
  if (!key) return zh ? zh[0] : null;
  const before = BEFORE.exec(line.slice(0, key.index))?.[1] ?? "";
  const after = AFTER.exec(line.slice(key.index + key[0].length))?.[1];
  const tail = after ? untilRepeat(after.split(/\s+/)).join(" ").replace(/,$/, "") : "";
  const name = `${before}${key[0]}${tail ? ` ${tail}` : ""}`.trim();
  return name.split(/\s+/).length >= 2 ? name : zh ? zh[0] : null;
}

/** Each school the education section names, once, in order; at most MAX_SCHOOLS. */
export function resumeSchools(text: string): string[] {
  if (typeof text !== "string") return [];
  const out: string[] = [];
  for (const line of educationLines(text)) {
    const school = schoolIn(line);
    if (school && !out.some((s) => s.toLowerCase() === school.toLowerCase())) out.push(school);
    if (out.length === MAX_SCHOOLS) break;
  }
  return out;
}

/** A list as the column stores it: trimmed names of 2 to 120 characters, once each, at most six; null when none is
 *  left or the value is not a list (then the resume's are used). */
export function cleanSchools(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const out: string[] = [];
  for (const raw of value) {
    const name = typeof raw === "string" ? raw.replace(/\s+/g, " ").trim() : "";
    const usable = name.length >= NAME_MIN && name.length <= NAME_MAX && letterCount(searchName(name)) >= LETTERS_MIN;
    if (!usable || out.some((s) => s.toLowerCase() === name.toLowerCase())) continue;
    out.push(name);
    if (out.length === MAX_STORED_SCHOOLS) break;
  }
  return out.length > 0 ? out : null;
}

/** The schools the search looks for: the person's own list, else the resume's. */
export function personSchools(profile: { schools: string[] | null; resumeText: string } | null): { schools: string[]; source: "you" | "resume" } {
  if (!profile) return { schools: [], source: "resume" };
  const set = cleanSchools(profile.schools);
  return set ? { schools: set, source: "you" } : { schools: resumeSchools(profile.resumeText), source: "resume" };
}
