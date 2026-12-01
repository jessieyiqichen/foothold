import { describe, expect, it, vi } from "vitest";
import { rowToCard } from "../cards/rows";
import { row } from "../cards/testRow";
import type { CompanyPage } from "../company/types";
import { SEARCH_RESULTS } from "./constants";
import { afterTyping, COMPANIES_TABLE, connectionFromPage, likeLiteral, mergeFound, readyToSearch, rowToFound, searchCompanies, searchWords, shownSearch, type SearchAnswer, type SearchDb } from "./search";

/** Saved from fh_companies on 2026-12-01 (`select id, name, one_liner ... where name ilike 'scale%' order by name, id
 *  limit 3`); the third one-liner shortened. Two companies share a name, each its own row. */
const SAVED_ROWS = [
  { id: 328, name: "Scale AI", one_liner: "Data-centric infrastructure to accelerate the development of AI" },
  { id: 7237, name: "Scale AI", one_liner: "Scale AI develops a data-oriented platform that provides training and validation data for artificial intelligence applications." },
  { id: 5194, name: "Scaled Cognition", one_liner: "Scaled Cognition offers a model that ensures customer interactions are based on verified answers that adhere to company policies, eliminating guesswork." },
];

const page = (over: Partial<CompanyPage> = {}): CompanyPage => {
  const card = rowToCard(row, 200);
  if (!card) throw new Error("the test row did not read");
  return { card, bestRole: null, decision: null, decidedAt: null, ...over };
};

type Answer = { data: unknown; error: { message: string } | null };

/** A stand-in for the table: records each read's pattern and limit, answers by pattern. */
function fakeDb(answer: (pattern: string) => Answer) {
  const reads: { table: string; columns: string; column: string; pattern: string; orders: string[]; limit: number; aborted: boolean }[] = [];
  const db = {
    from(table: string) {
      const read = { table, columns: "", column: "", pattern: "", orders: [] as string[], limit: 0, aborted: false };
      reads.push(read);
      const query = {
        select(columns: string) { read.columns = columns; return query; },
        ilike(column: string, pattern: string) { read.column = column; read.pattern = pattern; return query; },
        order(column: string) { read.orders.push(column); return query; },
        limit(n: number) { read.limit = n; return query; },
        abortSignal() { read.aborted = true; return query; },
        then(resolve: (a: Answer) => unknown, reject: (e: unknown) => unknown) { return Promise.resolve(answer(read.pattern)).then(resolve, reject); },
      };
      return query;
    },
  } as unknown as SearchDb;
  return { db, reads };
}

const company = (id: number, name: string) => ({ id, name, one_liner: `${name} does things` });

describe("the words searched", () => {
  it("are trimmed and wait for two letters", () => {
    expect(searchWords("  Acme  ")).toBe("Acme");
    expect(readyToSearch("a")).toBe(false);
    expect(readyToSearch("  a ")).toBe(false);
    expect(readyToSearch("ac")).toBe(true);
  });

  it("do not count a * as a letter", () => {
    expect(readyToSearch("**")).toBe(false);
    expect(readyToSearch("a*")).toBe(false);
    expect(readyToSearch("a*b")).toBe(true);
  });

  it("are a literal inside the pattern: %, _ and \\ escaped, a * one character wide", () => {
    expect(likeLiteral("100%_a\\b")).toBe("100\\%\\_a\\\\b");
    expect(likeLiteral("a*b")).toBe("a_b");
    expect(likeLiteral("**")).toBe("__");
  });
});

describe("searchCompanies: names that start with the words first, then names that contain them", () => {
  it("reads fh_companies by name twice, starts-with then contains, ordered by name", async () => {
    const { db, reads } = fakeDb((pattern) => ({ data: pattern.startsWith("%") ? [company(2, "Super Acme"), company(1, "Acme AI")] : [company(1, "Acme AI")], error: null }));
    const result = await searchCompanies(db, " acme ", "failed");
    expect(result).toEqual({ ok: true, value: [{ companyId: 1, name: "Acme AI", oneLiner: "Acme AI does things" }, { companyId: 2, name: "Super Acme", oneLiner: "Super Acme does things" }] });
    expect(reads.map((r) => [r.table, r.columns, r.pattern, r.limit])).toEqual([
      [COMPANIES_TABLE, "id, name, one_liner", "acme%", SEARCH_RESULTS],
      [COMPANIES_TABLE, "id, name, one_liner", "%acme%", SEARCH_RESULTS * 2],
    ]);
    expect(reads[0].orders).toEqual(["name", "id"]);
  });

  it("never matches on a one-liner: only the name is read against the words", async () => {
    const { db, reads } = fakeDb(() => ({ data: [], error: null }));
    await searchCompanies(db, "data", "failed");
    expect(reads.map((r) => r.column)).toEqual(["name", "name"]);
  });

  it("reads saved fh_companies rows, keeping two companies of the same name apart", async () => {
    const { db } = fakeDb((pattern) => ({ data: pattern.startsWith("%") ? [] : SAVED_ROWS, error: null }));
    const result = await searchCompanies(db, "scale", "failed");
    expect(result.ok && result.value.map((c) => [c.companyId, c.name])).toEqual([[328, "Scale AI"], [7237, "Scale AI"], [5194, "Scaled Cognition"]]);
  });

  it("fails with the page's words when the database refuses, and logs why", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { db } = fakeDb(() => ({ data: null, error: { message: "timeout" } }));
    expect(await searchCompanies(db, "acme", "failed")).toEqual({ ok: false, message: "failed" });
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });

  it("passes the signal on, and logs nothing for a search abandoned for newer words", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const abort = new AbortController();
    abort.abort();
    const { db, reads } = fakeDb(() => ({ data: null, error: { message: "AbortError: This operation was aborted" } }));
    expect(await searchCompanies(db, "acme", "failed", abort.signal)).toEqual({ ok: false, message: "failed" });
    expect(reads.every((r) => r.aborted)).toBe(true);
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
});

