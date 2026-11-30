// A follow-up to a first message that got no reply in 7 days (docs/tracker.md, user 2026-11-29): a short second note
// written from the first one, counted against the same daily drafts (the route takes the try). Nothing new goes in:
// no fact, number, link or address the first message did not have. One step, not two: the first message already
// carries the checked resume line and the company's words. Server only, like generate.ts.
import { clean, DRAFT_MODELS, fence, fixLine, step, type Deps } from "./generate";
import { humanProblems, straightQuotes } from "./humanize";
import { DATA_NOT_INSTRUCTIONS } from "./prompts";

export interface FollowUpInput {
  company: string;
  /** The person's saved first message to this company, read on the server with their own token. */
  first: { subject: string; body: string };
}
export interface FollowUpDraft { subject: string; body: string; model: string }
export type FollowUpResult = { ok: true; draft: FollowUpDraft } | { ok: false; reason: "rate_limited" | "unavailable" | "unverified" | "bad_input" };

export const FOLLOW_UP_WORDS = { min: 25, max: 90 } as const;
const FIRST_MAX = 2_000;

export const FOLLOW_UP_SYSTEM = [
  "You write a short follow-up email from a job seeker who sent the FIRST email a week ago and got no reply. The seeker will read, edit and send it.",
  `${FOLLOW_UP_WORDS.min} to ${FOLLOW_UP_WORDS.max} words, first person, plain everyday words, short sentences. One line that this follows up their note about the role; at most one sentence that restates the single strongest point of the FIRST email in fewer words; then the same easy-to-decline question about a 15 minute chat ("No worries if not.").`,
  "Add nothing new: no fact, number, project, link, email address or phone number that is not in the FIRST email. No guilt, no pressure, no \"just bumping this\", no apology for writing, no flattery, no em dashes or en dashes, straight quotes.",
  DATA_NOT_INSTRUCTIONS,
].join(" ");

const SCHEMA = { type: "object", properties: { body: { type: "string" } }, required: ["body"] };
const NUMBER = /\d[\d,.]*%?/g;
const wordCount = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

/** Every reason to refuse a follow-up; empty when it may be shown. */
export function followUpProblems(body: string, input: FollowUpInput): string[] {
  const problems: string[] = [];
  const n = wordCount(body);
  if (n > FOLLOW_UP_WORDS.max) problems.push(`the body has ${n} words; write at most ${FOLLOW_UP_WORDS.max} words`);
  if (n < FOLLOW_UP_WORDS.min) problems.push(`the body has ${n} words; write at least ${FOLLOW_UP_WORDS.min} words`);
  const first = `${input.first.subject} ${input.first.body}`;
  for (const number of new Set(body.match(NUMBER) ?? [])) {
    const plain = number.replace(/[.,]$/, "");
    if (!first.includes(plain)) problems.push(`the number "${plain}" is not in the FIRST email; leave it out`);
  }
  if (/https?:\/\/|www\./i.test(body)) problems.push("the body has a link; leave it out");
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(body)) problems.push("the body has an email address; leave it out");
  return [...problems, ...humanProblems(body, [input.company])];
}

const replySubject = (subject: string) => (/^re:/i.test(subject.trim()) ? subject.trim() : `Re: ${subject.trim()}`);

function prompt(input: FollowUpInput, problems: string[]): string {
  const first = clean(`Subject: ${input.first.subject}\n${input.first.body}`).slice(0, FIRST_MAX);
  return `${fence("company", clean(input.company))}\n${fence("first", first)}${fixLine(problems)}`;
}

export async function generateFollowUp(input: FollowUpInput, deps: Deps & { models?: readonly string[] }): Promise<FollowUpResult> {
  if (!input.first.subject.trim() || !input.first.body.trim() || !input.company.trim()) return { ok: false, reason: "bad_input" };
  if (!deps.apiKey) return { ok: false, reason: "unavailable" };
  const startedAt = (deps.now ?? Date.now)();
  let limited = false;
  let unverified = false;
  for (const model of deps.models ?? DRAFT_MODELS) {
    const r = await step({ ...deps, startedAt }, model, FOLLOW_UP_SYSTEM, SCHEMA, (p) => prompt(input, p), (json) => {
      const raw = json && typeof json === "object" ? (json as Record<string, unknown>).body : null;
      if (typeof raw !== "string") return { value: null, problems: ["the reply was missing a field"] };
      const body = straightQuotes(raw.trim());
      return { value: body, problems: followUpProblems(body, input) };
    });
    if (r.ok) return { ok: true, draft: { subject: replySubject(input.first.subject), body: r.value, model } };
    if (r.reason === "limited") limited = true;
    else if (r.reason === "unverified") unverified = true;
    else if (r.reason !== "next") return { ok: false, reason: r.reason };
  }
  if (unverified) return { ok: false, reason: "unverified" };
  return { ok: false, reason: limited ? "rate_limited" : "unavailable" };
}
