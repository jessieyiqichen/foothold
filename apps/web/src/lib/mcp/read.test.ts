import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MCP_COPY } from "./constants";
import { COMPANY_ROW, fakeDb } from "./fixtures";
import { loadPublicCompany, loadRole, searchArgs, searchRoles } from "./read";

let logged: ReturnType<typeof vi.spyOn>;
beforeEach(() => { logged = vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => logged.mockRestore());

describe("searchArgs: the agent's search as the Jobs page sends it", () => {
  it("defaults to 60 days, newest first, no profile, 10 roles", () => {
    expect(searchArgs({})).toMatchObject({ p_days: 60, p_families: [], p_levels: [], p_query: null, p_place: null, p_limit: 10, p_offset: 0 });
    expect(searchArgs({})).not.toHaveProperty("p_experience");
    expect(searchArgs({})).not.toHaveProperty("p_visa");
  });
  it("sends each filter only when it is on, under the page's parameter names", () => {
    const args = searchArgs({
      query: "pm", kinds_of_work: ["product"], experience: ["new_grad"], place: "Remote", posted_within_days: 7, sponsors_visa: true,
      hide_wont_sponsor: true, hide_citizens_only: true, hide_opt_cpt_ban: true, hide_no_relocation: true, min_salary_usd: 100000, limit: 20, offset: 40,
    });
    expect(args).toMatchObject({
      p_query: "pm", p_families: ["product"], p_experience: ["new_grad"], p_place: "remote", p_days: 7, p_visa: "sponsors",
      p_hide_no_sponsor: true, p_no_citizenship: true, p_opt_cpt: true, p_relocation: true, p_min_salary: 100000, p_limit: 20, p_offset: 40,
    });
  });
});

describe("searchRoles", () => {
  it("reads rows with the page's reader and keeps the total", async () => {
    const r = await searchRoles(fakeDb().db, {});
    expect(r.ok && r.value.total).toBe(31);
    expect(r.ok && r.value.rows[0]).toMatchObject({ id: "68783", companyId: 4677 });
  });
  it("says so in plain words when the database fails, and retries a statement timeout once", async () => {
    const rpc = vi.fn(() => ({ data: null, error: { message: "canceling statement due to statement timeout" } }));
    const { db, calls } = fakeDb({ fh_public_roles: rpc });
    expect(await searchRoles(db, {})).toEqual({ ok: false, message: MCP_COPY.loadFailed });
    expect(calls).toHaveLength(2);
  });
  it("drops a row whose link is not https", async () => {
    const { db } = fakeDb({ fh_public_roles: () => ({ data: [{ id: 1, title: "x", url: "javascript:alert(1)", family: "product", level: "entry", company_name: null, locations: [], posted_at: null }], error: null }) });
    const r = await searchRoles(db, {});
    expect(r.ok && r.value.rows).toEqual([]);
  });
});

describe("loadPublicCompany and loadRole", () => {
  it("reads a company through fh_public_company, with no person whatever the row holds", async () => {
    const { db } = fakeDb({ fh_public_company: () => ({ data: [{ ...COMPANY_ROW, person: { name: "Jane", contact_kind: "email", contact: "jane@acme.example", source: "hn", seen_at: "2026-11-01T00:00:00Z" } }], error: null }) });
    const r = await loadPublicCompany(db, { company: "4677" });
    expect(r.ok && r.value?.person).toBeNull();
  });
  it("is null for an unknown company or role", async () => {
    expect(await loadPublicCompany(fakeDb().db, { company: "9" })).toEqual({ ok: true, value: null });
    expect(await loadRole(fakeDb().db, "9", false)).toEqual({ ok: true, value: null });
  });
  it("reads one role with its place, and its text only when asked", async () => {
    const without = await loadRole(fakeDb().db, "68783", false);
    expect(without.ok && without.value).toMatchObject({ location: "San Francisco, CA", postingText: null, role: { id: "68783" } });
    const withText = await loadRole(fakeDb().db, "68783", true);
    expect(withText.ok && withText.value?.postingText).toMatch(/own onboarding/);
  });
  it("still answers with the role's facts when only the posting read fails", async () => {
    const { db } = fakeDb({ fh_public_posting: () => ({ data: null, error: { message: "down" } }) });
    const r = await loadRole(db, "68783", true);
    expect(r.ok && r.value).toMatchObject({ location: null, postingText: null });
  });
  it("fails when the company read fails or answers in another shape", async () => {
    const down = fakeDb({ fh_public_company: () => ({ data: null, error: { message: "down" } }) });
    expect(await loadRole(down.db, "68783", false)).toEqual({ ok: false, message: MCP_COPY.loadFailed });
    const odd = fakeDb({ fh_public_company: () => ({ data: [{ nope: true }], error: null }) });
    expect(await loadPublicCompany(odd.db, { company: "4677" })).toEqual({ ok: false, message: MCP_COPY.loadFailed });
  });
});
