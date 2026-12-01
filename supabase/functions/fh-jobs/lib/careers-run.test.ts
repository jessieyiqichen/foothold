import { describe, expect, it } from "vitest";
import { type CareersIo, type CareersStore, runCareers, type Target } from "./careers-run";
import type { Ats } from "./parse";

const ashby = (n: number) => ({ jobs: Array.from({ length: n }, (_, i) => ({ id: `j${i}`, title: "Engineer", jobUrl: `https://jobs.ashbyhq.com/acme/j${i}` })) });
const target = (id: number, website: string | null, name = `Co ${id}`, previous: string | null = null): Target =>
  ({ id, name, website, domain: null, slug: null, previous });

/** A fake database recording every call. `taken` lists board keys another company already has; claimBoard behaves
 *  like fh_set_board_if_free: the first company to ask for a board gets it. */
function store(rows: Target[], taken: string[] = []) {
  const calls: string[] = [];
  const owners = new Map<string, number>(taken.map((k) => [k, -1]));
  const s: CareersStore = {
    claim: async (n) => { calls.push(`claim ${n}`); return rows; },
    sample: async (n, offset) => { calls.push(`sample ${n} ${offset}`); return rows; },
    boardTaken: async (id, ats, slug) => { calls.push(`taken? ${id}`); const o = owners.get(`${ats}:${slug.toLowerCase()}`); return o !== undefined && o !== id; },
    claimBoard: async (id, ats, slug) => {
      calls.push(`claim board ${id}`);
      const key = `${ats}:${slug.toLowerCase()}`;
      if (owners.has(key) && owners.get(key) !== id) return false;
      owners.set(key, id);
      return true;
    },
    handBack: async (id, previous) => { calls.push(`hand back ${id} to ${previous}`); },
    releaseBoard: async (id, ats, slug) => { calls.push(`release ${id} ${ats}:${slug}`); },
    setBoard: async (c, ats, slug, jobs) => { calls.push(`set ${c.id} ${ats} ${slug} ${jobs}`); },
  };
  return { s, calls };
}

