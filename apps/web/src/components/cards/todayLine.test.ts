import { describe, expect, it } from "vitest";
import { savedAmong, todayDate, todayLine } from "./todayLine";

const NOON = new Date("2026-12-01T18:00:00Z");
const ZONE = "America/Chicago";
const cards = (...ids: number[]) => ids.map((companyId) => ({ companyId }));

describe("todayLine: the line under Today's title", () => {
  it("says the day, the source and the progress", () => {
    expect(todayLine(NOON, cards(1, 2, 3, 4, 5), new Set([3]), ZONE)).toBe("Tue, Dec 1 · picked from your resume · 1 of 5 saved");
  });
  it("starts at none saved", () => {
    expect(todayLine(NOON, cards(1, 2), new Set(), ZONE)).toBe("Tue, Dec 1 · picked from your resume · 0 of 2 saved");
  });
  it("leaves the progress off when nothing is shown", () => {
    expect(todayLine(NOON, [], new Set([9]), ZONE)).toBe("Tue, Dec 1 · picked from your resume");
  });
  it("has no full stop", () => {
    expect(todayLine(NOON, cards(1), new Set(), ZONE)).not.toMatch(/\.(\s|$)/);
  });
});

describe("savedAmong", () => {
  it("counts only saves still on the list", () => {
    expect(savedAmong(cards(1, 2, 3), new Set([2, 3, 99]))).toBe(2);
  });
});

describe("todayDate", () => {
  it("uses the given time zone's day", () => {
    const lateUtc = new Date("2026-12-02T03:00:00Z");
    expect(todayDate(lateUtc, ZONE)).toBe("Tue, Dec 1");
    expect(todayDate(lateUtc, "UTC")).toBe("Wed, Dec 2");
  });
});
