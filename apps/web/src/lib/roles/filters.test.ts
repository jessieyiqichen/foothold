import { describe, expect, it } from "vitest";
import {
  activeChips, applyChange, clearAll, DEFAULT_FILTERS, effectiveExperience, effectiveFamilies, filtersToQuery, isFiltering,
  parseFilters, rolesArgs, facetsArgs, narrowingCount, type RoleFilters,
} from "./filters";

const PROFILE = { families: ["product", "research"] as const, levels: ["intern", "entry"] as const };
const profile = { families: [...PROFILE.families], levels: [...PROFILE.levels] };
const parse = (query: string) => parseFilters(new URLSearchParams(query));

describe("parseFilters and filtersToQuery: the filters live in the URL", () => {
  it("reads an empty query as the defaults: the profile's kinds of work and experience, any time, best fit", () => {
    expect(parse("")).toEqual(DEFAULT_FILTERS);
    expect(DEFAULT_FILTERS).toEqual({
      query: "", families: null, experience: null, days: null, place: "", sort: "fit",
      visa: null, minSalary: null, equity: false, k401: false,
      noSponsor: false, optCpt: false, noCitizenship: false, relocation: false,
    });
    expect(filtersToQuery(DEFAULT_FILTERS)).toBe("");
  });

  it("round-trips every filter", () => {
    const filters: RoleFilters = {
      query: "product analyst", families: ["product", "data"], experience: ["new_grad", "not_stated"], days: 7, place: "New York", sort: "newest",
      visa: "sponsors", minSalary: 100000, equity: true, k401: true,
      noSponsor: true, optCpt: true, noCitizenship: true, relocation: true,
    };
    expect(parse(filtersToQuery(filters))).toEqual(filters);
  });

  it("reads an old visa=not_citizens_only link as the citizenship box, the visa choice left off", () => {
    expect(parse("visa=not_citizens_only")).toMatchObject({ visa: null, noCitizenship: true });
    expect(filtersToQuery(parse("visa=not_citizens_only"))).toBe("nocitizen=1");
  });

  it("keeps picks in the list's own order, whatever order the URL had", () => {
    expect(parse("kind=data,product").families).toEqual(["product", "data"]);
  });

  it("tells 'as on my profile' (no key) apart from 'no filter' (an empty key)", () => {
    expect(parse("kind=").families).toEqual([]);
    expect(parse("exp=").experience).toEqual([]);
    expect(filtersToQuery({ ...DEFAULT_FILTERS, families: [], experience: [] })).toBe("kind=&exp=");
  });

  it("loads an old link with Level, Up to N years or Hide roles needing years as Experience, and writes it the new way", () => {
    expect(parse("level=entry&years=hide").experience).toEqual(["new_grad"]);
    expect(parse("maxyears=5").experience).toEqual(["intern", "new_grad", "years_3_5", "not_stated"]);
    expect(filtersToQuery(parse("kind=data&level=intern,entry&maxyears=1"))).toBe("kind=data&exp=intern,new_grad");
  });

  it("reads Any time as no age limit, the default (user, 2026-12-01: \"Yes, widen both\")", () => {
    expect(parse("posted=any").days).toBeNull();
    expect(filtersToQuery({ ...DEFAULT_FILTERS, days: null })).toBe("");
    expect(filtersToQuery({ ...DEFAULT_FILTERS, days: 60 })).toBe("posted=60");
    expect(parse("posted=60").days).toBe(60);
  });

  it("drops what it does not know, keeping the rest", () => {
    expect(parse("kind=product,wizardry,product&exp=boss,years_3_5&posted=5&sort=random&place=%20%20")).toEqual({
      ...DEFAULT_FILTERS, families: ["product"], experience: ["years_3_5"],
    });
  });

  it("caps the search and the place at a sensible length", () => {
    expect(parse(`q=${"a".repeat(500)}`).query).toHaveLength(100);
    expect(parse(`place=${"b".repeat(500)}`).place).toHaveLength(100);
  });
});

describe("effective picks: the profile's until the person changes them here", () => {
  it("uses the profile's kinds of work, and its levels as experience buckets, when the URL does not say", () => {
    expect(effectiveFamilies(DEFAULT_FILTERS, profile)).toEqual(["product", "research"]);
    expect(effectiveExperience(DEFAULT_FILTERS, profile)).toEqual(["intern", "new_grad", "not_stated"]);
    expect(effectiveExperience(DEFAULT_FILTERS, { families: [], levels: ["intern", "entry", "unspecified"] })).toEqual(["intern", "new_grad", "not_stated"]);
  });

  it("uses the URL's when it says, even none", () => {
    expect(effectiveFamilies({ ...DEFAULT_FILTERS, families: ["data"] }, profile)).toEqual(["data"]);
    expect(effectiveExperience({ ...DEFAULT_FILTERS, experience: [] }, profile)).toEqual([]);
  });
});

