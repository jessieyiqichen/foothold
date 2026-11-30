import { describe, expect, it } from "vitest";
import { kindTrigger, levelTrigger, placeTrigger, postedTrigger, salaryFloorTrigger, triggerText, visaTrigger } from "./triggers";

describe("filter triggers: each button names its filter and its current value (Clera study, lesson 11)", () => {
  it("names the first kind of work and how many more, or Any", () => {
    expect(kindTrigger(["product", "research"])).toEqual({ name: "Kind", value: "Product +1" });
    expect(kindTrigger(["data"])).toEqual({ name: "Kind", value: "Data and analytics" });
    expect(kindTrigger([])).toEqual({ name: "Kind", value: "Any" });
  });

  it("names the first level and how many more, or Any", () => {
    expect(levelTrigger(["intern", "entry"])).toEqual({ name: "Level", value: "Internship +1" });
    expect(levelTrigger([])).toEqual({ name: "Level", value: "Any" });
  });

  it("names the age, the place, the visa answer and the salary floor, or their open value", () => {
    expect(postedTrigger(60)).toEqual({ name: "Posted", value: "Last 60 days" });
    expect(postedTrigger(null)).toEqual({ name: "Posted", value: "Any time" });
    expect(placeTrigger("remote")).toEqual({ name: "Location", value: "Remote" });
    expect(placeTrigger("San Francisco Bay Area, CA")).toEqual({ name: "Location", value: "San Francisco Ba…" });
    expect(placeTrigger("  ")).toEqual({ name: "Location", value: "Anywhere" });
    expect(visaTrigger(null)).toEqual({ name: "Visa", value: "Any" });
    expect(salaryFloorTrigger(80000)).toEqual({ name: "Salary", value: "$80k+" });
    expect(salaryFloorTrigger(null)).toEqual({ name: "Salary", value: "Any" });
  });

  it("reads as one name for a screen reader, the filter then its value", () => {
    expect(triggerText({ name: "Kind", value: "Product +1" })).toBe("Kind: Product +1");
  });
});
