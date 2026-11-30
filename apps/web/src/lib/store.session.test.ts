import { beforeEach, describe, expect, it, vi } from "vitest";

// The store runs in the browser; these tests give it a small localStorage and window of its own.
const memory = new Map<string, string>();
const localStorage = {
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: vi.fn((key: string, value: string) => void memory.set(key, value)),
  removeItem: (key: string) => void memory.delete(key),
};
Object.assign(globalThis, { window: { localStorage, location: { search: "" } } });

const loadRemote = vi.fn(async (db: { who: string }) => ({ goals: [{ id: `goal-of-${db.who}` }], entries: [] }));
vi.mock("./db/remote", () => ({ loadRemote: (db: { who: string }) => loadRemote(db), saveChanges: vi.fn() }));

const store = await import("./store");
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const dbFor = (who: string) => () => ({ who }) as never;

// DataSync is mounted only on the old Nudge pages since 2026-11-29, so a sign-out on a Foothold page is no longer seen
// by it. These pin what the store does instead (review of speed-chain, finding 1).
describe("the goals store across sign-outs on pages without DataSync", () => {
  beforeEach(async () => {
    store.forgetUnlessSignedIn(null);
    loadRemote.mockClear();
    store.connect("user_a", dbFor("a"));
    await settle();
  });

  it("forgets the last person's goals when someone else is signed in", () => {
    store.forgetUnlessSignedIn("user_b");
    expect(store.currentUserId()).toBeNull();
    expect(store.currentData()).toBeNull();
  });

  it("forgets them when no one is signed in", () => {
    store.forgetUnlessSignedIn(null);
    expect(store.currentUserId()).toBeNull();
  });

  it("keeps them while the same person is signed in", () => {
    store.forgetUnlessSignedIn("user_a");
    expect(store.currentData()?.goals).toEqual([{ id: "goal-of-a" }]);
  });

  it("takes the client of a new session for the same person, without reading the goals again", () => {
    store.connect("user_a", dbFor("a-new-session"));
    expect(store.currentDb()).toEqual({ who: "a-new-session" });
    expect(loadRemote).toHaveBeenCalledTimes(1);
  });
});

describe("deviceReminderKey", () => {
  it("does not touch storage again while the saved settings are unchanged", () => {
    store.deviceReminderKey();
    const writes = localStorage.setItem.mock.calls.length;
    store.deviceReminderKey();
    store.deviceReminderKey();
    expect(localStorage.setItem.mock.calls.length).toBe(writes);
  });
});
