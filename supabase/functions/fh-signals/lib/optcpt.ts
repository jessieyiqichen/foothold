// OPT / CPT, one sentence at a time (user's definition, 2026-11-29): yes only when the post explicitly accepts or
// supports OPT, STEM OPT or CPT; no only when it explicitly names OPT/CPT among statuses it cannot support (a list
// sentence after a no-sponsorship sentence counts: the previous sentence is context, the quote is the list); "no
// sponsorship now or in the future" alone is never read as either. CPT counts only beside F-1, OPT, visa, student or
// work-authorization words: medical billing ("ICD-10, CPT, HCPCS"), "CPT coding" and phlebotomy certificates never
// count. No Deno or Node imports.

import { clausesOf, EEO, isImmigrationDuty, isQuestion, joinReadings, labelAnswer, NEGATIVE, plain, type Reading } from "./reqwords.ts";

/** Case-sensitive: "opt in" is not OPT, nor is "OPT-IN" */
const OPT = /\b(?:STEM[- ])?OPT\b(?![- ](?:IN|OUT|in|out)\b)/;
const OPT_WORDS = /\bOptional Practical Training\b/i;
const CPT = /\bCPT\b/;
const CPT_WORDS = /\bCurricular Practical Training\b/i;
const CPT_CONTEXT = /\bF-?1\b|\bOPT\b|\bvisas?\b|\bH-?1B\b|\bstudents?\b|work authori[sz]ation|authori[sz]ed to work|\bimmigration\b|\bsponsor/i;
const MEDICAL = /\bICD(?:-?\d+)?\b|\bHCPCS\b|\bCPT[- ]?(?:codes?|coding|4)\b|\bcoding\b|\bbilling\b|\bclaims\b|phlebotom|\bRMA\b|\bNCMA\b|certif/i;

const ACCEPT = /\b(?:accept\w*|support\w*|welcome\w*|consider\w*|sponsor\w*|eligible|open to|hire|hiring|available|encourage\w*)\b/i;
const NEG_ACCEPT = /\b(?:not|unable to|cannot|can(?:'|’)t|won(?:'|’)t|will not|don(?:'|’)t|do not|does not|doesn(?:'|’)t|no longer|is not|are not|isn(?:'|’)t|aren(?:'|’)t)\s+(?:\w+\s+){0,2}(?:accept\w*|support\w*|sponsor\w*|consider\w*|eligible|hire|open|available)\b/i;

/** A note to those on OPT ("If you're on STEM OPT, we'll confirm your dates") says neither yes nor no */
const CONDITION = /^(?:if|when|once|for those|for candidates|candidates who)\b/i;

/** True when the text names OPT, or CPT in a work-authorization sense. */
export function namesOptCpt(t: string): boolean {
  if (OPT.test(t) || OPT_WORDS.test(t) || CPT_WORDS.test(t)) return true;
  return CPT.test(t) && CPT_CONTEXT.test(t.replace(CPT, " ")) && !MEDICAL.test(t);
}

/** One clause that names OPT/CPT: a refusal of acceptance is no; a refusal beside an acceptance cannot be told;
 *  acceptance alone is yes; neither is null (decided by the sentence's context). */
function clauseReading(c: string): Reading | null {
  if (NEG_ACCEPT.test(c)) return "no";
  const neg = NEGATIVE.test(c);
  const accept = ACCEPT.test(c);
  if (neg && accept) return "unsure";
  if (neg) return "no";
  return accept ? "yes" : null;
}

/** What one sentence says about OPT/CPT; null when it names neither. `prevRefuses`: the sentence before it refused
 *  sponsorship, so an OPT/CPT name with no verdict of its own is that refusal's list. */
export function optCptIn(sentence: string, prevRefuses: boolean): Reading | null {
  if (EEO.test(sentence) || isQuestion(sentence) || isImmigrationDuty(sentence)) return null;
  const t = plain(sentence);
  if (!namesOptCpt(t)) return null;
  const answered = labelAnswer(t, namesOptCpt);
  if (answered !== undefined) return answered;
  const naming = clausesOf(t).filter(namesOptCpt);
  const readings = (naming.length > 0 ? naming : [t]).map(clauseReading);
  const joined = joinReadings(readings);
  if (joined !== null) return joined;
  if (prevRefuses) return "no";
  return CONDITION.test(t.trim()) ? null : "unsure";
}
