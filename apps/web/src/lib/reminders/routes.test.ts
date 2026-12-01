import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// The Assignment 5 goals store (DataSync) reads goals and entries. Only the old Nudge pages use it, so it is mounted on
// them alone; Foothold's pages must not pay for two reads they never show (speed work, 2026-11-29).
const appPath = (path: string) => fileURLToPath(new URL(`../../app/${path}`, import.meta.url));
const app = (path: string) => readFileSync(appPath(path), "utf8");

const OLD_PAGES = ["goals/layout.tsx", "reminders/layout.tsx", "session/layout.tsx"];
const FOOTHOLD_PAGES = [
  "today/page.tsx", "matches/page.tsx", "companies/(list)/page.tsx", "companies/(list)/layout.tsx", "companies/[id]/page.tsx", "roles/[id]/page.tsx",
  "saved/page.tsx", "profile/page.tsx", "start/page.tsx", "jobs/page.tsx",
  "jobs/internships/page.tsx", "jobs/new-grad/page.tsx", "jobs/remote/page.tsx",
];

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

  it("has no layout in /jobs, which would wrap Foothold's landing pages under it", () => {
    expect(existsSync(appPath("jobs/layout.tsx"))).toBe(false);
  });

  it("sends the old /jobs page to Foothold's Jobs with its query (user, 2026-11-30: redirect, not delete; 2026-12-01: keep the filters)", () => {
    expect(app("jobs/page.tsx")).toMatch(/redirect\(jobsRedirectHref\(await searchParams\)\)/);
  });

  it("keeps reminders planned on every page", () => {
    expect(app("layout.tsx")).toMatch(/<Notifier \/>/);
  });
});
