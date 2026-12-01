import { describe, expect, it } from "vitest";
import {
  DEFAULT_SIGNAL_FILTERS, parseSignalFilters, salaryChoiceLabel, salaryTrigger, signalArgs, signalChips, signalNarrowing, writeSignalFilters,
  type SignalFilters,
} from "./signalFilters";

const parse = (query: string) => parseSignalFilters(new URLSearchParams(query));
const write = (filters: SignalFilters) => {
  const params = new URLSearchParams();
  writeSignalFilters(params, filters);
  return params.toString();
};

describe("parseSignalFilters and writeSignalFilters: shareable in the URL", () => {
  it("reads no keys as the defaults, and writes the defaults as nothing", () => {
    expect(parse("")).toEqual(DEFAULT_SIGNAL_FILTERS);
    expect(DEFAULT_SIGNAL_FILTERS).toEqual({ visa: null, minSalary: null, equity: false, k401: false });
    expect(write(DEFAULT_SIGNAL_FILTERS)).toBe("");
  });

  it("round-trips every filter", () => {
    const filters: SignalFilters = { visa: "not_citizens_only", minSalary: 120000, equity: true, k401: true };
    expect(write(filters)).toBe("visa=not_citizens_only&salary=120k&equity=1&401k=1");
    expect(parse(write(filters))).toEqual(filters);
  });

  it("leaves an old years=hide link to Experience, which reads it", () => {
    expect(parse("years=hide")).toEqual(DEFAULT_SIGNAL_FILTERS);
  });

  it("drops what it does not know", () => {
    expect(parse("years=maybe&visa=always&salary=95k&equity=yes&401k=0")).toEqual(DEFAULT_SIGNAL_FILTERS);
    expect(parse("salary=120000").minSalary).toBeNull();
  });
});

describe("signalArgs: the parameters go only when a filter is on (null means off on the server)", () => {
  it("sends nothing for the defaults, and never p_hide_years", () => {
    expect(signalArgs(DEFAULT_SIGNAL_FILTERS)).toEqual({});
  });

  it("sends each filter that is on", () => {
    expect(signalArgs({ visa: "sponsors", minSalary: 80000, equity: true, k401: true }))
      .toEqual({ p_visa: "sponsors", p_min_salary: 80000, p_equity: true, p_k401: true });
  });
});

describe("signalChips", () => {
  it("names each filter the person set, with the filters as they would be without it", () => {
    const filters: SignalFilters = { visa: "sponsors", minSalary: 150000, equity: true, k401: true };
    const chips = signalChips(filters);
    expect(chips.map((chip) => chip.label)).toEqual(["Sponsors visas", "Salary $150k+", "Equity", "401(k)"]);
    expect(chips.map((chip) => chip.without)).toEqual([
      { ...filters, visa: null }, { ...filters, minSalary: null }, { ...filters, equity: false }, { ...filters, k401: false },
    ]);
  });

  it("names the other choices plainly, and the defaults not at all", () => {
    expect(signalChips({ ...DEFAULT_SIGNAL_FILTERS, visa: "not_citizens_only" }).map((c) => c.label)).toEqual(["Hiding citizens-only roles"]);
    expect(signalChips(DEFAULT_SIGNAL_FILTERS)).toEqual([]);
  });

  it("keeps the rest of a wider filters object in `without`", () => {
    const wider = { ...DEFAULT_SIGNAL_FILTERS, equity: true, query: "pm" };
    expect(signalChips(wider)[0].without).toEqual({ ...wider, equity: false });
  });
});

describe("what the triggers and the phone button say", () => {
  it("names the visa and salary choice on their triggers", () => {
    expect(salaryTrigger(null)).toBe("Minimum salary");
    expect(salaryTrigger(200000)).toBe("$200k+");
    expect(salaryChoiceLabel(null)).toBe("Any");
    expect(salaryChoiceLabel(60000)).toBe("$60k");
  });

  it("counts every narrowing filter", () => {
    expect(signalNarrowing(DEFAULT_SIGNAL_FILTERS)).toBe(0);
    expect(signalNarrowing({ visa: "sponsors", minSalary: 60000, equity: true, k401: false })).toBe(3);
  });
});
