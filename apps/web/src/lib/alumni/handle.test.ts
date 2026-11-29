// SYNTHETIC database and search replies; nothing here calls Brave or Supabase.
import { describe, expect, it, vi } from "vitest";
import { braveSearch, BRAVE_ENDPOINT, type Search } from "./brave";
import { ALUMNI_ERRORS, handleAlumniRequest, TAKE_ALUMNI_RUN_RPC, type AlumniDb } from "./handle";

const RESUME = "EDUCATION\nThe University of Chicago Chicago, IL\nM.A. Sep 2025 – Jul 2027 (Expected)\nSKILLS\nSQL";
const result = (name: string, line: string) => ({ title: `${name} - ${line} | LinkedIn`, url: `https://www.linkedin.com/in/${name.replace(/\s/g, "").toLowerCase()}`, description: line });

function fakeDb({ profile = { resume_text: RESUME, schools: null } as unknown, company = { name: "Databricks" } as unknown, run = true } = {}) {
  const rpc = vi.fn(async () => ({ data: run, error: null }));
  const from = vi.fn((table: string) => ({
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: table === "fh_profiles" ? profile : company, error: null }) }) }),
  }));
  return { db: { from, rpc } as unknown as AlumniDb, rpc };
}

const ok = (results: unknown[]): Search => vi.fn(async () => ({ ok: true as const, reply: { web: { results } } }));
const ask = (db: AlumniDb, search: Search | null, body: unknown = { companyId: 7, family: "product" }) =>
  handleAlumniRequest({ db, userId: "user_1" }, { contentType: "application/json", body, search });

describe("handleAlumniRequest: alumni first, the team only when there are none (user, 2026-11-29)", () => {
  it("returns alumni from the person's schools and takes one run", async () => {
    const { db, rpc } = fakeDb();
    const search = ok([result("Jane Doe", "Product Manager at Databricks · University of Chicago"), result("Sam Poe", "Engineer at Databricks")]);
    const answer = await ask(db, search);
    expect(answer.status).toBe(200);
    expect(answer.body).toMatchObject({ schools: ["The University of Chicago"], alumni: [{ name: "Jane Doe", school: "The University of Chicago" }], team: [] });
    expect(search).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith(TAKE_ALUMNI_RUN_RPC, { p_company: 7 });
  });

  it("searches the team, marked not alumni, when no profile names a school", async () => {
    const { db } = fakeDb();
    const search = vi.fn<Search>()
      .mockResolvedValueOnce({ ok: true, reply: { web: { results: [result("Sam Poe", "Engineer at Databricks")] } } })
      .mockResolvedValueOnce({ ok: true, reply: { web: { results: [result("Ann Lee", "Head of Product at Databricks")] } } });
    const answer = await ask(db, search);
    expect(answer.body).toMatchObject({ alumni: [], team: [{ name: "Ann Lee", school: null }] });
    expect(search).toHaveBeenCalledTimes(2);
    expect(search.mock.calls[1][0]).toContain('"head of product"');
  });

  it("goes straight to the team when the person has no school", async () => {
    const { db } = fakeDb({ profile: { resume_text: "SKILLS\nSQL", schools: null } });
    const search = ok([result("Ann Lee", "Founder at Databricks")]);
    expect((await ask(db, search)).body).toMatchObject({ schools: [], alumni: [], team: [{ name: "Ann Lee" }] });
    expect(search).toHaveBeenCalledTimes(1);
  });

  it("uses the schools the person set over the resume's", async () => {
    const { db } = fakeDb({ profile: { resume_text: RESUME, schools: ["Columbia Business School"] } });
    const search = ok([]);
    await ask(db, search);
    expect(vi.mocked(search).mock.calls[0][0]).toContain('"Columbia Business School"');
  });
});

describe("handleAlumniRequest refuses before spending a search", () => {
  it("refuses the signed-out, non-JSON and bad bodies", async () => {
    const { db } = fakeDb();
    expect((await handleAlumniRequest(null, { contentType: "application/json", body: {}, search: ok([]) })).status).toBe(401);
    expect((await handleAlumniRequest({ db, userId: "u" }, { contentType: "text/plain", body: {}, search: ok([]) })).status).toBe(415);
    for (const body of [null, {}, { companyId: "7" }, { companyId: 0 }, { companyId: 1.5 }]) expect((await ask(db, ok([]), body)).status).toBe(400);
  });

  it("refuses without a key, a profile, a company, or a run left", async () => {
    expect((await ask(fakeDb().db, null)).status).toBe(503);
    expect((await ask(fakeDb({ profile: null }).db, ok([]))).body).toEqual({ error: ALUMNI_ERRORS.noProfile });
    expect((await ask(fakeDb({ company: null }).db, ok([]))).status).toBe(404);
    const limited = ok([]);
    expect((await ask(fakeDb({ run: false }).db, limited)).body).toEqual({ error: ALUMNI_ERRORS.limit });
    expect(limited).not.toHaveBeenCalled();
  });

  it("says failed when Brave fails", async () => {
    const search: Search = async () => ({ ok: false, reason: "unavailable" });
    expect((await ask(fakeDb().db, search)).status).toBe(502);
  });

  it("ignores an unknown family", async () => {
    const { db } = fakeDb({ profile: { resume_text: "", schools: null } });
    const search = ok([]);
    await ask(db, search, { companyId: 7, family: "'); drop" });
    expect(vi.mocked(search).mock.calls[0][0]).toContain('("founder" OR "head of")');
  });
});

describe("braveSearch: one request with the key in a header", () => {
  it("sends the query and reads the reply", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ web: { results: [] } }), { status: 200 }));
    const answer = await braveSearch("key-1", fetcher as unknown as typeof fetch)('site:linkedin.com/in "Acme"');
    expect(answer).toEqual({ ok: true, reply: { web: { results: [] } } });
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url.startsWith(BRAVE_ENDPOINT)).toBe(true);
    expect(new URL(url).searchParams.get("q")).toBe('site:linkedin.com/in "Acme"');
    expect((init.headers as Record<string, string>)["X-Subscription-Token"]).toBe("key-1");
  });

  it("turns 429, other errors and a thrown fetch into failures", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const of = (status: number) => vi.fn(async () => new Response("{}", { status })) as unknown as typeof fetch;
    expect(await braveSearch("k", of(429))("q")).toEqual({ ok: false, reason: "rate_limited" });
    expect(await braveSearch("k", of(500))("q")).toEqual({ ok: false, reason: "unavailable" });
    const thrown = vi.fn(async () => { throw new TypeError("network"); }) as unknown as typeof fetch;
    expect(await braveSearch("k", thrown)("q")).toEqual({ ok: false, reason: "unavailable" });
  });
});
