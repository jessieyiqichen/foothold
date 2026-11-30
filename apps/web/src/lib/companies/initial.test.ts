import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_COMPANY_FILTERS } from "../public/snapshot";
import { COMPANIES_RPC } from "./constants";
import { companiesArgs, loadCompanies } from "./remote";
import { AUTHENTICATED_STATEMENT_TIMEOUT_MS, FIRST_PAGE_LIMIT_MS, firstFilters, readFirstPageSafely, servedFor, takeFresh, type CompaniesStart } from "./initial";

const row = {
  company_id: 7, name: "Acme Robotics", one_liner: "Robots for farms", stage: "seed", batch: null, investors: ["Accel"],
  open_roles: 4, last_posted_at: "2026-11-29T10:00:00.000Z", score: 0.8, total: 1,
};

/** A database that answers one rpc call with `answer` and records what it was asked. */
function dbAnswering(answer: { data: unknown; error: { message: string } | null }) {
  const calls: { name: string; args: unknown }[] = [];
  const rpc = vi.fn((name: string, args: unknown) => {
    calls.push({ name, args });
    const reply = Promise.resolve(answer);
    return Object.assign(reply, { abortSignal: () => reply });
  });
  return { calls, db: { rpc } as never };
}

describe("the server's first page asks exactly what the browser's first read asks", () => {
  it("signed in, the first view is the screen's default filters in the fit order", () => {
    expect(firstFilters).toEqual({ ...DEFAULT_COMPANY_FILTERS, sort: "fit" });
  });

  it("calls the same function with the same arguments as the browser's loadCompanies", async () => {
    const server = dbAnswering({ data: [row], error: null });
    const browser = dbAnswering({ data: [row], error: null });
    const start = await readFirstPageSafely(async () => ({ db: server.db, userId: "user_a" }), 3000);
    const page = await loadCompanies(browser.db, { ...DEFAULT_COMPANY_FILTERS, sort: "fit" }, 0);
    expect(server.calls).toEqual([{ name: COMPANIES_RPC, args: companiesArgs(firstFilters, 0) }]);
    expect(server.calls).toEqual(browser.calls);
    expect(page.ok && start?.page).toEqual(page.ok ? page.value : null);
    expect(start?.userId).toBe("user_a");
  });
});

describe("readFirstPageSafely never holds the page or breaks it", () => {
  afterEach(() => vi.useRealTimers());

  it("gives nothing for a signed-out request", async () => {
    expect(await readFirstPageSafely(async () => null, 3000)).toBeNull();
  });

  it("gives nothing, and logs, when the database answers with an error", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { db } = dbAnswering({ data: null, error: { message: "canceling statement due to statement timeout" } });
    expect(await readFirstPageSafely(async () => ({ db, userId: "user_a" }), 3000)).toBeNull();
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it("gives nothing, and logs, when getting the database throws", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await readFirstPageSafely(async () => { throw new Error("no settings"); }, 3000)).toBeNull();
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it("gives up after the time limit, so the browser reads the list itself", async () => {
    vi.useFakeTimers();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const pending = readFirstPageSafely(() => new Promise(() => {}), 3000);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await pending).toBeNull();
    log.mockRestore();
  });
});

describe("servedFor (whose first page may be shown)", () => {
  const start: CompaniesStart = { userId: "user_a", page: { rows: [], total: 0 } };

  it("is shown while Clerk is still loading: it was read for this request's own session", () => {
    expect(servedFor(start, null, false)).toBe(start);
  });

  it("is shown when Clerk names the same person", () => {
    expect(servedFor(start, "user_a", true)).toBe(start);
  });

  it("is never shown to someone else", () => {
    expect(servedFor(start, "user_b", true)).toBeNull();
  });

  it("is dropped when Clerk has loaded and nobody is signed in (the session ended meanwhile)", () => {
    expect(servedFor(start, null, true)).toBeNull();
  });

  it("is nothing without a server read", () => {
    expect(servedFor(null, "user_a", true)).toBeNull();
  });
});

