import { describe, expect, it } from "vitest";
import type { Requirement, Requirements } from "../signals/types";
import { MUST_HAVE_COPY, mustHaveHeading, mustHaveRows, type MustHaveInput } from "./mustHaves";

const NONE: Requirement = { value: "not_stated", quote: null };

const base: MustHaveInput = {
  role: { family: "product", level: "intern", title: "Product Intern, Summer 2027" },
  families: ["product", "research"],
  levels: ["intern", "entry"],
  graduation: null,
};
const short = (input: MustHaveInput) => mustHaveRows(input).map((row) => [row.key, row.state, row.label]);

describe("mustHaveRows: the person's own must-haves against this role, one short line each", () => {
  it("checks the kind of work and the level read from the title", () => {
    expect(short(base)).toEqual([["family", "met", "Product, as you picked"], ["level", "met", "Internship, as you picked"]]);
  });

  it("keeps the longer why for the Why layer: what was checked, where it comes from and the posting's words", () => {
    expect(mustHaveRows(base)[0]).toMatchObject({
      detail: "Product is one of the kinds of work you picked", source: MUST_HAVE_COPY.fromTitle, quote: "Product Intern, Summer 2027",
    });
  });

  it("says when the role is not what the person picked", () => {
    expect(short({ ...base, role: { family: "engineering", level: "senior", title: "Senior Engineer" } })).toEqual([
      ["family", "unmet", "Engineering, not one you picked"], ["level", "unmet", "Senior, not one you picked"],
    ]);
  });

  it("says the posting doesn't say, never a pass or a fail, when the title states no kind of work or level", () => {
    const rows = mustHaveRows({ ...base, role: { family: null, level: "unspecified", title: "Builder" } });
    expect(rows.map((row) => [row.state, row.label, row.quote])).toEqual([
      ["unstated", "Kind of work not stated", null], ["unstated", "Level not stated", null],
    ]);
  });

  it("leaves out a must-have the person has not set", () => {
    expect(mustHaveRows({ ...base, families: [], levels: [] })).toEqual([]);
  });

  it("puts the graduation window first, in its three states and close, with the posting's sentence", () => {
    const fits = { state: "fits" as const, label: "Fits your June 2027 graduation", quote: "Graduating between Dec 2026 and Aug 2027" };
    expect(mustHaveRows({ ...base, graduation: { known: true, check: fits } })[0]).toEqual({
      key: "graduation", state: "met", label: "Graduation fits", detail: fits.label, source: MUST_HAVE_COPY.fromPosting, quote: fits.quote,
    });
    expect(short({ ...base, graduation: { known: true, check: { ...fits, state: "close", label: "x" } } })[0]).toEqual(["graduation", "close", "Graduation close, worth asking"]);
    expect(short({ ...base, graduation: { known: true, check: { ...fits, state: "outside", label: "x" } } })[0]).toEqual(["graduation", "unmet", "Graduation outside the window"]);
  });

  it("says the window is not stated when the person's month is known and the posting has none, and leaves the row out when the month is not known", () => {
    expect(short({ ...base, graduation: { known: true, check: null } })[0]).toEqual(["graduation", "unstated", "Graduation window not stated"]);
    expect(mustHaveRows({ ...base, graduation: { known: false, check: null } }).map((row) => row.key)).toEqual(["family", "level"]);
  });
});

