import { describe, expect, it, vi } from "vitest";
import { effectiveHideYears } from "../roles/signalFilters";
import { rolesArgs, type RoleFilters } from "../roles/filters";
import { readInitialProfile, rolesMayStart, startsFromServer } from "./initial";
import { loadProfile } from "./store";
import type { Profile } from "./types";

const profile = (over: Partial<Profile> = {}): Profile => ({
  resumeText: "Economics MA, Python, SQL", resumeName: null, tags: ["python", "sql"], tagsAdded: [], tagsRemoved: [],
  families: ["product"], levels: ["entry"], pitch: null, graduation: null, schools: null, tagsVersion: 1,
  updatedAt: "2026-11-29T10:00:00.000Z", ...over,
} as Profile);

const row = {
  resume_text: "Economics MA, Python, SQL", resume_name: null, tags: ["python", "sql"], tags_added: [], tags_removed: [],
  families: ["product"], levels: ["entry"], pitch: null, graduation: null, schools: null, tags_version: 1,
  updated_at: "2026-11-29T10:00:00.000Z",
};

/** A database that answers the profile read with `answer`, the way supabase-js does. */
const dbAnswering = (answer: { data: unknown; error: { message: string } | null }) => {
  const query = { select: () => query, eq: () => query, maybeSingle: async () => answer };
  return { from: vi.fn(() => query) } as never;
};

describe("readInitialProfile (the server's read, before the page)", () => {
  it("reads the same row, through the same function, the browser would", async () => {
    const server = await readInitialProfile(dbAnswering({ data: row, error: null }), "user_a");
    const browser = await loadProfile(dbAnswering({ data: row, error: null }), "user_a");
    expect(browser.ok).toBe(true);
    expect(server).toEqual({ userId: "user_a", profile: browser.ok ? browser.value : "unreachable" });
  });

  it("says a person has no profile yet, so the first visit still sends them to /start", async () => {
    expect(await readInitialProfile(dbAnswering({ data: null, error: null }), "user_a")).toEqual({ userId: "user_a", profile: null });
  });

  it("gives nothing when the read fails, so the browser reads the profile as before", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await readInitialProfile(dbAnswering({ data: null, error: { message: "timeout" } }), "user_a")).toBeNull();
    log.mockRestore();
  });
});

describe("same roles from the server's profile as from the browser's", () => {
  const filters = { families: null, levels: null, days: 60, query: "", place: "", sort: "fit", hideYears: null } as unknown as RoleFilters;

  it.each([[["entry"]], [["senior"]], [[]]])("sends the same arguments for levels %j", (levels) => {
    const fromServer = profile({ levels: levels as Profile["levels"] });
    const fromBrowser = profile({ levels: levels as Profile["levels"] });
    expect(rolesArgs(filters, 0, fromServer.levels)).toEqual(rolesArgs(filters, 0, fromBrowser.levels));
    expect("p_hide_years" in rolesArgs(filters, 0, fromServer.levels)).toBe(effectiveHideYears(filters, levels));
  });
});

describe("startsFromServer", () => {
  const initial = { userId: "user_a", profile: profile() };

  it("starts ready from the server's profile while Clerk is still loading", () => {
    expect(startsFromServer(initial, null)).toBe(true);
  });

  it("starts ready when Clerk names the same person", () => {
    expect(startsFromServer(initial, "user_a")).toBe(true);
  });

  it("does not use it for someone else", () => {
    expect(startsFromServer(initial, "user_b")).toBe(false);
  });

  it("does not start ready without a server read", () => {
    expect(startsFromServer(null, null)).toBe(false);
  });
});

describe("rolesMayStart", () => {
  const ready = { kind: "ready" as const, profile: profile() };

  it("waits for Clerk: the roles request carries the person's session", () => {
    expect(rolesMayStart(ready, null, "user_a", false)).toBe(false);
  });

  it("starts once Clerk names the profile's owner and no first visit is pending", () => {
    expect(rolesMayStart(ready, "user_a", "user_a", false)).toBe(true);
  });

  it("never starts on someone else's profile", () => {
    expect(rolesMayStart(ready, "user_b", "user_a", false)).toBe(false);
  });

  it("does not start while the first visit sends the person to /start", () => {
    expect(rolesMayStart(ready, "user_a", "user_a", true)).toBe(false);
  });

  it("does not start without a profile, or while it loads", () => {
    expect(rolesMayStart({ kind: "ready", profile: null }, "user_a", "user_a", false)).toBe(false);
    expect(rolesMayStart({ kind: "loading" }, "user_a", "user_a", false)).toBe(false);
  });
});
