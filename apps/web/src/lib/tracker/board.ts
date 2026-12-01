// The tracker as a board (user, 2026-11-30, after Simplify): one column a stage from Saved to Offer, Closed folded
// under them. In Reached out, the roles that need a follow-up come first, the note sent longest ago on top. Pure.
import type { Stage } from "../cards/constants";
import type { SavedCard } from "../cards/types";
import { needsYou, TRACKER_STAGES } from "./stages";

export const BOARD_STAGES = TRACKER_STAGES.filter((stage) => stage !== "closed") as Exclude<Stage, "closed">[];

export interface BoardColumn {
  stage: Exclude<Stage, "closed">;
  cards: SavedCard[];
}

export function boardColumns(cards: readonly SavedCard[], now: Date): { columns: BoardColumn[]; closed: SavedCard[] } {
  const waiting = (card: SavedCard) => (needsYou(card, now) ? 0 : 1);
  const columns = BOARD_STAGES.map((stage) => ({
    stage,
    // A stable sort: within each group the order the cards came in (newest change first) is kept
    cards: cards.filter((card) => card.decision === stage).sort((a, b) => waiting(a) - waiting(b)),
  }));
  return { columns, closed: cards.filter((card) => card.decision === "closed") };
}
