import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MATCHES_COPY } from "../matches/copy";
import { FACETS_RPC, ROLES_RPC } from "./constants";
import { DEFAULT_FILTERS } from "./filters";
import { LOOSEN_COPY, LOOSEN_RPC } from "./loosen";
import { loadLoosen, loadFacets, loadRequirementFacets, loadRoles, type RolesDb } from "./remote";
import { REQUIREMENTS_RPC } from "./requirementFilters";

const row = {
  id: 1, title: "Product Analyst", company_name: "Acme", url: "https://jobs.example.com/1", locations: ["Remote"],
  posted_at: "2026-11-10T10:00:00Z", family: "data", level: "entry", shared: ["sql"], score: 3, total: 807,
};

function fakeDb(data: unknown, fail = false) {
  const calls: unknown[] = [];
  const db = { rpc: async (name: string, args: unknown) => { calls.push([name, args]); return fail ? { data: null, error: { message: "function fh_roles does not exist" } } : { data, error: null }; } };
  return { db: db as unknown as RolesDb, calls };
}

let logged: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  logged = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  logged.mockRestore();
});

describe("loadRoles", () => {
  it("asks fh_roles with the filters and reads the rows and the count", async () => {
    const { db, calls } = fakeDb([row]);
    const result = await loadRoles(db, DEFAULT_FILTERS, 0);
    expect(calls).toEqual([[ROLES_RPC, { p_families: null, p_levels: [], p_days: null, p_query: null, p_place: null, p_sort: "fit", p_limit: 50, p_offset: 0 }]]);
    expect(result).toMatchObject({ ok: true, value: { total: 807 } });
  });

  it("asks for the profile's levels as experience buckets, in the list and in the counts", async () => {
    const { db, calls } = fakeDb([row]);
    await loadRoles(db, DEFAULT_FILTERS, 0, ["entry"]);
    await loadFacets(db, DEFAULT_FILTERS, ["entry"]);
    expect(calls.map((call) => (call as [string, object])[1])).toEqual([
      expect.objectContaining({ p_levels: [], p_experience: ["new_grad", "not_stated"] }), expect.objectContaining({ p_levels: [], p_experience: ["new_grad", "not_stated"] }),
    ]);
  });

  it("gives a line and logs the cause when the request fails", async () => {
    expect(await loadRoles(fakeDb(null, true).db, DEFAULT_FILTERS, 0)).toEqual({ ok: false, message: MATCHES_COPY.loadFailed });
    expect(logged).toHaveBeenCalled();
  });
});

describe("loadFacets", () => {
  it("asks fh_roles_facets with the filters", async () => {
    const { db, calls } = fakeDb([{ facet: "experience", value: "new_grad", n: 4 }]);
    const result = await loadFacets(db, DEFAULT_FILTERS);
    expect(calls).toEqual([[FACETS_RPC, { p_families: null, p_levels: [], p_days: null, p_query: null, p_place: null }]]);
    expect(result.ok && result.value.experience.get("new_grad")).toBe(4);
  });

  it("is a failure, logged, that the page shows as no counts", async () => {
    expect((await loadFacets(fakeDb(null, true).db, DEFAULT_FILTERS)).ok).toBe(false);
    expect(logged).toHaveBeenCalled();
  });
});

describe("loadLoosen: fh_roles_loosen, asked only when few roles fit", () => {
  it("asks with the same filters as the counts and reads one row per filter in force", async () => {
    const { db, calls } = fakeDb([{ filter: "experience", n: 863 }]);
    const result = await loadLoosen(db, DEFAULT_FILTERS, ["intern", "entry"]);
    expect(calls).toEqual([[LOOSEN_RPC, { p_families: null, p_levels: [], p_days: null, p_query: null, p_place: null, p_experience: ["intern", "new_grad", "not_stated"] }]]);
    expect(result).toEqual({ ok: true, value: [{ filter: "experience", n: 863 }] });
  });

  it("is a failure, logged, that the page shows as a line, not as no reasons", async () => {
    expect(await loadLoosen(fakeDb(null, true).db, DEFAULT_FILTERS)).toEqual({ ok: false, message: LOOSEN_COPY.failed });
    expect(logged).toHaveBeenCalled();
  });
});

describe("loadRequirementFacets: fh_requirement_facets, asked only when Work rights opens", () => {
  it("asks with the same filters as the other counts and reads each option's count", async () => {
    const { db, calls } = fakeDb([{ facet: "req_opt_cpt", value: "true", n: 312 }, { facet: "req_max_years", value: "3", n: 80 }]);
    const result = await loadRequirementFacets(db, { ...DEFAULT_FILTERS, relocation: true });
    expect(calls).toEqual([[REQUIREMENTS_RPC, { p_families: null, p_levels: [], p_days: null, p_query: null, p_place: null, p_relocation: true }]]);
    expect(result.ok && result.value.optCpt).toBe(312);
  });

  it("is a failure, logged, that leaves the options without counts", async () => {
    expect((await loadRequirementFacets(fakeDb(null, true).db, DEFAULT_FILTERS)).ok).toBe(false);
    expect(logged).toHaveBeenCalled();
  });
});