describe("visa and city: shown only once the profile has them", () => {
  it("adds no visa or city row while the profile does not say", () => {
    expect(mustHaveRows(base).map((row) => row.key)).toEqual(["family", "level"]);
  });

  it("checks a person who needs sponsorship against what the posting says, with its sentence", () => {
    const quote = "We are unable to sponsor visas now or in the future.";
    const read = (sponsorship: Requirement): Requirements => ({ sponsorship, optCpt: NONE, citizenship: { ...NONE, basis: "stated" }, relocation: NONE });
    const visa = (requirements: Requirements | null) => mustHaveRows({ ...base, visa: { needsSponsorship: true, requirements } }).at(-1);
    expect(visa(read({ value: "yes", quote: "We sponsor H-1B." }))).toMatchObject({ key: "visa", state: "met", label: "Sponsors visas", quote: "We sponsor H-1B." });
    expect(visa(read({ value: "no", quote }))).toMatchObject({ state: "unmet", label: "No visa sponsorship", quote });
    expect(visa(read(NONE))).toMatchObject({ state: "unstated", label: "Visa not stated" });
    const mixed = "We sponsor visas. Must be a US citizen.";
    expect(visa(read({ value: "unclear", quote: mixed }))).toMatchObject({ state: "unclear", label: "Visa unclear in the posting", quote: mixed });
    expect(visa(null)).toMatchObject({ state: "unread", label: "Visa not read yet" });
  });

  it("adds no visa row for a person who does not need sponsorship", () => {
    expect(mustHaveRows({ ...base, visa: { needsSponsorship: false, requirements: null } }).map((row) => row.key)).not.toContain("visa");
  });

  it("checks the posting's place against the person's cities, remote counting as anywhere", () => {
    const city = (location: string | null) => mustHaveRows({ ...base, city: { cities: ["New York", "San Francisco"], location } }).at(-1);
    expect(city("New York, NY")).toMatchObject({ key: "city", state: "met", label: "New York, as you want", quote: "New York, NY" });
    expect(city("Remote (US)")).toMatchObject({ state: "met", label: "Remote" });
    expect(city("Austin, TX")).toMatchObject({ state: "unmet", label: "Not in your cities" });
    expect(city(null)).toMatchObject({ state: "unstated", label: "Place not stated" });
  });
});

describe("years of experience: checked for someone looking for internships or new grad roles", () => {
  const read: Requirements = { sponsorship: NONE, optCpt: NONE, citizenship: { ...NONE, basis: "stated" }, relocation: NONE };
  const years = (signals: MustHaveInput["experience"]) => mustHaveRows({ ...base, experience: signals }).find((row) => row.key === "years");

  it("says a role needing 3 or more years is not for them, with the posting's sentence", () => {
    const quote = "5+ years of product management experience.";
    expect(years({ requirements: read, years: { min: 5, required: true, needs: true, quote } })).toMatchObject({ state: "unmet", label: "Needs 5+ years", quote });
  });

  it("counts preferred years, or fewer than 3, as fine", () => {
    expect(years({ requirements: read, years: { min: 5, required: false, needs: false, quote: "5 years preferred." } })).toMatchObject({ state: "met", label: "5+ years preferred, not required" });
    expect(years({ requirements: read, years: { min: 1, required: true, needs: false, quote: "1+ year." } })).toMatchObject({ state: "met", label: "1+ year asked" });
  });

  it("says the posting doesn't state years once it has been read, and not read yet before that", () => {
    expect(years({ requirements: read, years: null })).toMatchObject({ state: "unstated", label: "Years not stated" });
    expect(years({ requirements: null, years: null })).toMatchObject({ state: "unread", label: "Years not read yet" });
  });

  it("is left out for someone also looking at senior roles, or with no levels picked", () => {
    expect(mustHaveRows({ ...base, levels: ["entry", "senior"], experience: { requirements: read, years: null } }).map((row) => row.key)).not.toContain("years");
    expect(mustHaveRows({ ...base, levels: [], experience: { requirements: read, years: null } }).map((row) => row.key)).not.toContain("years");
  });
});

describe("mustHaveHeading: the count goes in the heading", () => {
  it("counts the met ones out of all shown", () => {
    const rows = mustHaveRows({ ...base, role: { family: "product", level: "senior", title: "Senior PM" } });
    expect(mustHaveHeading(rows)).toBe("How it fits you · 1 of 2");
    expect(mustHaveHeading([])).toBe("How it fits you");
  });
});
