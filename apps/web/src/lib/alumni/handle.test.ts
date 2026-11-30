// SYNTHETIC database and search replies; nothing here calls Brave or Supabase.
import { describe, expect, it, vi } from "vitest";
import { braveSearch, BRAVE_ENDPOINT, type Search } from "./brave";
import { ALUMNI_ERRORS, ALUMNI_MAX, handleAlumniRequest, TAKE_ALUMNI_RUN_RPC, type AlumniDb } from "./handle";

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

describe("handleAlumniRequest: one search a school, so each school gets its own results (user, 2026-11-29, 做法1)", () => {
  const TWO = { resume_text: RESUME, schools: ["University of Chicago", "Chinese University of Hong Kong"] };
  const bySchool = (replies: Record<string, unknown[] | "fail">): Search =>
    vi.fn(async (q: string) => {
      const key = Object.keys(replies).find((k) => q.includes(`"${k}"`));
      const r = key ? replies[key] : [];
      return r === "fail" ? { ok: false as const, reason: "unavailable" as const } : { ok: true as const, reply: { web: { results: r } } };
    });

  it("asks once for each school, together, and merges the people found", async () => {
    const search = bySchool({
      "University of Chicago": [result("Jane Doe", "Product Manager at Databricks · University of Chicago")],
      "Chinese University of Hong Kong": [result("Ann Lee", "Engineer at Databricks · Chinese University of Hong Kong")],
    });
    const answer = await ask(fakeDb({ profile: TWO }).db, search);
    expect(search).toHaveBeenCalledTimes(2);
    expect(vi.mocked(search).mock.calls.map((c) => c[0]).every((q) => !q.includes(" OR "))).toBe(true);
    expect(answer.body).toMatchObject({ alumni: [{ name: "Jane Doe" }, { name: "Ann Lee" }], team: [] });
  });

  it("lists a person found by two searches once", async () => {
    const both = result("Jane Doe", "Product Manager at Databricks · University of Chicago · Chinese University of Hong Kong");
    const search = bySchool({ "University of Chicago": [both], "Chinese University of Hong Kong": [both] });
    expect(((await ask(fakeDb({ profile: TWO }).db, search)).body as { alumni: unknown[] }).alumni).toHaveLength(1);
  });

  it("keeps at most six people, three shown and three behind Show more", async () => {
    const many = (school: string) => Array.from({ length: 5 }, (_, i) => result(`P${school.length} N${i}`, `Analyst at Databricks · ${school}`));
    const search = bySchool({ "University of Chicago": many("University of Chicago"), "Chinese University of Hong Kong": many("Chinese University of Hong Kong") });
    const alumni = ((await ask(fakeDb({ profile: TWO }).db, search)).body as { alumni: { school: string }[] }).alumni;
    expect(alumni).toHaveLength(ALUMNI_MAX);
    // Both schools keep a share, not the first school's five and one more
    expect(alumni.filter((p) => p.school === "University of Chicago")).toHaveLength(3);
  });

  it("uses the searches that worked when one fails, and fails only when all do", async () => {
    const half = bySchool({ "University of Chicago": "fail", "Chinese University of Hong Kong": [result("Ann Lee", "Engineer at Databricks · Chinese University of Hong Kong")] });
    expect((await ask(fakeDb({ profile: TWO }).db, half)).body).toMatchObject({ alumni: [{ name: "Ann Lee" }] });
    const none = bySchool({ "University of Chicago": "fail", "Chinese University of Hong Kong": "fail" });
    expect((await ask(fakeDb({ profile: TWO }).db, none)).status).toBe(502);
  });

  it("fails, rather than showing the team, when a school search failed and the rest found nobody", async () => {
    const search = bySchool({ "University of Chicago": "fail", "Chinese University of Hong Kong": [] });
    expect((await ask(fakeDb({ profile: TWO }).db, search)).status).toBe(502);
    expect(search).toHaveBeenCalledTimes(2);
  });

  it("asks the first three schools alone and the rest in one search", async () => {
    const six = { resume_text: RESUME, schools: ["School One", "School Two", "School Three", "School Four", "School Five", "School Six"] };
    const search = ok([]);
    await ask(fakeDb({ profile: six }).db, search);
    const queries = vi.mocked(search).mock.calls.map((c) => c[0]);
    // Four school searches, then the team, since nobody was found
    expect(queries).toHaveLength(5);
    expect(queries[3]).toContain('"School Four" OR "School Five" OR "School Six"');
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
