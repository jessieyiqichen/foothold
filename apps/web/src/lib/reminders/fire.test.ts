import { describe, expect, it, vi } from "vitest";
import { nudgeToShow, reminderKey } from "./fire";
import type { Entry, Goal } from "../types";

const goal = (over: Partial<Goal> = {}): Goal => ({
  id: "g1",
  verb: "Send",
  title: "Send applications",
  unit: "applications",
  type: "daily",
  target: 2,
  deadline: null,
  link: null,
  startDate: "2026-11-01",
  pauses: [],
  createdAt: "2026-11-01T00:00:00Z",
  ...over,
});

const TODAY = "2026-11-29";
const doneToday = (id: string): Entry => ({ id: "e1", goalId: id, date: TODAY, amount: 2, at: `${TODAY}T09:00:00Z` });

describe("reminderKey", () => {
  it("is empty when reminders are off, so nothing is planned", () => {
    expect(reminderKey({ notificationsOn: false, reminderTimes: ["10:00"] })).toBe("");
  });

  it("is empty when no time is chosen", () => {
    expect(reminderKey({ notificationsOn: true, reminderTimes: [] })).toBe("");
  });

  it("names the chosen times when reminders are on", () => {
    expect(reminderKey({ notificationsOn: true, reminderTimes: ["10:00", "20:00"] })).toBe("10:00,20:00");
  });
});

describe("nudgeToShow", () => {
  it("uses the goals a Nudge page already loaded and reads nothing", async () => {
    const read = vi.fn();
    const line = await nudgeToShow(TODAY, 15, { goals: [goal()], entries: [] }, read);
    expect(line).toEqual(expect.any(String));
    expect(read).not.toHaveBeenCalled();
  });

  it("reads the goals at the reminder when no Nudge page loaded them", async () => {
    const read = vi.fn().mockResolvedValue({ goals: [goal()], entries: [] });
    const line = await nudgeToShow(TODAY, 15, null, read);
    expect(read).toHaveBeenCalledOnce();
    expect(line).toEqual(expect.any(String));
  });

  it("says nothing once every goal was started today", async () => {
    const line = await nudgeToShow(TODAY, 15, { goals: [goal()], entries: [doneToday("g1")] }, vi.fn());
    expect(line).toBeNull();
  });

  it("says nothing when there are no goals", async () => {
    expect(await nudgeToShow(TODAY, 15, { goals: [], entries: [] }, vi.fn())).toBeNull();
  });

  it("says nothing, and logs, when the goals cannot be read", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const line = await nudgeToShow(TODAY, 15, null, vi.fn().mockRejectedValue(new Error("offline")));
    expect(line).toBeNull();
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});
