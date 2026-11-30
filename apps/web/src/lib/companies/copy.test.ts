import { describe, expect, it } from "vitest";
import { companiesIntro } from "./copy";

describe("companiesIntro: one grey line under Companies saying what the page is (Clera study, lesson 15)", () => {
  it("says how the companies are ordered, signed in or not", () => {
    expect(companiesIntro(true)).toBe("Startups hiring now, best fit first");
    expect(companiesIntro(false)).toBe("Startups hiring now, newest roles first");
  });
});
