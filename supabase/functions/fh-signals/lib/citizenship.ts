// US citizenship or security clearance required, one sentence at a time (user's definition, 2026-11-29): yes for US
// citizens / green-card holders / US persons only, ITAR or export control, a clearance held or the "ability to obtain
// and maintain" one, and "Citizenship Required / No Active Clearance Required"; a clearance only preferred or a plus
// is not stated; equal-opportunity lines never count; no for an explicit statement that it is not required. (The
// other way to no, sponsorship yes, is in requirements.ts.) No Deno or Node imports.

import { clausesOf, EEO, isQuestion, joinReadings, labelAnswer, plain, type Reading } from "./reqwords.ts";

const CITIZEN_SRC = String.raw`(?:\b(?:U\.?S\.?|United States|American) (?:citizens?|citizenship|persons?|nationals?)\b|green[- ]card holders?|(?:lawful )?permanent residents?)`;
const ONLY_SRC = String.raw`\b(?:only|must|required?|requires|requirement|mandatory|need to be|eligib\w*|restricted to|limited to)\b`;
/** A citizen word and a must-word close together, in either order */
const CITIZENS_ONLY = new RegExp(`${ONLY_SRC}[^.;]{0,60}${CITIZEN_SRC}|${CITIZEN_SRC}[^.;]{0,40}${ONLY_SRC}`, "i");
const CITIZENSHIP_REQUIRED = /\bcitizenship (?:is )?(?:required|mandatory)\b/i;
const CITIZEN_NOT_REQUIRED = /\bcitizenship (?:is )?not (?:required|necessary|a requirement)\b|\b(?:do|does|will) not (?:need|have) to be (?:a )?(?:U\.?S\.?|United States|American) citizen|\bno (?:U\.?S\.? )?citizenship (?:requirement|required)\b|\bneed not be (?:a )?(?:U\.?S\.?|United States|American) citizen|\bopen to (?:non-?(?:U\.?S\.? )?citizens|all nationalities)\b/i;

const CLEARANCE = /\b(?:security|secret|top secret|TS\/SCI|government|DoD|federal|public trust) clearance\b|\bTS\/SCI\b|\bactive (?:\w+ )?clearance\b|\bclearance (?:is )?(?:required|mandatory)\b/i;
const CLEARANCE_NEGATED = /\bno\s+(?:\w+\s+){0,2}clearance|\bclearance (?:is )?not (?:required|necessary)|\bnot require (?:an? )?(?:\w+ )?clearance|\bwithout (?:an? )?(?:\w+ )?clearance/i;
/** A named foreign clearance ("Israel Security Clearance", "UK SC clearance") is not the US signal (v3 hand check) */
const FOREIGN_NAMED = /\b(?:Israeli?|British|Canadian|Canada|Australian|Australia|NATO|European|French|German|Indian|Singapore(?:an)?|New Zealand)\b[^.;]{0,30}\bclearance/i;
const FOREIGN_ACRONYM = /\b(?:UK|U\.K\.|EU|SC|DV|BPSS|NV1|NV2)\b[^.;]{0,20}\b[Cc]learance/;
const US_MARK = /\bU\.S\.|\bUS\b|United States|\bAmerican\b|\bDoD\b|TS\/SCI|\b[Ff]ederal\b/;
/** "US citizen / visa only": citizens or visa holders, the rules cannot tell */
const CITIZEN_OR_VISA = /\bcitizens?\s*\/\s*(?:\w+\s+)?(?:visas?|H-?1B|work permits?)\b/i;
const ITAR = /\bITAR\b|export control/i;
const OPTIONAL = /\b(?:preferred|nice[- ]to[- ]have|a plus|bonus|ideally|desired|not required)\b/i;

/** One clause: an explicit "not required" is no; a citizens-only, clearance or ITAR requirement is yes. */
function clauseReading(c: string): Reading | null {
  if (CITIZEN_NOT_REQUIRED.test(c)) return "no";
  if (OPTIONAL.test(c)) return null;
  if (CITIZEN_OR_VISA.test(c)) return "unsure";
  const foreign = (FOREIGN_NAMED.test(c) || FOREIGN_ACRONYM.test(c)) && !US_MARK.test(c);
  const citizens = CITIZENS_ONLY.test(c) || CITIZENSHIP_REQUIRED.test(c);
  const clearance = CLEARANCE.test(c) && !foreign && !CLEARANCE_NEGATED.test(c.replace(CITIZENSHIP_REQUIRED, " "));
  const itar = ITAR.test(c) && (new RegExp(ONLY_SRC, "i").test(c) || CLEARANCE.test(c) || /^ITAR/i.test(c.trim()));
  return citizens || clearance || itar ? "yes" : null;
}

/** What one sentence says about a citizenship or clearance requirement; null when it says nothing. */
export function citizenshipIn(sentence: string): Reading | null {
  if (EEO.test(sentence) || isQuestion(sentence)) return null;
  // A clearance-only label may say yes, never no: "Security clearance: None" does not say citizenship is not required
  const answered = labelAnswer(sentence, (label) => /citizen|clearance/i.test(label), (label, answer) => (OPTIONAL.test(label) || (answer === "no" && !/citizen/i.test(label)) ? null : answer));
  if (answered !== undefined) return answered;
  return joinReadings(clausesOf(plain(sentence)).map(clauseReading));
}
