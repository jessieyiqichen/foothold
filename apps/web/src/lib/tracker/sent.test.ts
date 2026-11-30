import { describe, expect, it } from "vitest";
import { actionsView, asksSent, SENT_COPY } from "./sent";

describe("asksSent: after Copy, ask whether the message went out", () => {
  it("asks while the company is not reached out yet", () => {
    expect(asksSent(null)).toBe(true);
    expect(asksSent("saved")).toBe(true);
    expect(asksSent("skipped")).toBe(true);
  });

  it("does not ask once it is reached out or further along", () => {
    for (const stage of ["reached_out", "replied", "interviewing", "offer", "closed"] as const) expect(asksSent(stage)).toBe(false);
  });

  it("says it as agreed", () => {
    expect(SENT_COPY).toMatchObject({ question: "Copied. Sent it?", yes: "Mark reached out", no: "Not yet" });
  });
});

describe("actionsView: the decision keys on the company page", () => {
  it("offers Save and I reached out to a company not kept", () => {
    expect(actionsView(null)).toEqual({ kept: false, tag: null, offerReached: true });
    expect(actionsView("skipped")).toEqual({ kept: false, tag: null, offerReached: true });
  });

  it("keeps every tracker stage as kept, named by its stage, so Save never sends a replied company back to Saved", () => {
    expect(actionsView("saved")).toEqual({ kept: true, tag: "Saved", offerReached: true });
    expect(actionsView("reached_out")).toEqual({ kept: true, tag: "Reached out", offerReached: false });
    expect(actionsView("interviewing")).toEqual({ kept: true, tag: "Interviewing", offerReached: false });
  });
});
