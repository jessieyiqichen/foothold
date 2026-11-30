import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// The Assignment 5 goals store (DataSync) reads goals and entries. Only the old Nudge pages use it, so it is mounted on
// them alone; Foothold's pages must not pay for two reads they never show (speed work, 2026-11-29).
const app = (path: string) => readFileSync(fileURLToPath(new URL(`../../app/${path}`, import.meta.url)), "utf8");

const OLD_PAGES = ["goals/layout.tsx", "reminders/layout.tsx", "session/layout.tsx", "jobs/page.tsx"];
const FOOTHOLD_PAGES = ["today/page.tsx", "matches/page.tsx", "companies/page.tsx", "saved/page.tsx", "profile/page.tsx"];

describe("where the goals store is connected", () => {
  it("is not in the root layout", () => {
    expect(app("layout.tsx")).not.toMatch(/DataSync/);
  });

  it.each(OLD_PAGES)("is connected for the old page %s", (path) => {
    expect(app(path)).toMatch(/<DataSync \/>/);
  });

  it.each(FOOTHOLD_PAGES)("is not connected for Foothold's %s", (path) => {
    expect(app(path)).not.toMatch(/DataSync/);
  });

  it("keeps reminders planned on every page", () => {
    expect(app("layout.tsx")).toMatch(/<Notifier \/>/);
  });
});
