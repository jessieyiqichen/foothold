import { describe, expect, it } from "vitest";
import { cardLines, chosenRole } from "./card";
import type { Match } from "./types";

const NOW = new Date("2026-11-30T12:00:00Z");
const match = (over: Partial<Match> = {}): Match => ({
  id: "1", title: "Research", companyName: "Acme", companyId: 7, url: "https://acme.io/1", locations: ["San Francisco"],
  postedAt: "2026-11-24T12:00:00Z", family: "research", level: "unspecified", shared: [], score: 0, ...over,
});
const salary = { min: 400000, max: 500000, currency: "USD", period: "year" as const, ote: false, quote: "q" };

describe("cardLines", () => {
  it("names the place and kind of work, then the pay and the age", () => {
    expect(cardLines(match({ signals: { salary } }), NOW)).toEqual({ company: "Acme", where: "San Francisco · Research", pay: "$400k–$500k · 6 days ago" });
  });
  it("says the pay is not stated for a read posting that gives none", () => {
    expect(cardLines(match({ signals: { equity: { quote: "q" } } }), NOW).pay).toBe("Pay not stated · 6 days ago");
  });
  it("claims nothing about pay for a posting not read yet", () => {
    expect(cardLines(match(), NOW).pay).toBe("6 days ago");
  });
  it("says so when the posting names no place", () => {
    expect(cardLines(match({ locations: [] }), NOW).where).toBe("Place not stated · Research");
  });
});

describe("chosenRole", () => {
  const list = [match({ id: "hn", companyId: null }), match({ id: "a" }), match({ id: "b" })];
  it("shows the role the address names", () => {
    expect(chosenRole(list, "b")?.id).toBe("b");
  });
  it("falls back to the first role with a page when the address names none, or one not on this page", () => {
    expect(chosenRole(list, null)?.id).toBe("a");
    expect(chosenRole(list, "gone")?.id).toBe("a");
    expect(chosenRole(list, "hn")?.id).toBe("a");
  });
  it("has nothing to show for an empty list", () => {
    expect(chosenRole([], null)).toBeNull();
  });
});
