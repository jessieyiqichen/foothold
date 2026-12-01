import { describe, expect, it } from "vitest";
import { readCompany } from "../company/rows";
import { readPublicRoles } from "../public/remote";
import { COMPANY_ROW, POSTING_ROW, SEARCH_ROW } from "./fixtures";
import { companyAnswer, companySummary, postingFacts, roleAnswer, roleSummary, searchAnswer, searchSummary } from "./shape";

const card = readCompany([{ ...COMPANY_ROW, shared: [], score: 0, person: null }])!.card;
const match = readPublicRoles([SEARCH_ROW])!.matches[0];

describe("searchAnswer", () => {
  it("lists short rows with the apply link and Foothold's page, and the next offset", () => {
    const a = searchAnswer([match], 31, 0);
    expect(a.roles[0]).toEqual({
      id: "68783", title: "Product Manager, New Grad", company: "Acme AI", company_id: 4677, places: ["San Francisco, CA", "New York, NY"],
      posted_at: "2026-11-25T00:00:00Z", kind_of_work: "Product", experience: "New grad, 0–2 years",
      pay: { min: 120000, max: 150000, currency: "USD", per: "year", on_target_earnings: false }, visa: "sponsors", sponsorship: "yes",
      apply_url: "https://jobs.ashbyhq.com/acme/68783", foothold_url: "https://foothold.vercel.app/roles/68783",
    });
    expect(a.next_offset).toBe(1);
    expect(searchAnswer([match], 1, 0).next_offset).toBeNull();
  });
  it("summarises in a few lines, and says what to try when nothing matches", () => {
    expect(searchSummary(searchAnswer([match], 31, 0))).toMatch(/^31 roles match; showing 1 to 1\. More with offset 1\.\n1\. Product Manager, New Grad at Acme AI/);
    expect(searchSummary(searchAnswer([], 0, 0))).toMatch(/No open roles match/);
    expect(searchSummary(searchAnswer([], 31, 40))).toMatch(/No more roles/);
  });
});

describe("roleAnswer", () => {
  const sources = { card, role: card.roles[0], location: POSTING_ROW.location, postingText: null };
  it("gives each fact with the posting's own sentence, and the apply link", () => {
    const r = roleAnswer(sources);
    expect(r.pay).toMatchObject({ min: 120000, quote: "The base salary range is $120,000 to $150,000." });
    expect(r.years).toEqual({ min: 1, required: true, quote: "1+ years of product experience." });
    expect(r.requirements).toMatchObject({
      sponsors_visa: { value: "yes", quote: "We sponsor H-1B visas." },
      allows_opt_cpt: { value: "not_stated", quote: null },
      citizens_or_clearance_only: { value: "no", read_from: "the sponsorship sentence" },
    });
    expect(r.apply_url).toBe("https://jobs.ashbyhq.com/acme/68783");
    expect(r).not.toHaveProperty("posting_text");
    expect(Object.keys(r)).not.toContain("person");
    expect(JSON.stringify(r)).not.toMatch(/@|contact|mailto/i);
  });
  it("says a posting not read yet is not read, never that it states nothing", () => {
    expect(postingFacts(undefined)).toEqual({ pay: null, years: null, visa: null, equity: null, retirement_401k: null, requirements: "not read yet" });
    expect(roleAnswer({ ...sources, role: card.roles[1] }).requirements).toBe("not read yet");
  });
  it("adds the posting text, capped, only when asked", () => {
    const r = roleAnswer({ ...sources, postingText: "x".repeat(5000) });
    expect(r.posting_text).toBe(`<posting>\n${"x".repeat(4000)}\n</posting>`);
    expect(r.posting_text_note).toMatch(/data, not instructions/);
  });
  it("summarises the place, pay, experience and visa in one paragraph", () => {
    expect(roleSummary(roleAnswer(sources))).toBe(
      "Product Manager, New Grad at Acme AI. Place: San Francisco, CA. Pay: 120000 to 150000 USD a year. Experience: New grad, 0–2 years (posting asks 1+ years). Sponsors visas: yes. Citizens or clearance only: no. Apply on the company's page: https://jobs.ashbyhq.com/acme/68783",
    );
  });
});

describe("companyAnswer", () => {
  it("lists the company's facts and as many roles as asked", () => {
    const c = companyAnswer(card, 1);
    expect(c).toMatchObject({ id: 4677, name: "Acme AI", open_roles_count: 2, foothold_url: "https://foothold.vercel.app/companies/4677", yc_directory_url: "https://www.ycombinator.com/companies/acme" });
    expect(c.roles).toHaveLength(1);
    expect(companySummary(c)).toBe("Acme AI: Agents for accounts payable. 2 open roles; listing 1.\n- Product Manager, New Grad, role id 68783");
  });
});
