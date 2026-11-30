import { afterEach, describe, expect, it, vi } from "vitest";
import { afterRead, jobsView, readInitialProfile, readInitialProfileSafely, rolesMayStart, startsFromServer } from "./initial";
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

describe("readInitialProfileSafely (the layout's read, which must never break the page)", () => {
  afterEach(() => vi.useRealTimers());

  it("hands over the profile when the read works", async () => {
    const asked = async () => ({ db: dbAnswering({ data: row, error: null }), userId: "user_a" });
    expect((await readInitialProfileSafely(asked, 3000))?.userId).toBe("user_a");
  });

  it("hands over nothing for a signed-out request", async () => {
    expect(await readInitialProfileSafely(async () => null, 3000)).toBeNull();
  });

  it("hands over nothing, and logs, when getting the database throws", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await readInitialProfileSafely(async () => { throw new Error("no settings"); }, 3000)).toBeNull();
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it("gives up after the time limit, so a slow database never holds the page", async () => {
    vi.useFakeTimers();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const pending = readInitialProfileSafely(() => new Promise(() => {}), 3000);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await pending).toBeNull();
    log.mockRestore();
  });
});

describe("jobsView (what the signed-in Jobs page shows)", () => {
  const ready = (p: Profile | null) => ({ kind: "ready" as const, profile: p });

  it("shows the loading line until Clerk names the person, even with no profile (no 'add your resume' flash)", () => {
    expect(jobsView(ready(null), null, "user_a", false)).toBe("loading");
    expect(jobsView(ready(profile()), null, "user_a", false)).toBe("loading");
  });

  it("shows the loading line while a first visit is sent to /start", () => {
    expect(jobsView(ready(null), "user_a", "user_a", true)).toBe("loading");
    expect(jobsView(ready(profile()), "user_a", "user_a", true)).toBe("loading");
  });

  it("shows the roles once Clerk names the profile's owner", () => {
    expect(jobsView(ready(profile()), "user_a", "user_a", false)).toBe("roles");
  });

  it("asks for a resume only when the owner truly has none and no first visit is pending", () => {
    expect(jobsView(ready(null), "user_a", "user_a", false)).toBe("no-resume");
  });

  it("never shows another person's profile", () => {
    expect(jobsView(ready(profile()), "user_b", "user_a", false)).toBe("loading");
  });

  it("passes a failure through", () => {
    expect(jobsView({ kind: "failed", message: "x" }, "user_a", null, false)).toBe("failed");
  });
});

describe("afterRead (what a browser read leaves on screen, and whose it is)", () => {
  const a = profile({ resumeText: "A's resume" });
  const b = profile({ resumeText: "B's resume" });
  const ok = (p: Profile | null) => ({ ok: true as const, value: p });
  const failed = { ok: false as const, message: "Could not load your profile" };

  it("shows a successful read as the reader's", () => {
    expect(afterRead({ kind: "ready", profile: a }, "user_a", ok(b), "user_b", 0)).toEqual({ state: { kind: "ready", profile: b }, owner: "user_b" });
  });

  it("keeps the server's copy when the same person's first read fails", () => {
    expect(afterRead({ kind: "ready", profile: a }, "user_a", failed, "user_a", 0)).toEqual({ state: { kind: "ready", profile: a }, owner: "user_a" });
  });

  it("never keeps another person's profile when the new person's read fails", () => {
    expect(afterRead({ kind: "ready", profile: a }, "user_a", failed, "user_b", 0)).toEqual({ state: { kind: "failed", message: failed.message }, owner: "user_b" });
  });

  it("shows a failure for a later read, as before", () => {
    expect(afterRead({ kind: "ready", profile: a }, "user_a", failed, "user_a", 1)).toEqual({ state: { kind: "failed", message: failed.message }, owner: "user_a" });
  });
});
