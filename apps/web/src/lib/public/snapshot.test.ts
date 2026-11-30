import { describe, expect, it, vi } from "vitest";
import { companiesArgs } from "../companies/remote";
import { parseFilters } from "../roles/filters";
import { publicRolesArgs, STATS_RPC, PUBLIC_ROLES_RPC, type PublicDb } from "./remote";
import { readCompaniesPage } from "../companies/remote";
import { readPublicRoles, readStats } from "./remote";
import { consumeServed, DEFAULT_COMPANY_FILTERS, isDefaultView, loadCompaniesSnapshot, loadJobsSnapshot, withDeadline } from "./snapshot";

const db = (answers: Record<string, { data?: unknown; error?: { message: string } | null }>) => {
  const rpc = vi.fn(async (name: string) => answers[name] ?? { data: null, error: { message: "no such function" } });
  return Object.assign({ rpc } as unknown as PublicDb, { rpc });
};

describe("isDefaultView: only the unfiltered first page is served from the cache", () => {
  it("is the default with no query string", () => {
    expect(isDefaultView({})).toBe(true);
  });

  it("is not the default with any key, even an empty one (kind= means no kind of work)", () => {
    for (const params of [{ q: "pm" }, { kind: "" }, { posted: "any" }, { place: "remote" }, { level: "intern" }, { sort: "newest" }]) {
      expect(isDefaultView(params), JSON.stringify(params)).toBe(false);
    }
  });
});

describe("loadJobsSnapshot: the default Jobs page and the numbers, as public data", () => {
  it("asks for exactly what the signed-out page would ask for on its own", async () => {
    const d = db({ [PUBLIC_ROLES_RPC]: { data: [{ id: 1 }], error: null }, [STATS_RPC]: { data: [{ open_roles: 3 }], error: null } });
    const snap = await loadJobsSnapshot(d);
    expect(d.rpc).toHaveBeenCalledWith(PUBLIC_ROLES_RPC, publicRolesArgs(parseFilters(new URLSearchParams()), 0));
    expect(d.rpc).toHaveBeenCalledWith(STATS_RPC, {});
    expect(snap).toEqual({ roles: [{ id: 1 }], stats: [{ open_roles: 3 }] });
  });

  it("throws when the roles fail, so a failure is never cached (the page then reads them itself)", async () => {
    const d = db({ [PUBLIC_ROLES_RPC]: { data: null, error: { message: "canceling statement due to statement timeout" } }, [STATS_RPC]: { data: [], error: null } });
    await expect(loadJobsSnapshot(d)).rejects.toThrow(/fh_public_roles/);
  });

  it("keeps the roles when only the numbers fail; the strip then reads them itself", async () => {
    const d = db({ [PUBLIC_ROLES_RPC]: { data: [{ id: 1 }], error: null }, [STATS_RPC]: { data: null, error: { message: "boom" } } });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await loadJobsSnapshot(d)).toEqual({ roles: [{ id: 1 }], stats: null });
    log.mockRestore();
  });

  it("throws when the answer is not a list", async () => {
    const d = db({ [PUBLIC_ROLES_RPC]: { data: { not: "a list" }, error: null }, [STATS_RPC]: { data: [], error: null } });
    await expect(loadJobsSnapshot(d)).rejects.toThrow();
  });
});

describe("loadCompaniesSnapshot: the default Companies page", () => {
  it("asks with the signed-out defaults: hiring now, newest first, first page", async () => {
    const d = db({ fh_companies_list: { data: [{ company_id: 1 }], error: null } });
    expect(await loadCompaniesSnapshot(d)).toEqual([{ company_id: 1 }]);
    expect(DEFAULT_COMPANY_FILTERS).toEqual({ query: "", stage: "", backer: "", hiring: true, sort: "recent" });
    expect(d.rpc).toHaveBeenCalledWith("fh_companies_list", companiesArgs(DEFAULT_COMPANY_FILTERS, 0));
  });

  it("throws on an error, so it is not cached", async () => {
    await expect(loadCompaniesSnapshot(db({ fh_companies_list: { data: null, error: { message: "boom" } } }))).rejects.toThrow();
  });
});