describe("isFiltering: when a dropdown's trigger is pressed", () => {
  it("is pressed when the filter narrows anything", () => {
    const off = { visa: false, salary: false, equity: false, k401: false, workRights: false };
    expect(isFiltering(DEFAULT_FILTERS, profile)).toEqual({ families: true, experience: true, days: false, place: false, ...off });
    expect(isFiltering({ ...DEFAULT_FILTERS, days: 60 }, profile).days).toBe(true);
    expect(isFiltering({ ...DEFAULT_FILTERS, families: [], experience: [], days: null }, { families: [], levels: [] }))
      .toEqual({ families: false, experience: false, days: false, place: false, ...off });
    expect(isFiltering({ ...DEFAULT_FILTERS, relocation: true, experience: ["years_3_5"] }, profile)).toMatchObject({ workRights: true, experience: true });
    expect(isFiltering({ ...DEFAULT_FILTERS, visa: "sponsors" }, profile).workRights).toBe(true);
    expect(isFiltering({ ...DEFAULT_FILTERS, visa: "sponsors", minSalary: 80000, equity: true, k401: true }, profile))
      .toMatchObject({ visa: true, salary: true, equity: true, k401: true });
    expect(isFiltering({ ...DEFAULT_FILTERS, place: "remote" }, profile).place).toBe(true);
  });
});

describe("activeChips: only what the person changed here, each with a way to take it off", () => {
  const filters: RoleFilters = { ...DEFAULT_FILTERS, query: "analyst", families: null, experience: ["new_grad"], days: 30, place: "remote", sort: "newest" };

  it("lists the search, experience picked here, a changed age and the place; the profile's own picks and the default (any time) are not chips", () => {
    expect(activeChips(filters, profile).map((chip) => chip.label)).toEqual(["“analyst”", "New grad, 0–2 years", "Last 30 days", "Remote"]);
    expect(activeChips(DEFAULT_FILTERS, profile)).toEqual([]);
  });

  it("takes one value off a list picked here", () => {
    const both = { ...filters, families: ["product", "research"] } as RoleFilters;
    expect(activeChips(both, profile).find((chip) => chip.label === "Research")?.without).toEqual({ ...both, families: ["product"] });
    const two = { ...filters, experience: ["new_grad", "not_stated"] } as RoleFilters;
    expect(activeChips(two, profile).find((chip) => chip.label === "Not stated")?.without).toEqual({ ...two, experience: ["new_grad"] });
  });

  it("takes the age off as the default, any time, and the search and place off as empty", () => {
    const chips = activeChips(filters, profile);
    expect(chips.find((chip) => chip.label === "Last 30 days")?.without.days).toBeNull();
    expect(chips.find((chip) => chip.label === "Remote")?.without.place).toBe("");
    expect(chips[0].without.query).toBe("");
  });

  it("names a free-text place as the person typed it; Any time is no filter, so no chip", () => {
    expect(activeChips({ ...DEFAULT_FILTERS, days: null, place: "Austin" }, profile).map((c) => c.label)).toEqual(["Place: Austin"]);
  });

  it("clears to nothing", () => {
    expect(activeChips(clearAll(filters), profile)).toEqual([]);
  });

  it("lists the posting filters after the place, and clears them too", () => {
    const signals = { ...filters, visa: "sponsors", minSalary: 120000, equity: true } as RoleFilters;
    expect(activeChips(signals, profile).map((c) => c.label).slice(-3)).toEqual(["Sponsors visas", "Salary $120k+", "Equity"]);
    expect(activeChips(signals, profile).find((c) => c.label === "Equity")?.without).toEqual({ ...signals, equity: false });
    expect(clearAll(signals)).toMatchObject({ visa: null, minSalary: null, equity: false, k401: false });
  });

  it("lists the requirement filters last, and clears them too", () => {
    const asks = { ...filters, noSponsor: true } as RoleFilters;
    expect(activeChips(asks, profile).map((c) => c.label).slice(-1)).toEqual(["Hiding roles that won't sponsor"]);
    expect(clearAll(asks)).toMatchObject({ noSponsor: false });
  });

  it("clears experience to none, not to the profile's, and leaves the sort", () => {
    expect(clearAll(filters)).toMatchObject({ experience: [], families: [], sort: "newest" });
    expect(activeChips(clearAll(filters), profile)).toEqual([]);
  });
});

