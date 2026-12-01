import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { boardFromSearch, mentions, resultsFrom, searchQuery, SEARCH_SITES } from "./search";

// Shaped like Brave's web search reply (see the fixture's _note): no real reply is saved, as this agent has no key.
const reply = JSON.parse(readFileSync(new URL("../fixtures/careers/brave-boards.json", import.meta.url), "utf8"));
const linear = { name: "Linear", domain: "linear.app", slug: "linear" };

describe("searchQuery", () => {
  it("is the name in quotes and a site: term for each hiring system", () => {
    expect(searchQuery("Linear")).toBe(`"Linear" (${SEARCH_SITES.map((s) => `site:${s}`).join(" OR ")})`);
    expect(SEARCH_SITES).toEqual([
      "jobs.ashbyhq.com", "boards.greenhouse.io", "job-boards.greenhouse.io", "jobs.lever.co", "apply.workable.com", "jobs.smartrecruiters.com",
    ]);
  });
  it("takes quotes, operators' brackets and control characters out of the name, and cuts it at 80 characters", () => {
    expect(searchQuery('Acme "AI" (beta)\n')).toMatch(/^"Acme AI beta" \(/);
    expect(searchQuery("x".repeat(200))).toMatch(new RegExp(`^"${"x".repeat(80)}" `));
  });
  it("is null for a name with nothing left to search", () => {
    for (const n of ["", '""', "  ", "a", null, 5]) expect(searchQuery(n as unknown as string)).toBeNull();
  });
});

describe("resultsFrom", () => {
  it("reads url, title and description as plain text", () => {
    const r = resultsFrom(reply);
    expect(r).toHaveLength(5);
    expect(r[0]).toEqual({ url: "https://jobs.ashbyhq.com/linear", title: "Linear Jobs", description: "Open roles at Linear. Linear is a purpose-built tool for planning and building products." });
  });
  it("drops results that are not the expected shape, and anything that is not a reply", () => {
    const bad = { web: { results: [null, { url: 3, title: "x" }, { title: "no url" }, { url: "https://jobs.lever.co/a", title: 7 }, "x"] } };
    expect(resultsFrom(bad)).toEqual([{ url: "https://jobs.lever.co/a", title: "", description: "" }]);
    for (const v of [null, {}, { web: {} }, { web: { results: "x" } }, "text", []]) expect(resultsFrom(v)).toEqual([]);
  });
  it("keeps at most 20 results", () => {
    const many = { web: { results: Array.from({ length: 50 }, (_, i) => ({ url: `https://jobs.lever.co/c${i}`, title: "t" })) } };
    expect(resultsFrom(many)).toHaveLength(20);
  });
});

describe("mentions", () => {
  it("finds the company's name as whole words, in any case", () => {
    expect(mentions("Open roles at Linear.", "Linear")).toBe(true);
    expect(mentions("jobs at ACME ROBOTICS", "Acme Robotics")).toBe(true);
    expect(mentions("Ramp Health is hiring", "Ramp")).toBe(true);
  });
  it("drops legal suffixes and punctuation from the name, and folds accents on both sides (third review)", () => {
    expect(mentions("Jobs at Acme", "Acme Inc")).toBe(true);
    expect(mentions("Acme - Careers", "Acme, Inc.")).toBe(true);
    expect(mentions("Jobs at Pléo", "Pleo")).toBe(true);
    expect(mentions("Pleo careers", "Pléo")).toBe(true);
    expect(mentions("Acmeinc jobs", "Acme Inc")).toBe(false); // still whole words
  });
  it("does not find it inside another word", () => {
    expect(mentions("LinearB open positions", "Linear")).toBe(false);
    expect(mentions("trampoline parks", "Ramp")).toBe(false);
    expect(mentions("anything", "")).toBe(false);
  });
});

describe("boardFromSearch", () => {
  it("takes Linear's Ashby board: named like Linear, and its result names Linear", () => {
    expect(boardFromSearch(reply, linear)).toEqual({ kind: "read", system: "ashby", slug: "linear", where: "search" });
  });
  it("never takes the reviewer's LinearB result for Linear (named in its description only, board name linearb)", () => {
    const only = { web: { results: [reply.web.results[3]] } };
    expect(boardFromSearch(only, linear)).toEqual({ kind: "unnamed", system: "lever", slug: "linearb", where: "search" });
  });
  it("needs the full name in the result's title: a description naming the company is not enough", () => {
    const r = { web: { results: [{ url: "https://jobs.ashbyhq.com/linear", title: "Careers", description: "Linear is hiring." }] } };
    expect(boardFromSearch(r, linear)).toEqual({ kind: "unnamed", system: "ashby", slug: "linear", where: "search" });
    const scale = { web: { results: [{ url: "https://jobs.ashbyhq.com/scaleai", title: "Scale jobs", description: "Scale AI" }] } };
    expect(boardFromSearch(scale, { name: "Scale AI", domain: null, slug: null })).toMatchObject({ kind: "unnamed" });
  });
  it("takes a board whose title names the company without its legal suffix, and keeps two-letter names strict", () => {
    const r = { web: { results: [{ url: "https://jobs.lever.co/acme", title: "Jobs at Acme", description: "" }] } };
    expect(boardFromSearch(r, { name: "Acme, Inc.", domain: null, slug: null })).toEqual({ kind: "read", system: "lever", slug: "acme", where: "search" });
    const ro = { web: { results: [{ url: "https://jobs.ashbyhq.com/roai", title: "Ro AI jobs", description: "" }] } };
    expect(boardFromSearch(ro, { name: "Ro", domain: null, slug: null })).toMatchObject({ kind: "unnamed" });
  });
  it("never takes a board whose result does not name the company", () => {
    const r = { web: { results: [{ url: "https://jobs.lever.co/acme", title: "Careers", description: "Open positions." }] } };
    expect(boardFromSearch(r, { name: "Acme", domain: null, slug: null })).toEqual({ kind: "unnamed", system: "lever", slug: "acme", where: "search" });
  });
  it("never takes a board not named like the company, even when its result names it", () => {
    const r = { web: { results: [{ url: "https://boards.greenhouse.io/stripe", title: "Acme partners with Stripe", description: "" }] } };
    expect(boardFromSearch(r, { name: "Acme", domain: null, slug: null })).toEqual({ kind: "unnamed", system: "greenhouse", slug: "stripe", where: "search" });
  });
  it("names a SmartRecruiters board without reading it (its API is closed to us by robots.txt)", () => {
    const r = { web: { results: [{ url: "https://jobs.smartrecruiters.com/Acme/7436", title: "Engineer - Acme", description: "" }] } };
    expect(boardFromSearch(r, { name: "Acme", domain: null, slug: null })).toEqual({ kind: "unread", system: "smartrecruiters", slug: "Acme", where: "search" });
  });
  it("finds nothing in an empty or broken reply", () => {
    expect(boardFromSearch({ web: { results: [] } }, linear)).toEqual({ kind: "none" });
    expect(boardFromSearch(null, linear)).toEqual({ kind: "none" });
  });
});
