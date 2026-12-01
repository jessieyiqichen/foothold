import { describe, expect, it } from "vitest";
import { experienceTotal, pickedTotal, readFacets } from "./facets";

const rows = [
  { facet: "family", value: "product", n: 120 }, { facet: "family", value: "data", n: 80 },
  { facet: "experience", value: "new_grad", n: 40 }, { facet: "experience", value: "years_6_plus", n: 90 },
  { facet: "level", value: "entry", n: 41 },
  { facet: "days", value: "7", n: 20 }, { facet: "days", value: "30", n: 70 }, { facet: "days", value: "60", n: 150 }, { facet: "days", value: "any", n: 400 },
];

describe("readFacets: the counts beside each option", () => {
  it("reads counts by facet and value", () => {
    const facets = readFacets(rows);
    expect(facets?.family.get("product")).toBe(120);
    expect(facets?.experience.get("years_6_plus")).toBe(90);
    expect(facets?.days.get("any")).toBe(400);
  });

  it("drops rows it does not know (the old app's level rows among them), and accepts a count sent as text", () => {
    const facets = readFacets([{ facet: "family", value: "wizardry", n: 3 }, { facet: "size", value: "big", n: 1 }, { facet: "experience", value: "new_grad", n: "7" }, { facet: "days", value: "60", n: -1 }, null]);
    expect([...(facets?.family ?? [])]).toEqual([]);
    expect(facets?.experience.get("new_grad")).toBe(7);
    expect(Object.keys(readFacets(rows) ?? {})).toEqual(["family", "experience", "experienceAny", "days"]);
    expect(facets?.days.size).toBe(0);
  });

  it("is null when the answer is not a list", () => {
    expect(readFacets({})).toBeNull();
  });
});

describe("experienceTotal: Show N roles for Experience, counted once a role", () => {
  // One role (company and title) can have postings in two buckets, so adding the bucket counts would count it twice;
  // the database counts each set of buckets itself ('experience_any', by bits: Internship 1, New grad 2, 3–5 4, 6+ 8,
  // Not stated 16)
  const counted = readFacets([
    { facet: "experience", value: "new_grad", n: 40 }, { facet: "experience", value: "not_stated", n: 30 },
    { facet: "experience_any", value: "18", n: 61 }, { facet: "experience_any", value: "2", n: 40 }, { facet: "experience_any", value: "31", n: 300 },
    { facet: "experience_any", value: "32", n: 5 }, { facet: "experience_any", value: "0", n: 5 },
  ])!;

  it("reads the server's count for the picked set, not the sum of the buckets", () => {
    expect(experienceTotal(counted, ["new_grad", "not_stated"])).toBe(61);
    expect(pickedTotal(counted.experience, ["new_grad", "not_stated"])).toBe(70);
    expect(experienceTotal(counted, ["new_grad"])).toBe(40);
  });

  it("reads every role for nothing picked, and nothing for a set it was not sent", () => {
    expect(experienceTotal(counted, [])).toBe(300);
    expect(experienceTotal(counted, ["intern"])).toBeNull();
    expect(counted.experienceAny.has("32")).toBe(false);
    expect(counted.experienceAny.has("0")).toBe(false);
  });
});

describe("pickedTotal: the N in Show N roles", () => {
  const facets = readFacets(rows)!;

  it("adds the picked values, since each role has one kind of work", () => {
    expect(pickedTotal(facets.family, ["product", "data"])).toBe(200);
    expect(pickedTotal(facets.experience, ["new_grad"])).toBe(40);
  });

  it("adds every value when nothing is picked, as nothing picked means no filter", () => {
    expect(pickedTotal(facets.family, [])).toBe(200);
  });

  it("counts a value with no row as none", () => {
    expect(pickedTotal(facets.family, ["legal"])).toBe(0);
  });
});
