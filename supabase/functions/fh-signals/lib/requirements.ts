// The four requirement signals of a posting (user's definitions, 2026-11-29, docs/judge-signals.md): sponsorship,
// OPT/CPT, US citizenship or clearance, relocation. Each is yes, no, unclear, or not stated (null), with the sentence
// it comes from. Unclear (the user's fourth value, 2026-11-29): the post says something the rules cannot settle, or
// sentences disagree; those sentences go to `pending` for the model, which may settle them. The visa value is derived
// from these (unclear contributes nothing), so the two can never say different things. No Deno or Node imports.

import { QUOTE_MAX, type Segment } from "./sentences.ts";
import { CONTINUES, plain, type Reading } from "./reqwords.ts";
import { sponsorshipIn, transfersOnly } from "./sponsorship.ts";
import { namesOptCpt, optCptIn } from "./optcpt.ts";
import { citizenshipIn } from "./citizenship.ts";
import { relocationIn } from "./relocation.ts";
import type { VisaValue } from "./visa.ts";

export const REQ_KINDS = ["sponsorship", "opt_cpt", "citizenship", "relocation"] as const;
export type ReqKind = (typeof REQ_KINDS)[number];
export const REQ_VALUES = ["yes", "no", "unclear"] as const;
export type ReqValue = (typeof REQ_VALUES)[number];
/** What the model or a settled rule may answer */
export type ReqAnswer = "yes" | "no";
/** stated: the posting says it; sponsorship: citizenship is no because the posting sponsors (quote = that sentence) */
export const CITIZENSHIP_BASES = ["stated", "sponsorship"] as const;
export type CitizenshipBasis = (typeof CITIZENSHIP_BASES)[number];

export interface Requirement {
  value: ReqValue;
  quote: string;
}
export interface CitizenshipValue extends Requirement {
  basis: CitizenshipBasis;
}
export interface Requirements {
  sponsorship: Requirement | null;
  opt_cpt: Requirement | null;
  citizenship: CitizenshipValue | null;
  relocation: Requirement | null;
}
export interface ReqPending {
  kind: ReqKind;
  sentence: string;
}
interface Found {
  kind: ReqKind;
  value: Reading;
  quote: string;
}

export const NO_REQUIREMENTS: Requirements = { sponsorship: null, opt_cpt: null, citizenship: null, relocation: null };

/** A list sentence ("This includes, but is not limited to: F1-OPT, F1-CPT, H-1B") is never read on its own: it takes
 *  the previous sentence's polarity (v3 hand check, 2026-11-29). Its sponsorship is that sentence's, already counted;
 *  when it names OPT/CPT, opt_cpt is that polarity, quoted with the list. After a sentence with no polarity, nothing. */
function listReadings(quote: string, prev: Reading | null): Pick<Record<ReqKind, Reading | null>, "sponsorship" | "opt_cpt"> {
  const polar = prev === "yes" || prev === "no" ? prev : null;
  return { sponsorship: null, opt_cpt: polar && namesOptCpt(plain(quote)) ? polar : null };
}

/** Every reading of every sentence, in order. Transfers only, right after a refusal ("unable to sponsor new H1B visas.
 *  However, we can support H1B transfers"), is the user's "H-1B transfers only, no new petitions": the refusal's no
 *  stands, quoted with the refusal. */
function foundIn(segments: readonly Segment[]): Found[] {
  const out: Found[] = [];
  let prev: Reading | null = null;
  for (const { quote } of segments) {
    const own = sponsorshipIn(quote);
    const lead = CONTINUES.test(quote.trim())
      ? listReadings(quote, prev)
      : { sponsorship: prev === "no" && transfersOnly(quote) ? null : own, opt_cpt: optCptIn(quote, prev === "no") };
    const readings: Record<ReqKind, Reading | null> = { ...lead, citizenship: citizenshipIn(quote), relocation: relocationIn(quote) };
    for (const kind of REQ_KINDS) {
      const value = readings[kind];
      if (value !== null) out.push({ kind, value, quote });
    }
    prev = CONTINUES.test(quote.trim()) ? prev : own;
  }
  return out;
}

const unique = (xs: readonly string[]): string[] => [...new Set(xs)];

/** One kind: its value when every stating sentence agrees and none is unsure, else every stating sentence pending. */
function settleKind(found: readonly Found[], kind: ReqKind): { value: Requirement | null; pending: ReqPending[] } {
  const mine = found.filter((f) => f.kind === kind);
  const values = new Set(mine.map((f) => f.value));
  if (mine.length === 0) return { value: null, pending: [] };
  if (values.size === 1 && !values.has("unsure")) return { value: { value: mine[0].value as ReqAnswer, quote: mine[0].quote }, pending: [] };
  return { value: { value: "unclear", quote: mine[0].quote }, pending: unique(mine.map((f) => f.quote)).map((sentence) => ({ kind, sentence })) };
}

const clash = (sponsorship: Requirement | null, citizenship: Requirement | null): boolean =>
  sponsorship?.value === "yes" && citizenship?.value === "yes";

