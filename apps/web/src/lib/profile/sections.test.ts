import { describe, expect, it } from "vitest";
import { currentSection, PROFILE_SECTIONS } from "./sections";

describe("PROFILE_SECTIONS", () => {
  it("lists six sections with distinct ids and labels, in page order", () => {
    expect(PROFILE_SECTIONS.map((s) => s.id)).toEqual(["pitch-title", "graduation-title", "schools-title", "memory-title", "profile-direction", "profile-tags"]);
    expect(new Set(PROFILE_SECTIONS.map((s) => s.label)).size).toBe(6);
  });
});

describe("currentSection", () => {
  it("is the first section before any heading reaches the line", () => {
    expect(currentSection([300, 900, 1500], 120)).toBe(0);
  });

  it("is the last heading above the line", () => {
    expect(currentSection([-800, -200, 100, 700], 120)).toBe(2);
  });

  it("skips a section that is not on the page", () => {
    expect(currentSection([-500, null, -100, 600], 120)).toBe(2);
    expect(currentSection([-500, -300, null], 120)).toBe(1);
  });
});
