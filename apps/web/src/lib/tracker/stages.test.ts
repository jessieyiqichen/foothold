import { describe, expect, it } from "vitest";
import type { SavedCard } from "../cards/types";
import {
  applyReminder, applyStage, CLOSED_REASONS, filterByStage, FOLLOW_UP_DAYS, needsYou, needsYouLine, remindAt, stageCounts, stageLabel, trackerGroups, TRACKER_STAGES,
} from "./stages";

const NOW = new Date("2026-11-29T15:00:00Z");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString();

function card(id: number, over: Partial<SavedCard> = {}): SavedCard {
  return {
    companyId: id, name: `Co ${id}`, oneLiner: null, website: null, teamSize: null, batch: null, stage: null, investors: [],
    lastPostedAt: null, recentRoles: null, shared: [], score: 0, roles: [], person: null, foundersUrl: null,
    decision: "saved", decidedAt: daysAgo(1), closedReason: null, reachedOutAt: null, remindAt: null, ...over,
  };
}

describe("the stages and the reasons", () => {
  it("run Saved, Reached out, Replied, Interviewing, Offer, Closed, with three reasons for Closed", () => {
    expect(TRACKER_STAGES).toEqual(["saved", "reached_out", "replied", "interviewing", "offer", "closed"]);
    expect(CLOSED_REASONS).toEqual(["no_reply", "turned_down", "passed"]);
  });

  it("names each stage, and Closed with its reason", () => {
    expect(stageLabel(card(1, { decision: "reached_out" }))).toBe("Reached out");
    expect(stageLabel(card(1, { decision: "closed", closedReason: "passed" }))).toBe("Closed · I passed");
    expect(stageLabel(card(1, { decision: "closed", closedReason: "no_reply" }))).toBe("Closed · No reply");
  });
});

describe("needsYou: reached out 7 days ago or more, nothing since", () => {
  it("is false before 7 days and true from 7 days on", () => {
    expect(FOLLOW_UP_DAYS).toBe(7);
    expect(needsYou(card(1, { decision: "reached_out", reachedOutAt: daysAgo(6.9) }), NOW)).toBe(false);
    expect(needsYou(card(1, { decision: "reached_out", reachedOutAt: daysAgo(7) }), NOW)).toBe(true);
  });

  it("is false for any other stage, and for a reached-out row with no date", () => {
    expect(needsYou(card(1, { decision: "replied", reachedOutAt: daysAgo(20) }), NOW)).toBe(false);
    expect(needsYou(card(1, { decision: "reached_out", reachedOutAt: null }), NOW)).toBe(false);
  });

  it("waits while a reminder is ahead, and comes back once it is due", () => {
    const waiting = card(1, { decision: "reached_out", reachedOutAt: daysAgo(10), remindAt: daysAgo(-2) });
    expect(needsYou(waiting, NOW)).toBe(false);
    expect(needsYou({ ...waiting, remindAt: daysAgo(0) }, NOW)).toBe(true);
  });

  it("says when the note went out and how long it has been", () => {
    expect(needsYouLine(card(1, { decision: "reached_out", reachedOutAt: "2026-11-21T10:00:00Z" }), NOW)).toBe("Reached out Nov 21, no reply in 8 days");
  });

  it("sets a reminder 7 days from now", () => {
    expect(remindAt(NOW).toISOString()).toBe("2026-12-06T15:00:00.000Z");
  });
});

describe("trackerGroups: Needs you on top, the rest as they came", () => {
  it("puts the roles that need a follow-up first, oldest note first, and keeps the rest in order", () => {
    const cards = [
      card(1), card(2, { decision: "reached_out", reachedOutAt: daysAgo(8) }), card(3, { decision: "replied" }),
      card(4, { decision: "reached_out", reachedOutAt: daysAgo(12) }), card(5, { decision: "reached_out", reachedOutAt: daysAgo(2) }),
    ];
    const groups = trackerGroups(cards, NOW);
    expect(groups.needsYou.map((c) => c.companyId)).toEqual([4, 2]);
    expect(groups.rest.map((c) => c.companyId)).toEqual([1, 3, 5]);
  });
});

describe("the stage filter", () => {
  const cards = [card(1), card(2, { decision: "reached_out" }), card(3, { decision: "closed", closedReason: "turned_down" }), card(4)];

  it("counts every stage and the whole list", () => {
    expect(stageCounts(cards)).toEqual({ all: 4, saved: 2, reached_out: 1, replied: 0, interviewing: 0, offer: 0, closed: 1 });
  });

  it("keeps one stage, or everything for null", () => {
    expect(filterByStage(cards, "saved").map((c) => c.companyId)).toEqual([1, 4]);
    expect(filterByStage(cards, null)).toHaveLength(4);
  });
});

describe("applyStage: the row as the database will keep it (the trigger in 20261130100000_foothold_tracker.sql)", () => {
  it("moves the date and clears the reminder when the stage changes, and starts the clock on Reached out", () => {
    const saved = card(1, { remindAt: daysAgo(-3) });
    expect(applyStage(saved, "reached_out", null, NOW)).toMatchObject({ decision: "reached_out", decidedAt: NOW.toISOString(), reachedOutAt: NOW.toISOString(), remindAt: null, closedReason: null });
  });

  it("keeps the reached-out date further along, and clears it back at Saved", () => {
    const reached = card(1, { decision: "reached_out", reachedOutAt: daysAgo(9) });
    expect(applyStage(reached, "replied", null, NOW).reachedOutAt).toBe(daysAgo(9));
    expect(applyStage(reached, "saved", null, NOW).reachedOutAt).toBeNull();
  });

  it("keeps the reason only on Closed, and leaves the date alone when the stage is the same", () => {
    const closed = applyStage(card(1, { decision: "replied" }), "closed", "turned_down", NOW);
    expect(closed).toMatchObject({ decision: "closed", closedReason: "turned_down" });
    const reasonOnly = applyStage({ ...closed, decidedAt: daysAgo(2) }, "closed", "passed", NOW);
    expect(reasonOnly).toMatchObject({ closedReason: "passed", decidedAt: daysAgo(2) });
    expect(applyStage(closed, "offer", null, NOW).closedReason).toBeNull();
  });

  it("sets a reminder without touching anything else", () => {
    const reached = card(1, { decision: "reached_out", reachedOutAt: daysAgo(9) });
    expect(applyReminder(reached, new Date("2026-12-06T15:00:00Z"))).toEqual({ ...reached, remindAt: "2026-12-06T15:00:00.000Z" });
  });
});
