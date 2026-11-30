// Relocation, one sentence at a time (user's definition, 2026-11-29): yes when relocation support, assistance, a
// package or a stipend is offered, "for qualifying employees" included; no when the post says there is none ("unable
// to provide visa sponsorship or relocation"); "must be willing to relocate" or "open to relocating" without support
// is not stated. No Deno or Node imports.

import { clausesOf, isQuestion, joinReadings, labelAnswer, type Reading } from "./reqwords.ts";

const RELOC = /\breloc\w*/i;
const OFFER_NOUN = /\breloc\w*\s+(?:\w+\s+)?(?:assist\w*|support\w*|packages?|stipends?|bonus(?:es)?|benefits?|reimburs\w*|allowances?|budgets?|expenses?|costs?|coverage|help|funds?)\b/i;
const OFFER_VERB = /\b(?:offer\w*|provid\w*|cover\w*|pay\w*|includ\w*|reimburs\w*|support\w*|help\w* with|assist\w* with)\b[^.;]{0,40}\breloc\w*|\breloc\w*[^.;]{0,30}\b(?:available|offered|provided|covered|paid|included|supported|reimbursed)\b/i;
/** The clause describes the job's own work on relocation (an HR or moving role), not an offer to the candidate */
const TASK = /^(?:manag|coordinat|administ|overs[e]{1,2}|process|handl|plan|organi[sz]|facilitat|lead|own|run|execut|partner|work with)\w*\b|\breloc\w* services\b/i;
const NEG_RELOC = /\b(?:no|not|unable|cannot|can(?:'|’)t|won(?:'|’)t|will not|don(?:'|’)t|do not|does not|doesn(?:'|’)t|isn(?:'|’)t|is not|are not|aren(?:'|’)t|without)\b[^.;]{0,60}\breloc\w*|\breloc\w*[^.;]{0,40}\b(?:not (?:available|offered|provided|possible|supported|covered|included|eligible)|unavailable)\b|\breloc\w*\s+(?:\w+\s+)?(?:is|are|will be)\s+(?:\w+\s+){0,2}not\b/i;
/** The candidate's move, not the employer's help: "willing to relocate", "no relocation required" */
const CANDIDATE_SIDE = /\b(?:need|needs|have|has|required?|requirement|necessary|expected|willing|open|able|ready|must|asked)\b[^.;]{0,15}\breloc\w*|\breloc\w*\s+(?:is\s+)?(?:not\s+)?(?:required|necessary|needed|expected|mandatory)\b/i;

/** Only a bare "Relocation" label or an offer noun ("Relocation assistance: No") decides; a label about the candidate
 *  moving ("Relocation required", "Willing to relocate") says nothing, whatever the answer (re-review, 2026-11-29). */
const LABEL_OFFER = /^reloc\w*(?:\s+(?:assist\w*|support\w*|packages?|stipends?|bonus(?:es)?|benefits?))?$/i;
const LABEL_CANDIDATE = /\b(?:requir\w*|willing|open|must|need\w*)\b/i;
function relocationLabel(label: string, answer: "yes" | "no"): Reading | null {
  const l = label.trim();
  return LABEL_CANDIDATE.test(l) || !LABEL_OFFER.test(l) ? null : answer;
}

/** One clause: a refusal of support is no (unless only the candidate's move is negated); an offer is yes. */
function clauseReading(c: string): Reading | null {
  if (!RELOC.test(c)) return null;
  const offer = (OFFER_NOUN.test(c) || OFFER_VERB.test(c)) && !TASK.test(c);
  if (NEG_RELOC.test(c)) return offer || !CANDIDATE_SIDE.test(c) ? "no" : null;
  return offer ? "yes" : null;
}

/** What one sentence says about relocation support; null when it says nothing. */
export function relocationIn(sentence: string): Reading | null {
  if (isQuestion(sentence) || !RELOC.test(sentence)) return null;
  const answered = labelAnswer(sentence, (label) => RELOC.test(label), relocationLabel);
  if (answered !== undefined) return answered;
  return joinReadings(clausesOf(sentence).map(clauseReading));
}