/** The four values from settled ones. `stated` is citizenship as the posting states it; when the posting sponsors and
 *  states nothing, citizenship is no, quoted with the sponsorship sentence. Sponsors beside citizens-only makes both
 *  unclear, each with its own sentence (the caller sends both to the model first). */
export function finish(sponsorship: Requirement | null, optCpt: Requirement | null, stated: Requirement | null, relocation: Requirement | null): Requirements {
  if (sponsorship && stated && clash(sponsorship, stated)) {
    return {
      sponsorship: { value: "unclear", quote: sponsorship.quote }, opt_cpt: optCpt,
      citizenship: { value: "unclear", quote: stated.quote, basis: "stated" }, relocation,
    };
  }
  const citizenship: CitizenshipValue | null = stated
    ? { value: stated.value, quote: stated.quote, basis: "stated" }
    : sponsorship?.value === "yes" ? { value: "no", quote: sponsorship.quote, basis: "sponsorship" } : null;
  return { sponsorship, opt_cpt: optCpt, citizenship, relocation };
}

const ANSWER_ONLY = /^(?:no|none|n\/a|not available|not offered|not provided|unavailable|yes|available|offered|provided)\.?$/i;
const DASHES = [" - ", " – ", " — "];

/** "Visa sponsorship - No" is cut by the segmenter into a label and an answer (an inline bullet). For these signals
 *  they are joined back, when the joined line is an exact substring of the text and short enough to quote. */
function joinLabelAnswers(segments: readonly Segment[], text: string): Segment[] {
  const out: Segment[] = [];
  for (let i = 0; i < segments.length; i++) {
    const next = segments[i + 1];
    const joined = next && ANSWER_ONLY.test(next.quote.trim())
      ? DASHES.map((d) => `${segments[i].quote}${d}${next.quote}`).find((j) => j.length <= QUOTE_MAX && text.includes(j))
      : undefined;
    out.push(joined ? { ...segments[i], quote: joined } : segments[i]);
    if (joined) i++;
  }
  return out;
}

/** A posting's requirements by the rules, and the sentences left for the model. `text` is the posting's text the
 *  segments were cut from (used only to check a joined label and answer is in it). */
export function requirementsOf(segments: readonly Segment[], text = ""): { requirements: Requirements; pending: ReqPending[] } {
  const found = foundIn(joinLabelAnswers(segments, text));
  const settled = Object.fromEntries(REQ_KINDS.map((k) => [k, settleKind(found, k)])) as Record<ReqKind, ReturnType<typeof settleKind>>;
  const { sponsorship, citizenship } = settled;
  const both = clash(sponsorship.value, citizenship.value);
  const pending = REQ_KINDS.flatMap((k) => {
    if (both && (k === "sponsorship" || k === "citizenship")) return unique(found.filter((f) => f.kind === k).map((f) => f.quote)).map((sentence) => ({ kind: k, sentence }));
    return settled[k].pending;
  });
  return { requirements: finish(sponsorship.value, settled.opt_cpt.value, citizenship.value, settled.relocation.value), pending };
}

/** Requirements once the model has answered (user's decision, 2026-11-29). `pending`: the row's requirement sentences
 *  that were asked; `said`: the model's labels for them. For each kind asked: yes/no answers that agree settle it,
 *  quoted with their sentence; answers that disagree leave it unclear; "none" for every sentence of the kind makes it
 *  not stated; otherwise (unclear, unanswered) it keeps its value. A kind not asked keeps its value. */
export function requirementsAfter(current: Requirements, pending: readonly ReqPending[], said: ReadonlyArray<{ kind: ReqKind; label: string; quote: string }>): Requirements {
  const stated: Requirements = { ...current, citizenship: current.citizenship?.basis === "stated" ? current.citizenship : null };
  const pick = (k: ReqKind): Requirement | null => {
    const own = stated[k];
    const keep = own ? { value: own.value, quote: own.quote } : null;
    const asked = pending.filter((p) => p.kind === k).map((p) => p.sentence);
    if (asked.length === 0) return keep;
    const mine = said.filter((d) => d.kind === k && asked.includes(d.quote));
    const answers = mine.filter((d): d is typeof d & { label: ReqAnswer } => d.label === "yes" || d.label === "no");
    if (answers.length > 0) {
      return new Set(answers.map((a) => a.label)).size === 1 ? { value: answers[0].label, quote: answers[0].quote } : { value: "unclear", quote: own?.quote ?? asked[0] };
    }
    return asked.every((q) => mine.some((d) => d.quote === q && d.label === "none")) ? null : keep;
  };
  return finish(pick("sponsorship"), pick("opt_cpt"), pick("citizenship"), pick("relocation"));
}

/** The v2 visa value, derived so that it agrees: sponsors <=> sponsorship yes; citizens_only <=> citizenship yes
 *  (stated); no_sponsorship <=> sponsorship no and citizenship not yes. */
export function visaOfRequirements(r: Requirements): VisaValue | null {
  if (r.sponsorship?.value === "yes") return { value: "sponsors", quote: r.sponsorship.quote };
  if (r.citizenship?.value === "yes") return { value: "citizens_only", quote: r.citizenship.quote };
  if (r.sponsorship?.value === "no") return { value: "no_sponsorship", quote: r.sponsorship.quote };
  return null;
}
