// Sponsorship, one sentence at a time (user's definition, 2026-11-29): conditional sponsorship ("may sponsor", "for
// exceptional candidates", "if applicable", "at our discretion") is yes; H-1B transfers only with no new petitions is
// no; an explicit refusal ("not eligible for visa sponsorship", "authorized to work without sponsorship now or in the
// future") is no; silence is not stated. No Deno or Node imports.

import { clausesOf, EEO, isImmigrationDuty, isQuestion, joinReadings, labelAnswer, NEGATIVE, plain, type Reading } from "./reqwords.ts";

const SPONSOR_WORD = /sponsor|\bH-?1-?B\b|\bPERM\b|green card (?:process|application|sponsorship)|\bvisa (?:support|assistance)\b/i;
/** Sponsorship that is not a visa: company-sponsored health cover, sponsored events, event sponsorships */
const OTHER_SPONSOR = /\b(?:company|employer|team|fully|partially)[- ]sponsored\b|\bsponsored (?:health|medical|dental|vision|benefits?|events?|insurance|plans?|coverage|by|content|posts?|ads?)\b|\bsponsor(?:s|ed|ing)? (?:events?|conferences?|hackathons?|meetups?|teams?|a team|programs?)\b|\bevent sponsorships?\b|\bsponsorships? (?:deals?|sales|packages?|partners?|partnerships?|programs?|revenue|opportunities)\b/i;
const VISA_CONTEXT = /\bvisas?\b|\bH-?1-?B\b|\bPERM\b|green card|immigra|work (?:authori[sz]ation|permit)|authori[sz]ed to work|employment[- ]based|\bO-?1\b|\bTN\b|\bE-?3\b|\bOPT\b|international (?:candidates|applicants)/i;
const TOPIC = String.raw`(?:sponsor|\bH-?1-?B\b|\bvisas?\b|\bPERM\b|green cards?|transfer)`;
/** A refusal close before the topic ("unable to provide visa sponsorship"), not one about something else earlier in a
 *  long sentence ("we can't guarantee any outcome, we've sponsored teammates") */
