// The Saved page as a tracker (docs/tracker.md, user 2026-11-29): each kept company's stage, the "Needs you" group of
// notes sent 7 days ago or more with nothing since, and the filter by stage. Pure.
import { CLOSED_REASONS, TRACKER_STAGES, type ClosedReason, type Stage } from "../cards/constants";
import type { SavedCard } from "../cards/types";

export { CLOSED_REASONS, TRACKER_STAGES };

/** A working week, the usual wait before a follow-up on a cold note. */
export const FOLLOW_UP_DAYS = 7;
const DAY_MS = 86_400_000;

export const STAGE_LABEL: Record<Stage, string> = {
  saved: "Saved", reached_out: "Reached out", replied: "Replied", interviewing: "Interviewing", offer: "Offer", closed: "Closed",
};
export const REASON_LABEL: Record<ClosedReason, string> = { no_reply: "No reply", turned_down: "Turned down", passed: "I passed" };

/** "Reached out", or "Closed · I passed". */
export function stageLabel(card: Pick<SavedCard, "decision" | "closedReason">): string {
  const stage = STAGE_LABEL[card.decision];
  return card.decision === "closed" && card.closedReason ? `${stage} · ${REASON_LABEL[card.closedReason]}` : stage;
}

const time = (iso: string | null): number | null => (iso === null || Number.isNaN(Date.parse(iso)) ? null : Date.parse(iso));

/** Reached out at least 7 days ago, still at that stage, and no reminder ahead. */
export function needsYou(card: Pick<SavedCard, "decision" | "reachedOutAt" | "remindAt">, now: Date): boolean {
  const sent = time(card.reachedOutAt);
  if (card.decision !== "reached_out" || sent === null) return false;
  const remind = time(card.remindAt);
  if (remind !== null && remind > now.getTime()) return false;
  return now.getTime() - sent >= FOLLOW_UP_DAYS * DAY_MS;
}

const shortDate = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** "Reached out Nov 21, no reply in 8 days". */
export function needsYouLine(card: Pick<SavedCard, "reachedOutAt">, now: Date): string {
  const sent = time(card.reachedOutAt) ?? now.getTime();
  const days = Math.floor((now.getTime() - sent) / DAY_MS);
  return `Reached out ${shortDate(sent)}, no reply in ${days} ${days === 1 ? "day" : "days"}`;
}

/** "Remind me in 7 days": when the role comes back into Needs you. */
export const remindAt = (now: Date): Date => new Date(now.getTime() + FOLLOW_UP_DAYS * DAY_MS);

/** Needs you first, the note sent longest ago on top; everything else in the order it came (newest change first). */
export function trackerGroups(cards: readonly SavedCard[], now: Date): { needsYou: SavedCard[]; rest: SavedCard[] } {
  const waiting = cards.filter((card) => needsYou(card, now));
  const sentAt = (card: SavedCard) => time(card.reachedOutAt) ?? 0;
  return {
    needsYou: [...waiting].sort((a, b) => sentAt(a) - sentAt(b)),
    rest: cards.filter((card) => !needsYou(card, now)),
  };
}

export type StageCounts = Record<Stage | "all", number>;

export function stageCounts(cards: readonly SavedCard[]): StageCounts {
  const counts = Object.fromEntries(TRACKER_STAGES.map((stage) => [stage, 0])) as Record<Stage, number>;
  for (const card of cards) counts[card.decision] += 1;
  return { all: cards.length, ...counts };
}

/** One stage, or every one for null. */
export const filterByStage = (cards: readonly SavedCard[], stage: Stage | null): SavedCard[] =>
  (stage === null ? [...cards] : cards.filter((card) => card.decision === stage));

/** The row as the database will keep it after a stage change (the trigger in 20261130100000_foothold_tracker.sql):
 *  a new stage moves decidedAt and clears the reminder; the reason only on Closed; Reached out starts the clock and
 *  Saved clears it. The row keeps its place on the page, so nothing jumps. */
export function applyStage(card: SavedCard, stage: Stage, reason: ClosedReason | null, now: Date): SavedCard {
  const changed = stage !== card.decision;
  const at = now.toISOString();
  const reachedOutAt = stage === "saved" ? null : stage === "reached_out" ? card.reachedOutAt ?? at : card.reachedOutAt;
  return {
    ...card, decision: stage, closedReason: stage === "closed" ? reason : null, reachedOutAt,
    decidedAt: changed ? at : card.decidedAt, remindAt: changed ? null : card.remindAt,
  };
}

export const applyReminder = (card: SavedCard, at: Date): SavedCard => ({ ...card, remindAt: at.toISOString() });
