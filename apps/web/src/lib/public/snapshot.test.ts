import { describe, expect, it, vi } from "vitest";
import { companiesArgs } from "../companies/remote";
import { parseFilters } from "../roles/filters";
import { publicRolesArgs, STATS_RPC, PUBLIC_ROLES_RPC, type PublicDb } from "./remote";
import { DEFAULT_COMPANY_FILTERS, isDefaultView, loadCompaniesSnapshot, loadJobsSnapshot, withDeadline } from "./snapshot";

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
    const d = db({ [PUBLIC_ROLES_RPC]: { data: [], error: null }, [STATS_RPC]: { data: null, error: { message: "boom" } } });
    expect(await loadJobsSnapshot(d)).toEqual({ roles: [], stats: null });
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
