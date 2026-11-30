import { describe, expect, it } from "vitest";
import {
  DEFAULT_REQUIREMENT_FILTERS, experienceTrigger, parseRequirementFilters, readRequirementFacets, requirementArgs, requirementChips,
  requirementNarrowing, REQUIREMENTS_COPY, workRightsOn, workRightsTrigger, writeRequirementFilters, type RequirementFilters,
} from "./requirementFilters";

const parse = (query: string) => parseRequirementFilters(new URLSearchParams(query));
const write = (filters: RequirementFilters) => {
  const params = new URLSearchParams();
  writeRequirementFilters(params, filters);
  return params.toString();
};
const ALL: RequirementFilters = { noSponsor: true, optCpt: true, noCitizenship: true, relocation: true, maxYears: 3 };

describe("requirement filters in the URL", () => {
  it("are all off by default and write nothing", () => {
    expect(DEFAULT_REQUIREMENT_FILTERS).toEqual({ noSponsor: false, optCpt: false, noCitizenship: false, relocation: false, maxYears: null });
    expect(write(DEFAULT_REQUIREMENT_FILTERS)).toBe("");
  });

  it("write each one that is on and read it back", () => {
    expect(write(ALL)).toBe("nosponsor=1&optcpt=1&nocitizen=1&relocation=1&maxyears=3");
    expect(parse(write(ALL))).toEqual(ALL);
  });

  it("ignore values they do not know, and years other than 1, 3, 5 or 9", () => {
    expect(parse("nosponsor=yes&optcpt=0&maxyears=4")).toEqual(DEFAULT_REQUIREMENT_FILTERS);
    expect(parse("maxyears=9").maxYears).toBe(9);
  });

  it("read the old visa=not_citizens_only link as hiding citizens or clearance only", () => {
    expect(parse("visa=not_citizens_only").noCitizenship).toBe(true);
    expect(parse("visa=sponsors").noCitizenship).toBe(false);
  });
});

describe("requirementArgs: the new database parameters, each only when on", () => {
  it("sends nothing when all are off, so a database without them still answers", () => {
    expect(requirementArgs(DEFAULT_REQUIREMENT_FILTERS)).toEqual({});
  });

  it("sends each one that is on", () => {
    expect(requirementArgs(ALL)).toEqual({ p_hide_no_sponsor: true, p_opt_cpt: true, p_no_citizenship: true, p_relocation: true, p_max_years: 3 });
  });
});

describe("chips and the narrowing count", () => {
  it("give one chip per filter on, each with the filters as they would be without it", () => {
    const chips = requirementChips(ALL);
    expect(chips.map((chip) => chip.label)).toEqual([
      "Hiding roles that won't sponsor", "Hiding no OPT or CPT", "Hiding citizens or clearance only", "Hiding no relocation support", "Up to 3 years",
    ]);
    expect(chips[0].without.noSponsor).toBe(false);
    expect(chips[4].without.maxYears).toBeNull();
  });

  it("count each filter on", () => {
    expect(requirementNarrowing(ALL)).toBe(5);
    expect(requirementNarrowing(DEFAULT_REQUIREMENT_FILTERS)).toBe(0);
  });
});

describe("the two triggers name the filter and what is on", () => {
  it("Work rights: Any, the one thing on, or the first and how many more; the visa sponsorship choice included", () => {
    expect(workRightsTrigger({ ...DEFAULT_REQUIREMENT_FILTERS, visa: null })).toEqual({ name: "Work rights", value: "Any" });
    expect(workRightsTrigger({ ...DEFAULT_REQUIREMENT_FILTERS, visa: "sponsors" }).value).toBe("Sponsors visas");
    expect(workRightsTrigger({ ...ALL, visa: "sponsors" }).value).toBe("Sponsors visas +4");
    expect(workRightsTrigger({ ...DEFAULT_REQUIREMENT_FILTERS, noCitizenship: true, visa: null }).value).toBe("No citizens-only");
  });

  it("Work rights is pressed when any of its five is on", () => {
    expect(workRightsOn({ ...DEFAULT_REQUIREMENT_FILTERS, visa: null })).toBe(false);
    expect(workRightsOn({ ...DEFAULT_REQUIREMENT_FILTERS, visa: "sponsors" })).toBe(true);
    expect(workRightsOn({ ...DEFAULT_REQUIREMENT_FILTERS, relocation: true, visa: null })).toBe(true);
  });

  it("Experience: Any or the most years asked", () => {
    expect(experienceTrigger(null)).toEqual({ name: "Experience", value: "Any" });
    expect(experienceTrigger(1)).toEqual({ name: "Experience", value: "Up to 1 year" });
    expect(experienceTrigger(5).value).toBe("Up to 5 years");
  });

  it("says what roles that don't say anything do", () => {
    expect(REQUIREMENTS_COPY.caption).toBe("Read from each posting; roles that don't say stay in");
  });
});

describe("readRequirementFacets: fh_requirement_facets, eight rows", () => {
  const rows = [
    { facet: "req_no_sponsor", value: "true", n: 8950 }, { facet: "req_opt_cpt", value: "true", n: "9900" },
    { facet: "req_no_citizenship", value: "true", n: 9610 }, { facet: "req_relocation", value: "true", n: 10010 },
    { facet: "req_max_years", value: "1", n: 6020 }, { facet: "req_max_years", value: "3", n: 8110 },
    { facet: "req_max_years", value: "5", n: 9400 }, { facet: "req_max_years", value: "9", n: 10080 },
  ];

  it("reads each option's count", () => {
    const facets = readRequirementFacets(rows);
    expect(facets).toMatchObject({ noSponsor: 8950, optCpt: 9900, noCitizenship: 9610, relocation: 10010 });
    expect([...(facets?.maxYears ?? new Map())]).toEqual([["1", 6020], ["3", 8110], ["5", 9400], ["9", 10080]]);
  });

  it("leaves out rows it does not know and bad counts, and is null for an answer that is not a list", () => {
    const facets = readRequirementFacets([{ facet: "req_tn", value: "true", n: 4 }, { facet: "req_max_years", value: "4", n: 2 }, { facet: "req_opt_cpt", value: "true", n: -1 }]);
    expect(facets).toEqual({ noSponsor: null, optCpt: null, noCitizenship: null, relocation: null, maxYears: new Map() });
    expect(readRequirementFacets({})).toBeNull();
  });
});
