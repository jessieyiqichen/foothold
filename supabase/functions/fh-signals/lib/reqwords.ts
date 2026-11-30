// Words and helpers the four requirement readers share (requirements.ts): what an equal-opportunity line, a refusal,
// a question and a clause look like. No Deno or Node imports.

/** One sentence's reading of one requirement: yes, no, or "unsure" (the rules cannot tell: the model is asked). */
export type Reading = "yes" | "no" | "unsure";

/** Equal-opportunity and anti-discrimination lines never state a requirement ("regardless of citizenship status"). */
export const EEO = /regardless of|without regard to|discriminat|equal (?:employment )?opportunit|protected (?:class|characteristic|status|veteran)|on the basis of|national origin/i;

const APOS = "(?:'|’)";
export const NEGATIVE = new RegExp(
  `\\b(?:not|no|unable|cannot|can${APOS}t|won${APOS}t|will not|don${APOS}t|do not|does not|doesn${APOS}t|isn${APOS}t|is not|are not|aren${APOS}t|without|never|nor)\\b`,
  "i",
);

/** "including, but not limited to" is a list, not a refusal */
const NOT_LIMITED = /,?\s*\b(?:but\s+)?(?:is\s+|are\s+)?not\s+limited\s+to\b/gi;

/** The sentence with list phrases taken out, for reading only (never for quoting). */
export const plain = (s: string): string => s.replace(NOT_LIMITED, " ");

/** An application question ("Will you now or in the future require sponsorship?") promises nothing. */
export const isQuestion = (s: string): boolean => /\?\s*$/.test(s);

/** A sentence that goes on from the one before ("This includes: F1-OPT, F1-CPT, H-1B"). */
export const CONTINUES = /^(?:this|these|that|which)\s+(?:includes?|including|means|covers?|applies)\b|^(?:including|includes|e\.g\.|such as)\b/i;

/** A job duty about immigration cases ("Manage employment-based immigration casework ... F-1 OPT/CPT", "Own immigration
 *  case management"): the role's own work, not an offer to the candidate (v3 hand check, 2026-11-29). */
const DUTY_VERB = /^(?:manag|own|coordinat|handl|track|prepar|overs[e]{1,2}|administ|partner\w* with|support\w* the process)\w*\b/i;
const CASEWORK = /\bimmigration\b|\bcasework\b|\bcase management\b|\bpetitions?\b|\bfilings?\b|\bglobal mobility\b|\bcounsel\b/i;
export const isImmigrationDuty = (s: string): boolean => DUTY_VERB.test(s.trim()) && CASEWORK.test(s);

/** A label then its answer: "Visa sponsorship: No", "Relocation support (None)", "Visa sponsorship - Not offered",
 *  "US Citizenship required: Yes". The answer decides, whatever words the label holds (reviewer, 2026-11-29). */
const LABEL_ANSWER = /^(.{1,80}?)\s*(?::|\s[-–—]\s|\()\s*(no|none|n\/a|not available|not offered|not provided|unavailable|yes|available|offered|provided)\s*\)?\s*\.?\s*$/i;
const YES_ANSWER = /^(?:yes|available|offered|provided)$/i;

/** An application question in label form ("Will you require visa sponsorship: No", "Do you need sponsorship? No") */
const ASKS = /^(?:will|would|do|does|did|are|is|can|could|have|has)\b|\?/i;

/** What a label decides from its answer: a reading, or null for nothing (the label cannot carry the definition). */
export type LabelDecide = (label: string, answer: "yes" | "no") => Reading | null;

/** A label about `topic` and its answer (re-review, 2026-11-29): undefined when the sentence is not one, so the
 *  sentence is read as usual; otherwise what it decides. A question says nothing; a label with a negation in it ("Not
 *  eligible for visa sponsorship: Yes") cannot be read, so it is unsure; else `decide` (by default, the answer). */
export function labelAnswer(sentence: string, topic: (label: string) => boolean, decide?: LabelDecide): Reading | null | undefined {
  const t = sentence.trim();
  const qa = /^(.{1,80}?\?)\s*(no|none|n\/a|yes)\.?$/i.exec(t);
  if (qa && topic(qa[1])) return null;
  const m = LABEL_ANSWER.exec(t);
  if (!m || !topic(m[1])) return undefined;
  if (ASKS.test(m[1].trim())) return null;
  if (NEGATIVE.test(m[1])) return "unsure";
  const answer = YES_ANSWER.test(m[2]) ? "yes" : "no";
  return decide ? decide(m[1], answer) : answer;
}

const CLAUSE_CUT = /;\s+|,\s*(?=(?:but|however|though|although|while)\b)|\s+(?=but\s)|\s+[–—]\s+/i;

/** A sentence cut into clauses where it turns ("..., but ...", "; "), for reading only. */
export const clausesOf = (s: string): string[] => s.split(CLAUSE_CUT).map((c) => c.trim()).filter((c) => c.length > 0);

/** One reading for a sentence from its clauses' readings: all the same, that one; mixed or any unsure, unsure. */
export function joinReadings(readings: ReadonlyArray<Reading | null>): Reading | null {
  const set = new Set(readings.filter((r): r is Reading => r !== null));
  if (set.size === 0) return null;
  if (set.size > 1 || set.has("unsure")) return "unsure";
  return [...set][0];
}
