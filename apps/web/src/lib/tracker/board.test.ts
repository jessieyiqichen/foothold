import { describe, expect, it } from "vitest";
import type { SavedCard } from "../cards/types";
import { BOARD_STAGES, boardColumns } from "./board";

const NOW = new Date("2026-11-30T12:00:00Z");
const card = (companyId: number, over: Partial<SavedCard> = {}): SavedCard => ({
  companyId, name: `Co ${companyId}`, decision: "saved", decidedAt: "2026-11-20T00:00:00Z", closedReason: null, reachedOutAt: null,
  remindAt: null, ...over,
} as SavedCard);

describe("boardColumns", () => {
  it("has one column a stage from Saved to Offer, in order, and Closed apart", () => {
    const { columns, closed } = boardColumns([card(1), card(2, { decision: "offer" }), card(3, { decision: "closed", closedReason: "passed" })], NOW);
    expect(columns.map((c) => c.stage)).toEqual(BOARD_STAGES);
    expect(columns.map((c) => c.cards.map((x) => x.companyId))).toEqual([[1], [], [], [], [2]]);
    expect(closed.map((x) => x.companyId)).toEqual([3]);
  });
  it("puts the roles needing a follow-up first in Reached out, keeping the rest in order", () => {
    const sent = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();
    const cards = [
      card(1, { decision: "reached_out", reachedOutAt: sent(2) }),
      card(2, { decision: "reached_out", reachedOutAt: sent(9) }),
      card(3, { decision: "reached_out", reachedOutAt: sent(1) }),
    ];
    expect(boardColumns(cards, NOW).columns[1].cards.map((x) => x.companyId)).toEqual([2, 1, 3]);
  });
  it("does not change the cards it was given", () => {
    const cards = [card(2, { decision: "reached_out", reachedOutAt: "2026-11-01T00:00:00Z" }), card(1, { decision: "reached_out", reachedOutAt: "2026-11-29T00:00:00Z" })];
    boardColumns(cards, NOW);
    expect(cards.map((x) => x.companyId)).toEqual([2, 1]);
  });
});
