import { describe, expect, it } from "vitest";
import { pickLimit, pickOffset, readDry, readTask, TASKS } from "./request";

describe("readTask", () => {
  it("accepts the eight tasks and nothing else", () => {
    expect(TASKS).toContain("search");
    expect(TASKS).toContain("careers");
    for (const t of TASKS) expect(readTask({ task: t })).toBe(t);
    for (const body of [{ task: "drop" }, { task: ["ats"] }, { task: 1 }, {}, null, "ats", []]) expect(readTask(body)).toBeNull();
  });
});

describe("pickLimit", () => {
  it("caps what a caller may ask for: ats 25, tag 300, refresh 25, careers 10", () => {
    expect(pickLimit("ats", 1000)).toBe(25);
    expect(pickLimit("careers", 1000)).toBe(10);
    expect(pickLimit("careers", 25)).toBe(10);
    expect(pickLimit("search", 1000)).toBe(10);
    expect(pickLimit("search", undefined)).toBe(10);
    expect(pickLimit("careers", undefined)).toBe(10);
    expect(pickLimit("tag", 1000)).toBe(300);
    expect(pickLimit("refresh", 1000)).toBe(25);
  });
  it("uses the default when the limit is missing or not a whole number, and never goes below 1", () => {
    expect(pickLimit("ats", undefined)).toBe(20);
    expect(pickLimit("tag", "300")).toBe(200);
    expect(pickLimit("refresh", 2.5)).toBe(25);
    expect(pickLimit("ats", 0)).toBe(1);
    expect(pickLimit("tag", -5)).toBe(1);
  });
});

describe("readDry", () => {
  it("is true for the boolean true, false when dry is false or absent", () => {
    expect(readDry({ dry: true })).toBe(true);
    for (const body of [{ dry: false }, {}, { task: "careers" }]) expect(readDry(body)).toBe(false);
  });
  it("is null (the call gets a 400) for any other value, so a typo never turns a dry run into a real one", () => {
    for (const body of [{ dry: "true" }, { dry: 1 }, { dry: "false" }, { dry: 0 }, { dry: null }, { dry: [] }]) expect(readDry(body), JSON.stringify(body)).toBeNull();
  });
});

describe("pickOffset", () => {
  it("is a whole number from 0 to 10,000, else 0", () => {
    expect(pickOffset(250)).toBe(250);
    expect(pickOffset(10_000_000)).toBe(10_000);
    for (const v of [undefined, -3, 2.5, "50", null]) expect(pickOffset(v)).toBe(0);
  });
});
