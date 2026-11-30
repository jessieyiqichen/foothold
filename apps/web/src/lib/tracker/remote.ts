// The tracker's writes on the person's own decision rows (row-level security: own rows only). Each writes only what
// changes: an upsert that carries reached_out_at copies the value the database just filled in over the stored date and
// restarts the 7-day clock (review of 20261130100000_foothold_tracker.sql, 2026-11-29).
import { DECISIONS_TABLE, type ClosedReason, type Stage } from "../cards/constants";
import { attempt, type CardsDb } from "../cards/remote";
import type { SavedCard } from "../cards/types";
import { fail, type Result } from "../profile/types";

export const TRACKER_COPY = {
  changeFailed: "Couldn't change that, check your connection and try again",
} as const;

/** A stage set by hand on the row. Closed needs its reason; any other stage clears it. */
export function setStage(db: CardsDb, companyId: number, stage: Stage, reason: ClosedReason | null = null): Promise<Result<null>> {
  if (stage === "closed" && reason === null) return Promise.resolve(fail(TRACKER_COPY.changeFailed));
  return attempt(`change the stage in ${DECISIONS_TABLE}`, TRACKER_COPY.changeFailed,
    () => db.from(DECISIONS_TABLE).update({ decision: stage, closed_reason: stage === "closed" ? reason : null }).eq("company_id", companyId),
    () => null);
}

/** "Remind me in 7 days": the role leaves Needs you until `at`. */
export function remindLater(db: CardsDb, companyId: number, at: Date): Promise<Result<null>> {
  return attempt(`set a reminder in ${DECISIONS_TABLE}`, TRACKER_COPY.changeFailed,
    () => db.from(DECISIONS_TABLE).update({ remind_at: at.toISOString() }).eq("company_id", companyId),
    () => null);
}

type Restorable = Pick<SavedCard, "companyId" | "decision" | "closedReason" | "reachedOutAt" | "remindAt">;

/** Undo after Remove: the row back with its stage, reason and dates. An insert, since Remove deleted it. */
export function restoreDecision(db: CardsDb, card: Restorable): Promise<Result<null>> {
  return attempt(`put a decision back in ${DECISIONS_TABLE}`, TRACKER_COPY.changeFailed,
    () => db.from(DECISIONS_TABLE).insert({
      company_id: card.companyId, decision: card.decision, closed_reason: card.closedReason, reached_out_at: card.reachedOutAt, remind_at: card.remindAt,
    }),
    () => null);
}
