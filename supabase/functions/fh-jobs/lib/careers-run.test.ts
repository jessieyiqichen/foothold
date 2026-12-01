import { describe, expect, it } from "vitest";
import { type CareersIo, type CareersStore, runCareers, type Target } from "./careers-run";
import type { Ats } from "./parse";

const ashby = (n: number) => ({ jobs: Array.from({ length: n }, (_, i) => ({ id: `j${i}`, title: "Engineer", jobUrl: `https://jobs.ashbyhq.com/acme/j${i}` })) });
const target = (id: number, website: string | null): Target => ({ id, name: `Co ${id}`, website, domain: null, slug: null });

/** A fake database recording every call; `taken` lists board keys another company already has. */
function store(rows: Target[], taken: string[] = []) {
  const calls: string[] = [];
  const s: CareersStore = {
    claim: async (n) => { calls.push(`claim ${n}`); return rows; },
    sample: async (n, offset) => { calls.push(`sample ${n} ${offset}`); return rows; },
    boardTaken: async (id, ats, slug) => { calls.push(`taken? ${id}`); return taken.includes(`${ats}:${slug}`); },
    handBack: async (id) => { calls.push(`hand back ${id}`); },
    setBoard: async (c, ats, slug, jobs) => { calls.push(`set ${c.id} ${ats} ${slug} ${jobs}`); },
  };
  return { s, calls };
}

/** Sites: each website's home page links one board; boards answer from `boards`. */
function io(pages: Record<string, string>, boards: Record<string, { raw: unknown; limited: boolean }>) {
  const calls: string[] = [];
  const x: CareersIo = {
    userAgent: "Foothold-test",
    fetch: async (url) => {
      const body = pages[url];
      return body === undefined ? new Response("", { status: 404 }) : new Response(body, { headers: { "content-type": "text/html" } });
    },
    getBoard: async (ats: Ats, slug: string) => { calls.push(`board ${ats}:${slug}`); return boards[`${ats}:${slug}`] ?? { raw: null, limited: false }; },
    withText: async (_a, _s, jobs) => { calls.push("details"); return jobs; },
    writeRoles: async (c, ats, slug, jobs) => { calls.push(`write ${c.id} ${ats}:${slug} ${jobs.length}`); return jobs.length; },
  };
  return { x, calls };
}

const PAGES = {
  "https://acme.ai/": "<a href='https://jobs.ashbyhq.com/acme'>Jobs</a>",
  "https://beta.io/": "<a href='https://acme.teamtailor.com/jobs'>Jobs</a>",
  "https://gamma.dev/": "<p>nothing</p>",
};

describe("runCareers, dry", () => {
  it("reads a plain sample, the sites and the board, and writes nothing at all", async () => {
    const db = store([target(1, "https://acme.ai"), target(2, "https://beta.io"), target(3, "https://gamma.dev"), target(4, "http://old.com")]);
    const web = io(PAGES, { "ashby:acme": { raw: ashby(3), limited: false } });
    const r = await runCareers(db.s, web.x, { limit: 4, dry: true, offset: 10 });
    expect(db.calls).toEqual(["sample 4 10", "taken? 1"]);
    expect(web.calls).toEqual(["board ashby:acme"]); // no details read, nothing written
    expect(r.companies).toEqual([
      { id: 1, name: "Co 1", website: "https://acme.ai", found: { system: "ashby", slug: "acme", jobs: 3, where: "home" }, fetches: 2 },
      { id: 2, name: "Co 2", website: "https://beta.io", reason: "detection-only", system: "teamtailor", slug: "acme", fetches: 2 },
      { id: 3, name: "Co 3", website: "https://gamma.dev", reason: "no careers page", fetches: 3 },
      { id: 4, name: "Co 4", website: "http://old.com", reason: "bad website", fetches: 0 },
    ]);
    expect(r).toMatchObject({ claimed: 4, found: 1, written: 0, errors: [] });
    expect(r.reasons).toEqual({ found: 1, "detection-only": 1, "no careers page": 1, "bad website": 1 });
    expect(r.detected).toEqual({ teamtailor: 1 });
  });
  it("reports a board that refused us (429) without handing anything back", async () => {
    const db = store([target(1, "https://acme.ai")]);
    const web = io(PAGES, { "ashby:acme": { raw: null, limited: true } });
    const r = await runCareers(db.s, web.x, { limit: 1, dry: true, offset: 0 });
    expect(r.companies[0]).toMatchObject({ reason: "board refused us (429)" });
    expect(db.calls).toEqual(["sample 1 0", "taken? 1"]);
    expect(r.errors).toEqual([]);
  });
});

