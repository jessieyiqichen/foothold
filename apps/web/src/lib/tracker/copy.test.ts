import { describe, expect, it } from "vitest";
import { filterKeys, TRACKER_PAGE_COPY } from "./copy";

describe("the tracker's words", () => {
  it("names the four Needs you actions as agreed", () => {
    expect([TRACKER_PAGE_COPY.draftFollowUp, TRACKER_PAGE_COPY.theyReplied, TRACKER_PAGE_COPY.closeIt, TRACKER_PAGE_COPY.remindLater])
      .toEqual(["Draft a follow-up", "They replied", "Close it", "Remind me in 7 days"]);
  });

  it("gives the filter a key per stage with its count, All first", () => {
    const keys = filterKeys({ all: 9, saved: 4, reached_out: 3, replied: 1, interviewing: 1, offer: 0, closed: 0 });
    expect(keys.map((k) => k.label)).toEqual(["All 9", "Saved 4", "Reached out 3", "Replied 1", "Interviewing 1", "Offer 0", "Closed 0"]);
    expect(keys[0].stage).toBeNull();
  });
});
