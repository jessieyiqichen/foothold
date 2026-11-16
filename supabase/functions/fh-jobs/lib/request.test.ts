import { describe, expect, it } from "vitest";
import { pickLimit, readTask, TASKS } from "./request";

describe("readTask", () => {
  it("accepts the six tasks and nothing else", () => {
    for (const t of TASKS) expect(readTask({ task: t })).toBe(t);
    for (const body of [{ task: "drop" }, { task: ["ats"] }, { task: 1 }, {}, null, "ats", []]) expect(readTask(body)).toBeNull();
  });
});

describe("pickLimit", () => {
  it("caps what a caller may ask for: ats 25, tag 300, refresh 25", () => {
    expect(pickLimit("ats", 1000)).toBe(25);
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
