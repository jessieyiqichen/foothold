import { describe, expect, it } from "vitest";
import { ALUMNI_FIRST_DAY, ALUMNI_PER_DAY } from "../alumni/copy";
import { CONNECTIONS_COPY } from "./copy";
import { ALUMNI_RUNS_TABLE, loadSearchesLeft, searchesLeft, utcDayStart } from "./budget";

const NOW = new Date("2026-12-01T07:30:00Z");

describe("searchesLeft: the same numbers as fh_take_alumni_run", () => {
  it("gives an account older than a day its full allowance less today's searches", () => {
    expect(searchesLeft("2026-11-12T03:45:06Z", 0, NOW)).toBe(ALUMNI_PER_DAY);
    expect(searchesLeft("2026-11-12T03:45:06Z", 3, NOW)).toBe(ALUMNI_PER_DAY - 3);
  });

  it("gives an account in its first 24 hours the first day's allowance", () => {
    expect(searchesLeft("2026-12-01T01:00:00Z", 0, NOW)).toBe(ALUMNI_FIRST_DAY);
    expect(searchesLeft("2026-12-01T01:00:00Z", 1, NOW)).toBe(ALUMNI_FIRST_DAY - 1);
  });

  it("never goes below 0, and is 0 with no profile", () => {
    expect(searchesLeft("2026-11-12T03:45:06Z", 99, NOW)).toBe(0);
    expect(searchesLeft(null, 0, NOW)).toBe(0);
    expect(searchesLeft("not a date", 0, NOW)).toBe(0);
  });

  it("counts from the start of the UTC day", () => {
    expect(utcDayStart(NOW).toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(utcDayStart(new Date("2026-12-01T23:59:59-06:00")).toISOString()).toBe("2026-12-02T00:00:00.000Z");
  });
});

/** Answers the profile read and the runs count; records the runs read's lower bound. */
function fakeDb(created: string | null, runs: number, fails = false) {
  const seen: { table: string; since?: string; options?: { count?: string; head?: boolean } }[] = [];
  const db = {
    from(table: string) {
      const read: { table: string; since?: string; options?: { count?: string; head?: boolean } } = { table };
      seen.push(read);
      const answer = fails ? { data: null, count: null, error: { message: "down" } }
        : table === ALUMNI_RUNS_TABLE ? { data: null, count: runs, error: null }
        : { data: created === null ? [] : [{ created_at: created }], count: null, error: null };
      const query = {
        select: (_: string, options?: { count?: string; head?: boolean }) => { read.options = options; return query; },
        limit: () => query,
        gte: (_: string, value: string) => { read.since = value; return query; },
        then: (resolve: (a: unknown) => unknown) => Promise.resolve(answer).then(resolve),
      };
      return query;
    },
  };
  return { db: db as unknown as Parameters<typeof loadSearchesLeft>[0], seen };
}

describe("loadSearchesLeft", () => {
  it("reads the person's profile and today's searches", async () => {
    const { db, seen } = fakeDb("2026-11-12T03:45:06Z", 4);
    expect(await loadSearchesLeft(db, NOW)).toEqual({ ok: true, value: { left: ALUMNI_PER_DAY - 4, hasProfile: true } });
    const runs = seen.find((r) => r.table === ALUMNI_RUNS_TABLE);
    expect(runs?.since).toBe("2026-12-01T00:00:00.000Z");
    expect(runs?.options).toEqual({ count: "exact", head: true });
  });

  it("says when the person has no profile yet", async () => {
    expect(await loadSearchesLeft(fakeDb(null, 0).db, NOW)).toEqual({ ok: true, value: { left: 0, hasProfile: false } });
  });

  it("says it could not read, without a number, when a read fails", async () => {
    expect(await loadSearchesLeft(fakeDb(null, 0, true).db, NOW)).toEqual({ ok: false, message: CONNECTIONS_COPY.budgetFailed });
  });
});
