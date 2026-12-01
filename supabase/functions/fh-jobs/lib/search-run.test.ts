import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Target } from "./batch";
import type { SearchAnswer } from "./brave";
import { runSearch, type SearchIo, type SearchStore, type Take } from "./search-run";
import type { Ats } from "./parse";

const linearReply = JSON.parse(readFileSync(new URL("../fixtures/careers/brave-boards.json", import.meta.url), "utf8"));
const ashby = (n: number) => ({ jobs: Array.from({ length: n }, (_, i) => ({ id: `j${i}`, title: "Engineer", jobUrl: `https://jobs.ashbyhq.com/linear/j${i}` })) });
const target = (id: number, name: string, previous: string | null = null): Target => ({ id, name, website: null, domain: null, slug: null, previous });

/** A fake database: `budget` searches left today; `soon` answers "too soon" that many times first. */
function store(rows: Target[], budget = 150, soon = 0) {
  const calls: string[] = [];
  let left = budget;
  let early = soon;
  const s: SearchStore = {
    claim: async (n) => { calls.push(`claim ${n}`); return rows; },
    sample: async (n, offset) => { calls.push(`sample ${n} ${offset}`); return rows; },
    takeSearch: async (id): Promise<Take> => {
      calls.push(`take ${id}`);
      if (early > 0) { early--; return "too soon"; }
      if (left <= 0) return "daily budget";
      left--;
      return "ok";
    },
    handBack: async (id, previous) => { calls.push(`hand back ${id} to ${previous}`); },
    boardTaken: async () => false,
    claimBoard: async (id) => { calls.push(`claim board ${id}`); return true; },
    setBoard: async (c, ats, slug, jobs) => { calls.push(`set ${c.id} ${ats} ${slug} ${jobs}`); },
  };
  return { s, calls };
}

function io(answers: Record<string, SearchAnswer>, boards: Record<string, unknown> = {}) {
  const calls: string[] = [];
  const x: SearchIo = {
    search: async (q) => { calls.push(`search ${q.split(" (")[0]}`); return answers[q.split(" (")[0]] ?? { ok: true, reply: { web: { results: [] } } }; },
    sleep: async (ms) => { calls.push(`sleep ${ms >= 1000 ? ">=1s" : "<1s"}`); },
    getBoard: async (ats: Ats, slug: string) => { calls.push(`board ${ats}:${slug}`); return { raw: boards[`${ats}:${slug}`] ?? null, limited: false }; },
    withText: async (_a, _s, jobs) => jobs,
    writeRoles: async (c, ats, slug, jobs) => { calls.push(`write ${c.id} ${ats}:${slug} ${jobs.length}`); return jobs.length; },
  };
  return { x, calls };
}

describe("runSearch", () => {
  it("dry: one search per company, the board read, nothing written and no stamp, but the searches are counted", async () => {
    const db = store([target(1, "Linear"), target(2, "Nobody Co")]);
    const web = io({ '"Linear"': { ok: true, reply: linearReply } }, { "ashby:linear": ashby(4) });
    const r = await runSearch(db.s, web.x, { limit: 2, dry: true, offset: 5 });
    expect(db.calls).toEqual(["sample 2 5", "take 1", "take 2"]);
    expect(web.calls.filter((c) => c.startsWith("search") || c.startsWith("board") || c.startsWith("write")))
      .toEqual(['search "Linear"', "board ashby:linear", 'search "Nobody Co"']);
    expect(r.companies).toEqual([
      { id: 1, name: "Linear", website: null, fetches: 1, found: { system: "ashby", slug: "linear", jobs: 4, where: "search" } },
      { id: 2, name: "Nobody Co", website: null, fetches: 1, reason: "no board found" },
    ]);
  });
  it("for real: takes the board atomically and writes its roles", async () => {
    const db = store([target(1, "Linear")]);
    const web = io({ '"Linear"': { ok: true, reply: linearReply } }, { "ashby:linear": ashby(2) });
    const r = await runSearch(db.s, web.x, { limit: 1, dry: false, offset: 0 });
    expect(db.calls).toEqual(["claim 1", "take 1", "claim board 1", "set 1 ashby linear 2"]);
    expect(r).toMatchObject({ found: 1, written: 2, errors: [] });
  });
  it("waits at least a second between searches", async () => {
    const db = store([target(1, "Alpha"), target(2, "Beta"), target(3, "Gamma")]);
    const web = io({});
    await runSearch(db.s, web.x, { limit: 3, dry: false, offset: 0 });
    expect(web.calls.filter((c) => c.startsWith("search") || c.startsWith("sleep"))).toEqual([
      'search "Alpha"', "sleep >=1s", 'search "Beta"', "sleep >=1s", 'search "Gamma"',
    ]);
  });
  it("waits and asks again once when the database says another search ran under a second ago", async () => {
    const db = store([target(1, "Alpha")], 150, 1);
    const web = io({});
    const r = await runSearch(db.s, web.x, { limit: 1, dry: false, offset: 0 });
    expect(db.calls).toEqual(["claim 1", "take 1", "take 1"]);
    expect(r.reasons).toEqual({ "no board found": 1 });
  });
  it("stops searching when the day's budget is spent and hands the rest back to their previous stamps", async () => {
    const db = store([target(1, "Alpha"), target(2, "Beta", "2026-09-01T00:00:00Z"), target(3, "Gamma")], 1);
    const web = io({});
    const r = await runSearch(db.s, web.x, { limit: 3, dry: false, offset: 0 });
    expect(web.calls.filter((c) => c.startsWith("search"))).toEqual(['search "Alpha"']);
    expect(db.calls).toEqual(["claim 3", "take 1", "take 2", "hand back 2 to 2026-09-01T00:00:00Z", "hand back 3 to null"]);
    expect(r.reasons).toEqual({ "no board found": 1, "daily budget": 2 });
  });
  it("hands back a company whose search failed, and reports a 429 apart", async () => {
    const db = store([target(1, "Alpha"), target(2, "Beta")]);
    const web = io({ '"Alpha"': { ok: false, reason: "rate_limited" }, '"Beta"': { ok: false, reason: "unavailable" } });
    const r = await runSearch(db.s, web.x, { limit: 2, dry: false, offset: 0 });
    expect(r.reasons).toEqual({ "search limited (429)": 1, "search failed": 1 });
    expect(db.calls.filter((c) => c.startsWith("hand back"))).toHaveLength(2);
  });
  it("never writes an unnamed board, and spends no search on a name with nothing to search", async () => {
    const reply = { web: { results: [{ url: "https://jobs.lever.co/stripe", title: "Stripe jobs", description: "" }] } };
    const db = store([target(1, "Acme"), target(2, '""')]);
    const web = io({ '"Acme"': { ok: true, reply } });
    const r = await runSearch(db.s, web.x, { limit: 2, dry: false, offset: 0 });
    expect(r.companies).toEqual([]);
    expect(r.reasons).toEqual({ unnamed: 1, "no name to search": 1 });
    expect(db.calls).toEqual(["claim 2", "take 1"]);
  });
});
