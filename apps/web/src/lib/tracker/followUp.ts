// The Needs you row's "Draft a follow-up": asks the drafts route for a short second note built from the saved first
// message (lib/connector/handle.ts), on the same daily tries. The follow-up is not saved: fh_drafts keeps one draft a
// company, the first message, which the next follow-up is written from.
import { DRAFT_PATH } from "../connector/constants";
import { DRAFT_COPY } from "../connector/copy";
import type { FollowUpDraft } from "../connector/types";
import { fail, ok, type Result } from "../profile/types";

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const filled = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";

function readFollowUp(value: unknown): FollowUpDraft | null {
  if (!isRecord(value) || !filled(value.subject) || !filled(value.body) || !filled(value.model)) return null;
  return { subject: value.subject, body: value.body, model: value.model };
}

/** Called only after the person agreed to send their experience to Gemini (the same agreement as first messages). */
export async function requestFollowUp(companyId: number, fetcher: typeof fetch = fetch): Promise<Result<FollowUpDraft>> {
  try {
    const response = await fetcher(DRAFT_PATH, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ company_id: companyId, consent: true, follow_up: true }),
    });
    const answer: unknown = await response.json().catch(() => null);
    const note = response.ok && isRecord(answer) ? readFollowUp(answer.follow_up) : null;
    if (note) return ok(note);
    const line = isRecord(answer) && filled(answer.error) ? answer.error : null;
    if (!line) console.error(`Foothold follow-up: the route answered ${response.status} in a shape the page does not know`);
    return fail(line ?? DRAFT_COPY.failed);
  } catch (cause) {
    console.error("Foothold follow-up: the request did not arrive", cause);
    return fail(DRAFT_COPY.failed);
  }
}
