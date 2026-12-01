import { describe, expect, it } from "vitest";
import { rowToCard } from "../cards/rows";
import { row } from "../cards/testRow";
import type { CompanyRow } from "../companies/types";
import { companiesArgs } from "../companies/remote";
import type { CompanyPage } from "../company/types";
import { SEARCH_RESULTS } from "./constants";
import { connectionFromPage, rankByName, readyToSearch, SEARCH_FETCH, searchFilters } from "./search";

const company = (companyId: number, name: string, oneLiner: string | null = null): CompanyRow => ({
  companyId, name, oneLiner, stage: null, batch: null, investors: [], openRoles: 0, lastPostedAt: null,
});

const page = (over: Partial<CompanyPage> = {}): CompanyPage => {
  const card = rowToCard(row, 200);
  if (!card) throw new Error("the test row did not read");
  return { card, bestRole: null, decision: null, decidedAt: null, ...over };
};

describe("the company search's request", () => {
  it("asks for any company by name, hiring or not, a short list from the first row", () => {
    expect(companiesArgs(searchFilters("  Acme "), 0, SEARCH_FETCH)).toEqual({
      p_query: "Acme", p_stages: [], p_lists: [], p_hiring: false, p_sort: "recent", p_limit: SEARCH_FETCH, p_offset: 0,
    });
  });

  it("keeps the Companies page's 50 when no limit is given", () => {
    expect(companiesArgs(searchFilters("acme"), 0).p_limit).toBe(50);
  });

  it("waits for two letters", () => {
    expect(readyToSearch("a")).toBe(false);
    expect(readyToSearch("  a ")).toBe(false);
    expect(readyToSearch("ac")).toBe(true);
  });
});

describe("rankByName: names that match first", () => {
  it("puts names starting with the words first, then names containing them, then one-liner matches", () => {
    const rows = [company(1, "Billing Co", "acme of billing"), company(2, "Super Acme"), company(3, "Acme AI"), company(4, "acmeworks")];
    expect(rankByName(rows, "acme").map((r) => r.companyId)).toEqual([3, 4, 2, 1]);
  });

  it("shows at most SEARCH_RESULTS", () => {
    const rows = Array.from({ length: 20 }, (_, i) => company(i + 1, `Acme ${i}`));
    expect(rankByName(rows, "acme")).toHaveLength(SEARCH_RESULTS);
  });
});

describe("connectionFromPage: a picked company as a card", () => {
  it("opens the role the page chose for the person, with its family", () => {
    const picked = connectionFromPage(page({ bestRole: "42" }));
    expect(picked.href).toBe("/companies/812?role=42");
    expect(picked.family).toBe("data");
  });

  it("falls back to the newest role, and keeps the published contact", () => {
    const picked = connectionFromPage(page());
    expect(picked.href).toBe("/companies/812?role=41");
    expect(picked.card.person?.contact).toBe("dana@acme.ai");
  });

  it("shows a tracker stage, but not a skipped company or one never decided", () => {
    expect(connectionFromPage(page({ decision: "reached_out" })).stage).toBe("Reached out");
    expect(connectionFromPage(page({ decision: "skipped" })).stage).toBeNull();
    expect(connectionFromPage(page()).stage).toBeNull();
  });
});