describe("withDeadline: the page never waits long for a cache fill", () => {
  it("gives the answer when it comes in time", async () => {
    expect(await withDeadline(Promise.resolve(5), 50)).toBe(5);
  });

  it("gives null after the deadline, and null on an error", async () => {
    vi.useFakeTimers();
    const slow = new Promise<number>((resolve) => setTimeout(() => resolve(5), 10_000));
    const raced = withDeadline(slow, 1500);
    await vi.advanceTimersByTimeAsync(1500);
    expect(await raced).toBeNull();
    vi.useRealTimers();
    expect(await withDeadline(Promise.reject(new Error("x")), 50)).toBeNull();
  });
});

// Real rows, as in lib/public/remote.test.ts and lib/companies/remote.test.ts
const ROLE_ROW = { id: 7, title: "Product Manager", company_id: 3475, company_name: "Bolna AI", url: "https://jobs.ashbyhq.com/bolna/7", locations: ["Bengaluru"], posted_at: "2026-11-20T00:00:00Z", family: "product", level: "unspecified", total: 1416 };
const COMPANY_ROW = { company_id: 3475, name: "Bolna AI", one_liner: "Voice AI", stage: "Early", batch: "F25", investors: [], open_roles: 10, last_posted_at: "2026-11-20T00:00:00Z", score: null, total: 1372 };
const STATS_ROW = { open_roles: 17146, added_week: 4057, hiring_companies: 1370 };
const throughCache = <T>(value: T): unknown => JSON.parse(JSON.stringify(value));

describe("review fixes (2026-11-30)", () => {
  it("never keeps an empty default page: a passing empty answer would show 'no roles' to everyone for minutes", async () => {
    await expect(loadJobsSnapshot(db({ [PUBLIC_ROLES_RPC]: { data: [], error: null }, [STATS_RPC]: { data: [STATS_ROW], error: null } }))).rejects.toThrow(/empty/);
    await expect(loadCompaniesSnapshot(db({ fh_companies_list: { data: [], error: null } }))).rejects.toThrow(/empty/);
  });

  it("reads real rows after the trip through the cache (JSON), as the page does", async () => {
    const jobs = await loadJobsSnapshot(db({ [PUBLIC_ROLES_RPC]: { data: [ROLE_ROW], error: null }, [STATS_RPC]: { data: [STATS_ROW], error: null } }));
    const cached = throughCache(jobs) as typeof jobs;
    expect(readPublicRoles(cached.roles)?.matches[0]).toMatchObject({ id: "7", title: "Product Manager", companyName: "Bolna AI", shared: [], score: 0 });
    expect(readStats(cached.stats)).toEqual({ openRoles: 17146, addedWeek: 4057, hiringCompanies: 1370 });
    const companies = throughCache(await loadCompaniesSnapshot(db({ fh_companies_list: { data: [COMPANY_ROW], error: null } })));
    expect(readCompaniesPage(companies)).toMatchObject({ total: 1372, rows: [{ companyId: 3475, name: "Bolna AI", openRoles: 10 }] });
  });

  it("logs when the deadline passes, so the miss rate can be counted", async () => {
    vi.useFakeTimers();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const raced = withDeadline(new Promise<number>(() => {}), 1500, "jobs");
    await vi.advanceTimersByTimeAsync(1500);
    expect(await raced).toBeNull();
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/jobs.*1500/));
    log.mockRestore();
    vi.useRealTimers();
  });

  it("consumeServed: true once for a page the server served, then false (the next read is the page's own)", () => {
    const flag = { current: true };
    expect(consumeServed(flag)).toBe(true);
    expect(consumeServed(flag)).toBe(false);
    expect(consumeServed({ current: false })).toBe(false);
  });
});