describe("takeFresh (the first page is used once, on the navigation that brought it)", () => {
  it("is fresh the first time and stale after, so Back reads the list again", () => {
    const seen = new WeakSet<object>();
    const start: CompaniesStart = { userId: "user_a", page: { rows: [], total: 0 } };
    expect(takeFresh(seen, start)).toBe(true);
    expect(takeFresh(seen, start)).toBe(false);
  });

  it("treats every new server read as fresh", () => {
    const seen = new WeakSet<object>();
    expect(takeFresh(seen, { userId: "user_a", page: { rows: [], total: 0 } })).toBe(true);
    expect(takeFresh(seen, { userId: "user_a", page: { rows: [], total: 0 } })).toBe(true);
  });
});

describe("the screen recognises the server's first page", () => {
  it("builds the same key from its own default state and the fit order as the server's filters", async () => {
    const { filtersKey } = await import("../../components/companies/useCompanies");
    const onScreen = { query: DEFAULT_COMPANY_FILTERS.query, stage: DEFAULT_COMPANY_FILTERS.stage, backer: DEFAULT_COMPANY_FILTERS.backer, hiring: DEFAULT_COMPANY_FILTERS.hiring };
    expect(filtersKey({ ...onScreen, sort: "fit" })).toBe(filtersKey(firstFilters));
  });

  it("does not match once a filter differs, so that list is read in the browser", async () => {
    const { filtersKey } = await import("../../components/companies/useCompanies");
    expect(filtersKey({ ...firstFilters, hiring: false })).not.toBe(filtersKey(firstFilters));
    expect(filtersKey({ ...firstFilters, sort: "recent" })).not.toBe(filtersKey(firstFilters));
  });
});

describe("the Companies list's skeleton covers the list alone", () => {
  const app = async (path: string) => {
    const { existsSync, readFileSync } = await import("node:fs");
    const { fileURLToPath } = await import("node:url");
    const file = fileURLToPath(new URL(`../../app/companies/${path}`, import.meta.url));
    return existsSync(file) ? readFileSync(file, "utf8") : null;
  };

  it("the list has a loading.tsx, which Next prefetches for a dynamic route, so a click shows the skeleton at once", async () => {
    expect(await app("(list)/loading.tsx")).toMatch(/<CompaniesPageSkeleton \/>/);
  });

  it("no loading.tsx sits above a company's own page, which would show the list's skeleton first", async () => {
    expect(await app("loading.tsx")).toBeNull();
    expect(await app("[id]/page.tsx")).not.toBeNull();
  });
});

describe("the server's read never runs alongside a second one (live, 2026-11-30: 3 s give-up, then the browser's read, stacked)", () => {
  it("stops its own request when the page stops waiting, so it does not run on beside the browser's read", async () => {
    vi.useFakeTimers();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    let seen: AbortSignal | null = null;
    const hanging = { rpc: vi.fn(() => ({ abortSignal: (signal: AbortSignal) => { seen = signal; return new Promise(() => {}); } })) } as never;
    const pending = readFirstPageSafely(async () => ({ db: hanging, userId: "user_a" }), FIRST_PAGE_LIMIT_MS);
    await vi.advanceTimersByTimeAsync(FIRST_PAGE_LIMIT_MS);
    expect(await pending).toBeNull();
    expect(seen).not.toBeNull();
    expect(seen!.aborted).toBe(true);
    log.mockRestore();
    vi.useRealTimers();
  });

  it("waits past the database's limit for a signed-in request", () => {
    expect(FIRST_PAGE_LIMIT_MS).toBeGreaterThan(AUTHENTICATED_STATEMENT_TIMEOUT_MS);
  });

  it("asks once on the server: a statement timeout is not retried there, the browser asks after it has ended", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const server = dbAnswering({ data: null, error: { message: "canceling statement due to statement timeout" } });
    expect(await readFirstPageSafely(async () => ({ db: server.db, userId: "user_a" }), FIRST_PAGE_LIMIT_MS)).toBeNull();
    expect(server.calls).toHaveLength(1);
    log.mockRestore();
  });

  it("the browser's own read still retries a statement timeout once, as before", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const browser = dbAnswering({ data: null, error: { message: "canceling statement due to statement timeout" } });
    await loadCompanies(browser.db, firstFilters, 0);
    expect(browser.calls).toHaveLength(2);
    log.mockRestore();
  });
});
