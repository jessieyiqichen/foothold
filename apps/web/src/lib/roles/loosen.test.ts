import { describe, expect, it } from "vitest";
import { DEFAULT_FILTERS, type RoleFilters } from "./filters";
import { LOOSEN_BELOW, LOOSEN_COPY, loosenReport, readLoosen, shouldExplain } from "./loosen";

const profile = { families: ["product", "research"] as const, levels: ["intern", "entry"] as const };
const picks = { families: [...profile.families], levels: [...profile.levels] };
const filters: RoleFilters = { ...DEFAULT_FILTERS, visa: "not_citizens_only" };

describe("readLoosen: fh_roles_loosen, one row per filter in force", () => {
  it("reads each filter and how many roles there are without it", () => {
    expect(readLoosen([{ filter: "level", n: 863 }, { filter: "hide_years", n: "2103" }])).toEqual([{ filter: "level", n: 863 }, { filter: "hide_years", n: 2103 }]);
  });

  it("drops rows it does not know, and is null for an answer that is not a list", () => {
    expect(readLoosen([{ filter: "astrology", n: 4 }, { filter: "days", n: -1 }, { filter: "place" }, null])).toEqual([]);
    expect(readLoosen({})).toBeNull();
  });
});

describe("shouldExplain: shown when nothing or few roles fit", () => {
  it("is true below the threshold, zero included", () => {
    expect(LOOSEN_BELOW).toBe(10);
    expect(shouldExplain(0)).toBe(true);
    expect(shouldExplain(9)).toBe(true);
    expect(shouldExplain(10)).toBe(false);
  });
});

describe("loosenReport: what holds roles back, yours and the companies', and one filter to loosen at a time", () => {
  const rows = [
    { filter: "level" as const, n: 863 }, { filter: "days" as const, n: 413 }, { filter: "family" as const, n: 1243 },
    { filter: "hide_years" as const, n: 2103 }, { filter: "visa" as const, n: 183 },
  ];
  const report = loosenReport(rows, 3, filters, picks);

  it("puts the person's own filters on their side, named with their current value, each with how many it holds back", () => {
    expect(report.yours).toEqual([
      { filter: "family", label: "Kind: Product +1", heldBack: 1240 },
      { filter: "level", label: "Level: Internship +1", heldBack: 860 },
      { filter: "days", label: "Posted: Last 60 days", heldBack: 410 },
    ]);
  });

  it("puts what each company asks for on the company side", () => {
    expect(report.company).toEqual([
      { filter: "hide_years", label: LOOSEN_COPY.labels.hide_years, heldBack: 2100 },
      { filter: "visa", label: LOOSEN_COPY.labels.citizensOnly, heldBack: 180 },
    ]);
  });

  it("offers to loosen one filter at a time, biggest gain first, each with the filters as they would be", () => {
    expect(report.gains.map((gain) => [gain.filter, gain.label, gain.gain])).toEqual([
      ["hide_years", "Show roles needing years", 2100], ["family", "Any kind of work", 1240], ["level", "Any level", 860],
      ["days", "Any time", 410], ["visa", "Include citizens-only roles", 180],
    ]);
    expect(report.gains[0].without).toEqual({ ...filters, hideYears: false });
    expect(report.gains[1].without).toEqual({ ...filters, families: [] });
    expect(report.gains[3].without).toEqual({ ...filters, days: null });
  });

  it("leaves out a filter that holds nothing back", () => {
    expect(loosenReport([{ filter: "place", n: 3 }], 3, { ...DEFAULT_FILTERS, place: "Austin" }, picks)).toEqual({ yours: [], company: [], gains: [] });
  });

  it("names a filter the page cannot change yet, but offers no key for it", () => {
    const report2 = loosenReport([{ filter: "opt_cpt", n: 40 }], 3, filters, picks);
    expect(report2.company).toEqual([{ filter: "opt_cpt", label: LOOSEN_COPY.labels.opt_cpt, heldBack: 37 }]);
    expect(report2.gains).toEqual([]);
  });

  it("knows the fourteen filters of the final interface: no_sponsor on the company side, equity and 401(k) on the person's", () => {
    const withPerks = { ...filters, equity: true, k401: true };
    const rows = readLoosen([{ filter: "no_sponsor", n: 20 }, { filter: "equity", n: 30 }, { filter: "k401", n: 12 }, { filter: "hide_no_sponsor", n: 9 }]) ?? [];
    expect(rows.map((row) => row.filter)).toEqual(["no_sponsor", "equity", "k401"]);
    const report2 = loosenReport(rows, 5, withPerks, picks);
    expect(report2.company).toEqual([{ filter: "no_sponsor", label: LOOSEN_COPY.labels.no_sponsor, heldBack: 15 }]);
    expect(report2.yours.map((reason) => reason.filter)).toEqual(["equity", "k401"]);
    expect(report2.gains.map((gain) => [gain.filter, gain.gain])).toEqual([["equity", 25], ["k401", 7]]);
    expect(report2.gains[0]?.without.equity).toBe(false);
    expect(report2.gains[1]?.without.k401).toBe(false);
  });

  it("says the visa filter for sponsorship as such", () => {
    expect(loosenReport([{ filter: "visa", n: 50 }], 3, { ...DEFAULT_FILTERS, visa: "sponsors" }, picks).company[0].label).toBe(LOOSEN_COPY.labels.notSponsoring);
  });
});