describe("runCareers, for real", () => {
  it("claims, writes the roles with their text, then sets the company's board", async () => {
    const db = store([target(1, "https://acme.ai"), target(3, "https://gamma.dev")]);
    const web = io(PAGES, { "ashby:acme": { raw: ashby(2), limited: false } });
    const r = await runCareers(db.s, web.x, { limit: 2, dry: false, offset: 99 });
    expect(db.calls).toEqual(["claim 2", "taken? 1", "set 1 ashby acme 2"]);
    expect(web.calls).toEqual(["board ashby:acme", "details", "write 1 ashby:acme 2"]);
    expect(r).toMatchObject({ claimed: 2, found: 1, written: 2, errors: [] });
    expect(r.companies).toEqual([{ id: 1, name: "Co 1", system: "ashby", slug: "acme", jobs: 2 }]); // only the found ones
  });
  it("hands the company back and fails the run when the board refused us (429)", async () => {
    const db = store([target(1, "https://acme.ai")]);
    const web = io(PAGES, { "ashby:acme": { raw: null, limited: true } });
    const r = await runCareers(db.s, web.x, { limit: 1, dry: false, offset: 0 });
    expect(db.calls).toEqual(["claim 1", "taken? 1", "hand back 1"]);
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0]).toMatch(/429/);
  });
  it("leaves a board another company already has, and a board with no jobs, unwritten", async () => {
    const taken = store([target(1, "https://acme.ai")], ["ashby:acme"]);
    const web = io(PAGES, { "ashby:acme": { raw: ashby(2), limited: false } });
    const r = await runCareers(taken.s, web.x, { limit: 1, dry: false, offset: 0 });
    expect(taken.calls).toEqual(["claim 1", "taken? 1"]);
    expect(r.reasons).toEqual({ "board taken": 1 });
    const empty = store([target(1, "https://acme.ai")]);
    const quiet = io(PAGES, { "ashby:acme": { raw: { jobs: [] }, limited: false } });
    const r2 = await runCareers(empty.s, quiet.x, { limit: 1, dry: false, offset: 0 });
    expect(empty.calls).toEqual(["claim 1", "taken? 1"]);
    expect(r2.reasons).toEqual({ "board has no jobs": 1 });
    expect(quiet.calls).toEqual(["board ashby:acme"]);
  });
  it("keeps going when one company fails, and reports it", async () => {
    const db = store([target(1, "https://acme.ai"), target(2, "https://beta.io")]);
    db.s.boardTaken = async () => { throw new Error("fh_companies: boom"); };
    const web = io(PAGES, {});
    const r = await runCareers(db.s, web.x, { limit: 2, dry: false, offset: 0 });
    expect(r.errors).toEqual(["Co 1: fh_companies: boom"]);
    expect(r.reasons).toEqual({ "detection-only": 1, error: 1 });
  });
  it("claims nothing and returns zeros when no company is due", async () => {
    const db = store([]);
    const r = await runCareers(db.s, io({}, {}).x, { limit: 5, dry: false, offset: 0 });
    expect(r).toMatchObject({ claimed: 0, found: 0, written: 0, errors: [], companies: [] });
  });
  it("never trusts the job count a parser could not read", async () => {
    const db = store([target(1, "https://acme.ai")]);
    const web = io(PAGES, { "ashby:acme": { raw: "not json", limited: false } });
    const r = await runCareers(db.s, web.x, { limit: 1, dry: false, offset: 0 });
    expect(r.reasons).toEqual({ "board has no jobs": 1 });
  });
});