const NEAR_NEGATIVE = new RegExp(`${NEGATIVE.source}[^.;]{0,40}${TOPIC}`, "i");
const NEGATIVE_AFTER = /sponsor\w*[^.]{0,40}\b(?:not (?:available|offered|provided|possible)|unavailable|is not|isn(?:'|’)t)\b|sponsor\w*\s+(?:is|are|will be|would be)\s+(?:\w+\s+){0,2}not\b/i;
/** A refusal with an exception ("do not sponsor visas except for exceptional candidates"): the rules cannot tell */
const EXCEPTION = /\bexcept\b|\bunless\b|\bother than\b|\bexceptions?\b/i;
const LABEL_TOPIC = (label: string) => /sponsor|\bvisas?\b|\bH-?1-?B\b/i.test(label);
/** A hedge: "accommodations for visa sponsorship may not be within our capability" */
const HEDGE = /sponsor\w*[^.;]{0,30}\b(?:may|might) not\b/i;
/** Something sponsored besides transfers: a visa, a green card, sponsorship itself */
const OBJECT = /\bvisas?\b|\bH-?1-?B1?\b|\bO-?1\b|\bTN\b|\bE-?3\b|green cards?|\bPERM\b|sponsorship/i;
const TRANSFER_PHRASE = /\b(?:H-?1-?B|visa)?\s*transfers?\b/gi;
/** A bare label ("Visa Sponsorship", "Visa Sponsorship Policy"): a heading or a benefit, the rules cannot tell */
const LABEL = /^[A-Za-z][\w-]*(?:\s+[A-Za-z][\w-]*){0,2}:?$/;
/** A short line that still says something ("Sponsorship available", "No sponsorship") is read as usual */
const STATES = /\b(?:available|offered|provided|included|yes|no|not|none|unavailable)\b/i;
const LABEL_NOUN = /\b(?:policy|policies|information|info|details|status|questions?)\b/i;
const CANDIDATE_NEEDS = /\b(?:requir\w*|need\w*)\s+(?:\w+\s+){0,3}(?:visa\s+)?sponsor/i;
const POSITIVE = /\b(?:will|can|do|does|we|happy to|able to|offers?|provides?|supports?|available|full|including|includ\w*)\b[^.]{0,40}\b(?:sponsor|H-?1B|PERM)|(?:visa|H-?1B|immigration|green card) (?:sponsorship|support|assistance)|sponsorship (?:is )?(?:available|offered|provided)/i;
const CONDITIONAL = /\bmay\b[^.]{0,30}\bsponsor|sponsor\w*[^.]{0,30}\b(?:may|might|could) be\b|case[- ]by[- ]case|at (?:our|the company(?:'|’)s|its) (?:sole )?discretion|for (?:exceptional|qualified|qualifying|select|the right) candidates?|\b(?:if|where|when) (?:applicable|needed)\b|\bconsidered\b|\bsponsorship path\b|sponsor\w*[^.;]{0,50}\b(?:able to support|can support)\b|\bsponsorship decisions\b|\b(?:made|decided|reviewed|assessed) (?:individually|on an individual basis)\b/i;
/** "not considering candidates that need any type of US work authorization now or in the future": a refusal with no
 *  sponsor word */
const FUTURE_AUTH = /\bwork (?:authori[sz]ation|visas?|permits?)\b[^.;]{0,40}\bnow or in the future\b/i;
const NEEDS = /\b(?:need|needs|needing|require|requires|requiring)\b/i;
const WHETHER = /\b(?:states?|indicates?|specif(?:y|ies)|notes?|lists?|says?|mentions?|shows?)\s+whether\b|\bwhether (?:or not )?(?:visa |H-?1B )?sponsorship\b/i;
const TRANSFER = /\btransfers?\b/i;

/** One clause: a refusal wins; a need-sponsorship line promises nothing; else an offer, plain or conditional. */
function clauseReading(c: string): Reading | null {
  if (!SPONSOR_WORD.test(c)) return null;
  if (HEDGE.test(c)) return "unsure";
  if (NEAR_NEGATIVE.test(c) || NEGATIVE_AFTER.test(c)) return EXCEPTION.test(c) ? "unsure" : "no";
  if (CANDIDATE_NEEDS.test(c)) return null;
  return POSITIVE.test(c) || CONDITIONAL.test(c) ? "yes" : null;
}

/** True when the sentence is about visa sponsorship at all: a sponsor word, and either visa words or no other kind of
 *  sponsoring ("company-sponsored health coverage" is not a visa). */
function aboutVisas(t: string): boolean {
  return SPONSOR_WORD.test(t) && (VISA_CONTEXT.test(t) || !OTHER_SPONSOR.test(t));
}

/** Transfers named, nothing refused, nothing else sponsored ("We can support H1B transfers"). After a refusal of new
 *  petitions this agrees with it: H-1B transfers only is no (requirements.ts). */
export function transfersOnly(sentence: string): boolean {
  const t = plain(sentence);
  return aboutVisas(t) && TRANSFER.test(t) && !NEAR_NEGATIVE.test(t) && !NEGATIVE_AFTER.test(t) && !OBJECT.test(t.replace(TRANSFER_PHRASE, " "));
}

/** What one sentence says about sponsorship; null when it says nothing. */
export function sponsorshipIn(sentence: string): Reading | null {
  if (EEO.test(sentence) || isQuestion(sentence) || WHETHER.test(sentence)) return null;
  const t = plain(sentence).trim();
  if (isImmigrationDuty(t)) return null;
  // Transfers alone in a label say no more than the same words in a sentence: unsure on a yes
  const answered = labelAnswer(t, LABEL_TOPIC, (label, answer) => (answer === "yes" && TRANSFER.test(label) && !OBJECT.test(label.replace(TRANSFER_PHRASE, " ")) ? "unsure" : answer));
  if (answered !== undefined) return answered;
  if (FUTURE_AUTH.test(t) && NEEDS.test(t) && NEGATIVE.test(t)) return "no";
  if (!aboutVisas(t)) return null;
  if (LABEL.test(t) && !STATES.test(t)) return LABEL_NOUN.test(t) ? null : "unsure";
  // Transfers: with a refusal ("transfers only; no new petitions", "not eligible for sponsorship or transfers") it is
  // no; transfers beside other visas sponsored is read as usual; transfers alone do not say whether new petitions are
  // filed
  if (TRANSFER.test(t)) {
    if (NEAR_NEGATIVE.test(t) || NEGATIVE_AFTER.test(t)) return "no";
    if (!OBJECT.test(t.replace(TRANSFER_PHRASE, " "))) return "unsure";
  }
  return joinReadings(clausesOf(t).map(clauseReading));
}