/** Sites answer from `pages` (everything else 404); boards answer from `boards`; every host resolves to a public address. */
function io(pages: Record<string, string>, boards: Record<string, { raw: unknown; limited: boolean }>) {
  const calls: string[] = [];
  const x: CareersIo = {
    userAgent: "Foothold-test",
    lookup: async () => ["76.76.21.21"],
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
  "https://acme-inc.com/": "<a href='https://jobs.ashbyhq.com/acme'>Jobs</a>",
  "https://beta.io/": "<a href='https://acme.teamtailor.com/jobs'>Jobs</a>",
  "https://gamma.dev/": "<p>nothing</p>",
  "https://delta.so/": "<a href='https://boards.greenhouse.io/stripe'>Jobs</a>",
};
const ACME = target(1, "https://acme.ai", "Acme");

describe("runCareers, dry", () => {
  it("reads a plain sample, the sites and the board, and writes nothing at all", async () => {
    const db = store([ACME, target(2, "https://beta.io"), target(3, "https://gamma.dev"), target(4, "http://old.com"), target(5, "https://delta.so", "Delta")]);
    const web = io(PAGES, { "ashby:acme": { raw: ashby(3), limited: false } });
    const r = await runCareers(db.s, web.x, { limit: 5, dry: true, offset: 10 });
    expect(db.calls).toEqual(["sample 5 10", "taken? 1"]);
    expect(web.calls).toEqual(["board ashby:acme"]); // no details read, nothing written
    expect(r.companies).toEqual([
      { id: 1, name: "Acme", website: "https://acme.ai", found: { system: "ashby", slug: "acme", jobs: 3, where: "home" }, fetches: 2 },
      { id: 2, name: "Co 2", website: "https://beta.io", reason: "detection-only", system: "teamtailor", slug: "acme", fetches: 2 },
      { id: 3, name: "Co 3", website: "https://gamma.dev", reason: "no careers page", fetches: 3 },
      { id: 4, name: "Co 4", website: "http://old.com", reason: "bad website", fetches: 0 },
      { id: 5, name: "Delta", website: "https://delta.so", reason: "unnamed", system: "greenhouse", slug: "stripe", fetches: 2 },
    ]);
    expect(r).toMatchObject({ claimed: 5, found: 1, written: 0, errors: [] });
    expect(r.reasons).toEqual({ found: 1, "detection-only": 1, "no careers page": 1, "bad website": 1, unnamed: 1 });
    expect(r.detected).toEqual({ teamtailor: 1 });
  });
  it("reports a board that refused us (429) without handing anything back", async () => {
    const db = store([ACME]);
    const web = io(PAGES, { "ashby:acme": { raw: null, limited: true } });
    const r = await runCareers(db.s, web.x, { limit: 1, dry: true, offset: 0 });
    expect(r.companies[0]).toMatchObject({ reason: "board refused us (429)" });
    expect(db.calls).toEqual(["sample 1 0", "taken? 1"]);
    expect(r.errors).toEqual([]);
  });
  it("reports dns-unchecked for every site when there is no resolver", async () => {
    const db = store([ACME]);
    const web = io(PAGES, {});
    const r = await runCareers(db.s, { ...web.x, lookup: undefined }, { limit: 1, dry: true, offset: 0 });
    expect(r.reasons).toEqual({ "dns-unchecked": 1 });
  });
});

describe("runCareers, for real", () => {
  it("claims, takes the board atomically, writes the roles with their text, then sets the company's board", async () => {
    const db = store([ACME, target(3, "https://gamma.dev")]);
    const web = io(PAGES, { "ashby:acme": { raw: ashby(2), limited: false } });
    const r = await runCareers(db.s, web.x, { limit: 2, dry: false, offset: 99 });
    expect(db.calls).toEqual(["claim 2", "taken? 1", "claim board 1", "set 1 ashby acme 2"]);
    expect(web.calls).toEqual(["board ashby:acme", "details", "write 1 ashby:acme 2"]);
    expect(r).toMatchObject({ claimed: 2, found: 1, written: 2, errors: [] });
    expect(r.companies).toEqual([{ id: 1, name: "Acme", system: "ashby", slug: "acme", jobs: 2 }]); // only the found ones
  });
  it("gives a board found by two companies in one batch to one of them only", async () => {
    const db = store([ACME, target(2, "https://acme-inc.com", "Acme Inc")]);
    const web = io(PAGES, { "ashby:acme": { raw: ashby(2), limited: false } });
    const r = await runCareers(db.s, web.x, { limit: 2, dry: false, offset: 0 });
    expect(web.calls.filter((c) => c.startsWith("write"))).toHaveLength(1);
    expect(r.reasons).toEqual({ found: 1, "board taken": 1 });
  });
  it("never writes a board not named like the company", async () => {
    const db = store([target(5, "https://delta.so", "Delta")]);
    const web = io(PAGES, { "greenhouse:stripe": { raw: { jobs: [] }, limited: false } });
    const r = await runCareers(db.s, web.x, { limit: 1, dry: false, offset: 0 });
    expect(db.calls).toEqual(["claim 1"]);
    expect(web.calls).toEqual([]);
    expect(r.reasons).toEqual({ unnamed: 1 });
  });
  it("hands the company back to its previous stamp and fails the run when the board refused us (429)", async () => {
    const db = store([target(1, "https://acme.ai", "Acme", "2026-10-01T00:00:00Z")]);
    const web = io(PAGES, { "ashby:acme": { raw: null, limited: true } });
    const r = await runCareers(db.s, web.x, { limit: 1, dry: false, offset: 0 });
    expect(db.calls).toEqual(["claim 1", "taken? 1", "hand back 1 to 2026-10-01T00:00:00Z"]);
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0]).toMatch(/429/);
  });
  it("leaves a board another company already has, and a board with no jobs, unwritten", async () => {
    const taken = store([ACME], ["ashby:acme"]);
    const web = io(PAGES, { "ashby:acme": { raw: ashby(2), limited: false } });
    const r = await runCareers(taken.s, web.x, { limit: 1, dry: false, offset: 0 });
    expect(taken.calls).toEqual(["claim 1", "taken? 1"]);
    expect(r.reasons).toEqual({ "board taken": 1 });
    const empty = store([ACME]);
    const quiet = io(PAGES, { "ashby:acme": { raw: { jobs: [] }, limited: false } });
    const r2 = await runCareers(empty.s, quiet.x, { limit: 1, dry: false, offset: 0 });
    expect(empty.calls).toEqual(["claim 1", "taken? 1"]);
    expect(r2.reasons).toEqual({ "board has no jobs": 1 });
    expect(quiet.calls).toEqual(["board ashby:acme"]);
  });
  it("keeps going when one company fails, hands that one back, and reports it", async () => {
    const db = store([ACME, target(2, "https://beta.io")]);
    db.s.boardTaken = async () => { throw new Error("fh_companies: boom"); };
    const web = io(PAGES, {});
    const r = await runCareers(db.s, web.x, { limit: 2, dry: false, offset: 0 });
    expect(r.errors).toEqual(["Acme: fh_companies: boom"]);
    expect(r.reasons).toEqual({ "detection-only": 1, error: 1 });
    expect(db.calls).toContain("hand back 1 to null");
    expect(db.calls).not.toContain("hand back 2 to null");
  });
  it("hands back, in a finally, every claimed company it did not start before the deadline", async () => {
    const db = store([ACME, target(2, "https://beta.io", "Beta", "2026-09-01T00:00:00Z")]);
    const r = await runCareers(db.s, io(PAGES, {}).x, { limit: 2, dry: false, offset: 0, startBeforeMs: 0 });
    expect(db.calls).toEqual(["claim 2", "hand back 1 to null", "hand back 2 to 2026-09-01T00:00:00Z"]);
    expect(r.reasons).toEqual({ "not started": 2 });
  });
  it("releases the board and hands back a company whose roles could not be written, so it can be claimed again", async () => {
    const db = store([ACME]);
    const web = io(PAGES, { "ashby:acme": { raw: ashby(1), limited: false } });
    const r = await runCareers(db.s, { ...web.x, writeRoles: async () => { throw new Error("fh_postings: refused"); } }, { limit: 1, dry: false, offset: 0 });
    expect(db.calls).toEqual(["claim 1", "taken? 1", "claim board 1", "release 1 ashby:acme", "hand back 1 to null"]);
    expect(r.errors).toEqual(["Acme: fh_postings: refused"]);
  });
  it("releases the board when the company row could not be written either, and reports a failed release with the cause", async () => {
    const db = store([ACME]);
    db.s.setBoard = async () => { throw new Error("fh_companies: refused"); };
    const web = io(PAGES, { "ashby:acme": { raw: ashby(1), limited: false } });
    const r = await runCareers(db.s, web.x, { limit: 1, dry: false, offset: 0 });
    expect(db.calls).toContain("release 1 ashby:acme");
    expect(r.errors).toEqual(["Acme: fh_companies: refused"]);
    const stuck = store([ACME]);
    stuck.s.setBoard = async () => { throw new Error("fh_companies: refused"); };
    stuck.s.releaseBoard = async () => { throw new Error("release refused"); };
    const r2 = await runCareers(stuck.s, io(PAGES, { "ashby:acme": { raw: ashby(1), limited: false } }).x, { limit: 1, dry: false, offset: 0 });
    expect(r2.errors).toEqual(["Acme: fh_companies: refused (and the board could not be released: release refused)"]);
  });
  it("reads Workable boards, at most two a call; a third company is handed back for the next call", async () => {
    const pages = { "https://a.io/": "https://apply.workable.com/alpha/", "https://b.io/": "https://apply.workable.com/beta/", "https://c.io/": "https://apply.workable.com/gamma/" };
    const db = store([target(1, "https://a.io", "Alpha"), target(2, "https://b.io", "Beta"), target(3, "https://c.io", "Gamma")]);
    const one = { raw: { jobs: [{ shortcode: "X1", title: "Engineer", url: "https://apply.workable.com/j/X1" }] }, limited: false };
    const web = io(pages, { "workable:alpha": one, "workable:beta": one, "workable:gamma": one });
    const r = await runCareers(db.s, web.x, { limit: 3, dry: false, offset: 0 });
    expect(web.calls.filter((c) => c.startsWith("board"))).toHaveLength(2);
    expect(r.reasons).toEqual({ found: 2, "workable, next call": 1 });
    expect(db.calls.filter((c) => c.startsWith("hand back"))).toHaveLength(1);
  });
  it("claims nothing and returns zeros when no company is due", async () => {
    const db = store([]);
    const r = await runCareers(db.s, io({}, {}).x, { limit: 5, dry: false, offset: 0 });
    expect(r).toMatchObject({ claimed: 0, found: 0, written: 0, errors: [], companies: [] });
  });
  it("never trusts the job count a parser could not read", async () => {
    const db = store([ACME]);
    const web = io(PAGES, { "ashby:acme": { raw: "not json", limited: false } });
    const r = await runCareers(db.s, web.x, { limit: 1, dry: false, offset: 0 });
    expect(r.reasons).toEqual({ "board has no jobs": 1 });
  });
});
