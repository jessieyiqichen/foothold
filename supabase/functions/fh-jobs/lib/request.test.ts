import { describe, expect, it } from "vitest";
import { pickLimit, pickOffset, readDry, readTask, TASKS } from "./request";

describe("readTask", () => {
  it("accepts the seven tasks and nothing else", () => {
    expect(TASKS).toContain("careers");
    for (const t of TASKS) expect(readTask({ task: t })).toBe(t);
    for (const body of [{ task: "drop" }, { task: ["ats"] }, { task: 1 }, {}, null, "ats", []]) expect(readTask(body)).toBeNull();
  });
});

describe("pickLimit", () => {
  it("caps what a caller may ask for: ats 25, tag 300, refresh 25, careers 25", () => {
    expect(pickLimit("ats", 1000)).toBe(25);
    expect(pickLimit("careers", 1000)).toBe(25);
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
  it("is true only for the boolean true", () => {
    expect(readDry({ dry: true })).toBe(true);
    for (const body of [{ dry: "true" }, { dry: 1 }, { dry: false }, {}, null, "dry", [true]]) expect(readDry(body)).toBe(false);
  });
});

describe("pickOffset", () => {
  it("is a whole number from 0 to 10,000, else 0", () => {
    expect(pickOffset(250)).toBe(250);
    expect(pickOffset(10_000_000)).toBe(10_000);
    for (const v of [undefined, -3, 2.5, "50", null]) expect(pickOffset(v)).toBe(0);
  });
});
