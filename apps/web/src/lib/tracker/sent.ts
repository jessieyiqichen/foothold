// "Copied. Sent it?" (docs/tracker.md, user 2026-11-29): a copied message is not a sent one, so the 7-day clock starts
// only when the person says it went out. And the company page's decision keys, which know every tracker stage. Pure.
import type { Decision } from "../cards/constants";
import { STAGE_LABEL } from "./stages";

export const SENT_COPY = { question: "Copied. Sent it?", yes: "Mark reached out", no: "Not yet", marked: "Marked as reached out" } as const;

/** Asked only while the company is not reached out yet: further along, the stage already says it. */
export const asksSent = (decision: Decision | null): boolean => decision === null || decision === "saved" || decision === "skipped";

/** Kept: any tracker stage (Save is then not offered, so a replied company never drops back to Saved). The tag names
 *  the stage; I reached out is offered until the company is reached out or further along. */
export function actionsView(decision: Decision | null): { kept: boolean; tag: string | null; offerReached: boolean } {
  const kept = decision !== null && decision !== "skipped";
  return { kept, tag: kept ? STAGE_LABEL[decision] : null, offerReached: asksSent(decision) };
}