describe("what the search box shows", () => {
  const failed = (words: string, attempt = 0): SearchAnswer => ({ words, attempt, value: { kind: "failed", message: "no" } });
  const ready = (words: string): SearchAnswer => ({ words, attempt: 0, value: { kind: "ready", rows: [] } });

  it("shows nothing signed out or with too little typed", () => {
    expect(shownSearch(false, "acme", 0, ready("acme"))).toEqual({ kind: "idle" });
    expect(shownSearch(true, "a", 0, null)).toEqual({ kind: "idle" });
  });

  it("shows an answer only for its own words and try, else Searching", () => {
    expect(shownSearch(true, " acme ", 0, ready("acme"))).toEqual({ kind: "ready", rows: [] });
    expect(shownSearch(true, "acmex", 0, ready("acme"))).toEqual({ kind: "searching" });
    expect(shownSearch(true, "acme", 1, failed("acme", 0))).toEqual({ kind: "searching" });
  });

  // Review, 2026-12-01: a space after a failure dropped it while no read was on its way, so Searching never ended
  it("keeps a failure, with its Try again, through a keystroke that leaves the words as they were", () => {
    const answer = failed("data");
    expect(afterTyping(answer, "data ")).toBe(answer);
    expect(shownSearch(true, "data ", 0, afterTyping(answer, "data "))).toEqual({ kind: "failed", message: "no" });
  });

  it("drops a failure once the words change, and never drops a found answer", () => {
    expect(afterTyping(failed("data"), "datab")).toBeNull();
    const found = ready("data");
    expect(afterTyping(found, "datab")).toBe(found);
    expect(afterTyping(null, "x")).toBeNull();
  });
});

describe("mergeFound and rowToFound", () => {
  it("keeps each company once, starts-with first, at most SEARCH_RESULTS", () => {
    const starts = [company(1, "Acme"), company(2, "Acme Two")];
    const contains = [company(2, "Acme Two"), ...Array.from({ length: 10 }, (_, i) => company(10 + i, `Big Acme ${i}`))];
    const found = mergeFound(starts, contains);
    expect(found.map((f) => f.companyId)).toEqual([1, 2, 10, 11, 12, 13]);
    expect(found).toHaveLength(SEARCH_RESULTS);
  });

  it("drops a row with no name or id, reads a bigint id sent as text, and empties a blank one-liner", () => {
    expect(rowToFound({ id: 3, name: "  " })).toBeNull();
    expect(rowToFound({ id: 0, name: "Zero" })).toBeNull();
    expect(rowToFound(null)).toBeNull();
    expect(rowToFound({ id: "44", name: " Acme ", one_liner: " " })).toEqual({ companyId: 44, name: "Acme", oneLiner: null });
  });
});

describe("connectionFromPage: a picked company as a card", () => {
  it("opens the role the page chose for the person, with its family", () => {
    const picked = connectionFromPage(page({ bestRole: "42" }));
    expect(picked.href).toBe("/companies/812?role=42");
    expect(picked.family).toBe("data");
  });

  it("falls back to the newest role, and keeps the published contact", () => {
    const picked = connectionFromPage(page());
    expect(picked.href).toBe("/companies/812?role=41");
    expect(picked.card.person?.contact).toBe("dana@acme.ai");
  });

  it("shows a tracker stage, but not a skipped company or one never decided", () => {
    expect(connectionFromPage(page({ decision: "reached_out" })).stage).toBe("Reached out");
    expect(connectionFromPage(page({ decision: "skipped" })).stage).toBeNull();
    expect(connectionFromPage(page()).stage).toBeNull();
  });
});
