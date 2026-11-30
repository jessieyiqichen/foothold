// The four requirement signals of a posting (user's definitions, 2026-11-29, docs/judge-signals.md): sponsorship,
// OPT/CPT, US citizenship or clearance, relocation. Each is yes, no, or not stated (null), with the sentence it comes
// from. Sentences the rules cannot settle, or that disagree, go to `pending` for the model, as visa did in v2. The
// visa value is derived from these, so the two can never say different things. No Deno or Node imports.

import type { Segment } from "./sentences.ts";
import { CONTINUES, plain, type Reading } from "./reqwords.ts";
import { sponsorshipIn, transfersOnly } from "./sponsorship.ts";
import { namesOptCpt, optCptIn } from "./optcpt.ts";
import { citizenshipIn } from "./citizenship.ts";
import { relocationIn } from "./relocation.ts";
import type { VisaValue } from "./visa.ts";

export const REQ_KINDS = ["sponsorship", "opt_cpt", "citizenship", "relocation"] as const;
export type ReqKind = (typeof REQ_KINDS)[number];
export const REQ_VALUES = ["yes", "no"] as const;
export type ReqValue = (typeof REQ_VALUES)[number];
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
  if (values.size === 1 && !values.has("unsure")) return { value: { value: mine[0].value as ReqValue, quote: mine[0].quote }, pending: [] };
  return { value: null, pending: unique(mine.map((f) => f.quote)).map((sentence) => ({ kind, sentence })) };
}

const clash = (sponsorship: Requirement | null, citizenship: Requirement | null): boolean =>
  sponsorship?.value === "yes" && citizenship?.value === "yes";

/** The four values from settled ones. `stated` is citizenship as the posting states it; when the posting sponsors and
 *  states nothing, citizenship is no, quoted with the sponsorship sentence. Sponsors beside citizens-only stores
 *  neither (the caller sends both to the model first). */
export function finish(sponsorship: Requirement | null, optCpt: Requirement | null, stated: Requirement | null, relocation: Requirement | null): Requirements {
  if (clash(sponsorship, stated)) return { sponsorship: null, opt_cpt: optCpt, citizenship: null, relocation };
  const citizenship: CitizenshipValue | null = stated
    ? { value: stated.value, quote: stated.quote, basis: "stated" }
    : sponsorship?.value === "yes" ? { value: "no", quote: sponsorship.quote, basis: "sponsorship" } : null;
  return { sponsorship, opt_cpt: optCpt, citizenship, relocation };
}

/** A posting's requirements by the rules, and the sentences left for the model. */
export function requirementsOf(segments: readonly Segment[]): { requirements: Requirements; pending: ReqPending[] } {
  const found = foundIn(segments);
  const settled = Object.fromEntries(REQ_KINDS.map((k) => [k, settleKind(found, k)])) as Record<ReqKind, ReturnType<typeof settleKind>>;
  const { sponsorship, citizenship } = settled;
  const both = clash(sponsorship.value, citizenship.value);
  const pending = REQ_KINDS.flatMap((k) => {
    if (both && (k === "sponsorship" || k === "citizenship")) return unique(found.filter((f) => f.kind === k).map((f) => f.quote)).map((sentence) => ({ kind: k, sentence }));
    return settled[k].pending;
  });
  return { requirements: finish(sponsorship.value, settled.opt_cpt.value, citizenship.value, settled.relocation.value), pending };
}

/** Requirements once the model has answered. `asked`: the kinds that had pending sentences; `said`: its yes and no
 *  answers, each quoted with the pending sentence. A kind not asked keeps its value; a kind asked takes the answers
 *  when they agree, nothing when they do not, and keeps its value when the model said neither. */
export function requirementsAfter(current: Requirements, asked: ReadonlySet<ReqKind>, said: ReadonlyArray<{ kind: ReqKind; value: ReqValue; quote: string }>): Requirements {
  const stated: Requirements = { ...current, citizenship: current.citizenship?.basis === "stated" ? current.citizenship : null };
  const pick = (k: ReqKind): Requirement | null => {
    const own = stated[k];
    const keep = own ? { value: own.value, quote: own.quote } : null;
    const answers = said.filter((s) => s.kind === k);
    if (!asked.has(k) || answers.length === 0) return keep;
    return new Set(answers.map((a) => a.value)).size === 1 ? { value: answers[0].value, quote: answers[0].quote } : null;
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
