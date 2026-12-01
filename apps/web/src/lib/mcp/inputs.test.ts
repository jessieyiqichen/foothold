import { describe, expect, it } from "vitest";
import { z } from "zod";
import { DEFAULT_FILTERS } from "../roles/filters";
import { draftPromptShape, getCompanyShape, getRoleShape, idInput, personText, searchFilters, searchRolesShape } from "./inputs";

const search = z.object(searchRolesShape);

describe("inputs: every field validated and capped", () => {
  it("takes ids as digits only, as a string or a number", () => {
    expect(idInput.parse("68783")).toBe("68783");
    expect(idInput.parse(68783)).toBe("68783");
    for (const bad of ["0", "-1", "1.5", "12a", "1 or 1=1", "1234567890123456", "", 1.5]) expect(idInput.safeParse(bad).success, String(bad)).toBe(false);
  });
  it("caps limit, offset and the posted window, and knows only the page's kinds and buckets", () => {
    expect(search.safeParse({ limit: 21 }).success).toBe(false);
    expect(search.safeParse({ limit: 0 }).success).toBe(false);
    expect(search.safeParse({ offset: 501 }).success).toBe(false);
    expect(search.safeParse({ posted_within_days: 365 }).success).toBe(false);
    expect(search.safeParse({ posted_within_days: 30 }).success).toBe(true);
    expect(search.safeParse({ kinds_of_work: ["product", "astronaut"] }).success).toBe(false);
    expect(search.safeParse({ experience: ["senior"] }).success).toBe(false);
    expect(search.safeParse({ min_salary_usd: 99999 }).success).toBe(false);
    expect(z.object(getCompanyShape).safeParse({ company_id: "1", roles_limit: 51 }).success).toBe(false);
    expect(z.object(getRoleShape).safeParse({ role_id: "1", include_posting_text: "yes" }).success).toBe(false);
  });
  it("trims search text, takes out control characters, and refuses text far past the cap", () => {
    expect(search.parse({ query: "  pm\u0000\n  " }).query).toBe("pm");
    expect(search.parse({ query: "a".repeat(150) }).query).toHaveLength(100);
    expect(search.safeParse({ query: "a".repeat(201) }).success).toBe(false);
  });
  it("caps the prompt's free text", () => {
    const prompt = z.object(draftPromptShape);
    expect(prompt.safeParse({ role_id: "1", introduction: "a".repeat(601) }).success).toBe(false);
    expect(personText("<b>" + "a".repeat(400), 300)).toHaveLength(300);
    expect(personText(" a <x> b ", 300)).toBe("a  x  b");
  });
});

describe("searchFilters", () => {
  it("is the page's defaults with no profile, newest first and 60 days", () => {
    expect(searchFilters({})).toEqual({ ...DEFAULT_FILTERS, families: [], experience: [], sort: "newest", days: 60 });
  });
});