describe("what the triggers and the phone button say", () => {
  it("counts every narrowing filter for the phone's Filters button, the profile's included", () => {
    // Two kinds of work, and Internship, New grad and Not stated; any time is no filter
    expect(narrowingCount(DEFAULT_FILTERS, profile)).toBe(5);
    expect(narrowingCount(clearAll(DEFAULT_FILTERS), profile)).toBe(0);
    expect(narrowingCount({ ...DEFAULT_FILTERS, equity: true }, { families: [], levels: [] })).toBe(1);
    expect(narrowingCount({ ...DEFAULT_FILTERS, optCpt: true, experience: ["years_6_plus"] }, { families: [], levels: [] })).toBe(2);
  });
});

describe("applyChange", () => {
  it("returns a new filters object with the change, leaving the old one as it was", () => {
    const before = { ...DEFAULT_FILTERS };
    const after = applyChange(before, { experience: ["years_6_plus"] });
    expect(after.experience).toEqual(["years_6_plus"]);
    expect(before.experience).toBeNull();
  });
});

describe("rolesArgs and facetsArgs: what fh_roles and fh_roles_facets are asked", () => {
  it("sends null for the profile's kinds of work, so the database reads them itself, and never filters by title level", () => {
    expect(rolesArgs(DEFAULT_FILTERS, 0)).toEqual({ p_families: null, p_levels: [], p_days: null, p_query: null, p_place: null, p_sort: "fit", p_limit: 50, p_offset: 0 });
  });

  it("sends the profile's levels as experience buckets, since the database does not read them for Experience", () => {
    expect(rolesArgs(DEFAULT_FILTERS, 0, profile.levels)).toMatchObject({ p_levels: [], p_experience: ["intern", "new_grad", "not_stated"] });
    expect(facetsArgs(DEFAULT_FILTERS, ["senior"])).toMatchObject({ p_experience: ["years_3_5", "years_6_plus", "not_stated"] });
    expect(facetsArgs({ ...DEFAULT_FILTERS, experience: [] }, profile.levels)).not.toHaveProperty("p_experience");
  });

  it("sends the person's picks, an empty list for none, and Remote as its special value", () => {
    const filters: RoleFilters = { ...DEFAULT_FILTERS, query: "  analyst ", families: [], experience: ["new_grad"], days: null, place: "Remote", sort: "newest" };
    expect(rolesArgs(filters, 50, profile.levels)).toEqual({
      p_families: [], p_levels: [], p_days: null, p_query: "analyst", p_place: "remote", p_experience: ["new_grad"], p_sort: "newest", p_limit: 50, p_offset: 50,
    });
    expect(facetsArgs(filters)).toEqual({ p_families: [], p_levels: [], p_days: null, p_query: "analyst", p_place: "remote", p_experience: ["new_grad"] });
  });

  it("adds the posting filters' parameters only when one is set", () => {
    const filters: RoleFilters = { ...DEFAULT_FILTERS, minSalary: 150000 };
    expect(rolesArgs(filters, 0)).toMatchObject({ p_min_salary: 150000 });
    expect(facetsArgs(filters)).toMatchObject({ p_min_salary: 150000 });
    expect(Object.keys(facetsArgs(DEFAULT_FILTERS))).toEqual(["p_families", "p_levels", "p_days", "p_query", "p_place"]);
  });

  it("never sends the old years parameters: Experience does their work", () => {
    const args = facetsArgs(parse("years=hide&maxyears=3"), profile.levels);
    expect(args).not.toHaveProperty("p_hide_years");
    expect(args).not.toHaveProperty("p_max_years");
    expect(args).toMatchObject({ p_experience: ["intern", "new_grad", "not_stated"] });
  });

  it("adds the requirement filters' parameters only when one is on", () => {
    expect(facetsArgs({ ...DEFAULT_FILTERS, noCitizenship: true })).toMatchObject({ p_no_citizenship: true });
    expect(rolesArgs({ ...DEFAULT_FILTERS, relocation: true }, 0)).toMatchObject({ p_relocation: true });
  });

  it("sends a typed place as typed, trimmed", () => {
    expect(rolesArgs({ ...DEFAULT_FILTERS, place: " San Francisco " }, 0).p_place).toBe("San Francisco");
  });
});
