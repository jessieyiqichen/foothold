import { describe, expect, it } from "vitest";
import { experienceTrigger, kindTrigger, placeTrigger, postedTrigger, salaryFloorTrigger, triggerText } from "./triggers";

describe("filter triggers: each button names its filter and its current value (Clera study, lesson 11)", () => {
  it("names the first kind of work and how many more, or Any", () => {
    expect(kindTrigger(["product", "research"])).toEqual({ name: "Kind", value: "Product +1" });
    expect(kindTrigger(["data"])).toEqual({ name: "Kind", value: "Data and analytics" });
    expect(kindTrigger([])).toEqual({ name: "Kind", value: "Any" });
  });

  it("names the first experience bucket, in short, and how many more, or Any", () => {
    expect(experienceTrigger(["intern", "new_grad"])).toEqual({ name: "Experience", value: "Internship +1" });
    expect(experienceTrigger(["new_grad"])).toEqual({ name: "Experience", value: "New grad" });
    expect(experienceTrigger(["years_6_plus", "not_stated"])).toEqual({ name: "Experience", value: "6+ years +1" });
    expect(experienceTrigger([])).toEqual({ name: "Experience", value: "Any" });
  });

  it("names the age, the place and the salary floor, or their open value", () => {
    expect(postedTrigger(60)).toEqual({ name: "Posted", value: "Last 60 days" });
    expect(postedTrigger(null)).toEqual({ name: "Posted", value: "Any time" });
    expect(placeTrigger("remote")).toEqual({ name: "Location", value: "Remote" });
    expect(placeTrigger("San Francisco Bay Area, CA")).toEqual({ name: "Location", value: "San Francisco Ba…" });
    expect(placeTrigger("  ")).toEqual({ name: "Location", value: "Anywhere" });
    expect(salaryFloorTrigger(80000)).toEqual({ name: "Salary", value: "$80k+" });
    expect(salaryFloorTrigger(null)).toEqual({ name: "Salary", value: "Any" });
  });

  it("reads as one name for a screen reader, the filter then its value", () => {
    expect(triggerText({ name: "Kind", value: "Product +1" })).toBe("Kind: Product +1");
    expect(triggerText({ name: "", value: "Close it" })).toBe("Close it");
  });
});
