import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TASKS } from "./request";

// The search task's migration, read as text: the lead applies it, never a test.
const dir = new URL("../../../migrations/", import.meta.url);
const name = "20261201410100_foothold_board_search.sql";
const sql = readFileSync(new URL(name, dir), "utf8");
const code = sql.split("\n").filter((l) => !l.trimStart().startsWith("--")).join("\n");
const CHECK = /add constraint fh_runs_source_check\s+check \(source in \(([^)]*)\)\)/;
const sources = (text: string) => [...(CHECK.exec(text)?.[1] ?? "").matchAll(/'([^']+)'/g)].map((x) => x[1]);
const earlier = () => readdirSync(dir).filter((f) => f < name && f.endsWith(".sql")).sort()
  .map((f) => sources(readFileSync(new URL(f, dir), "utf8"))).filter((s) => s.length > 0).at(-1) ?? [];
const fn = (n: string) => code.slice(code.indexOf(`create or replace function public.${n}`));

describe("the board search migration", () => {
  it("says in its header that it is not applied, and comes after the careers migration it builds on", () => {
    expect(sql.split("\n").slice(0, 5).join("\n")).toMatch(/NOT APPLIED/);
    expect(name > "20261201410000_foothold_careers_pages.sql").toBe(true);
  });
  it("says in both headers that this file is rolled back before the careers migration", () => {
    expect(sql).toMatch(/Rollback order: roll back this file BEFORE 20261201410000_foothold_careers_pages\.sql/);
    const careers = readFileSync(new URL("20261201410000_foothold_careers_pages.sql", dir), "utf8");
    expect(careers).toMatch(/Rollback order: roll back 20261201410100_foothold_board_search\.sql FIRST/);
  });
  it("adds the search stamp and lets the worker record a search run, keeping every earlier source", () => {
    expect(code).toMatch(/alter table public\.fh_companies add column if not exists search_checked_at timestamptz;/);
    expect(earlier()).toContain("careers");
    expect(sources(code)).toEqual([...earlier(), "search"]);
    expect(TASKS).toContain("search");
  });
  it("keeps the budget table closed: row-level security on, nobody but the definer function writes it", () => {
    expect(code).toMatch(/create table if not exists public\.fh_search_runs/);
    expect(code).toMatch(/alter table public\.fh_search_runs enable row level security;/);
    expect(code).toMatch(/revoke all on table public\.fh_search_runs from anon, authenticated, public, service_role;/);
  });
  it("spends at most 150 searches a UTC day for everyone, none within a second of another, under one lock", () => {
    const take = fn("fh_take_search");
    expect(take).toMatch(/^create or replace function public\.fh_take_search\(p_company bigint\) returns text/);
    expect(take).toMatch(/security definer set search_path = ''/);
    expect(take).toMatch(/c_per_day constant integer := 150;/);
    expect(take).toMatch(/c_gap constant interval := interval '1 second';/);
    expect(take).toMatch(/date_trunc\('day', now\(\) at time zone 'utc'\) at time zone 'utc'/);
    const lock = take.indexOf("pg_advisory_xact_lock(hashtextextended('fh_search_runs:everyone', 0))");
    expect(lock).toBeGreaterThan(-1);
    expect(take.indexOf("'daily budget'")).toBeGreaterThan(lock);
    expect(take.indexOf("'too soon'")).toBeGreaterThan(lock);
    expect(take).toMatch(/clock_timestamp\(\)/);
    expect(code).toMatch(/revoke all on function public\.fh_take_search\(bigint\) from public, anon, authenticated;/);
    expect(code).toMatch(/grant execute on function public\.fh_take_search\(bigint\) to service_role;/);
  });
  it("claims like the careers claim: capped at 10, skip locked, previous stamp returned, service role only", () => {
    const claim = fn("fh_claim_search");
    expect(claim).toMatch(/returns table \(id bigint, name text, website text, domain text, slug text, previous timestamptz\)/);
    expect(claim).toMatch(/security definer set search_path = ''/);
    expect(claim).toMatch(/limit least\(greatest\(n, 1\), 10\)/);
    expect(claim).toMatch(/for update skip locked/);
    expect(claim).toMatch(/returning c\.id, c\.name, c\.website, c\.domain, c\.slug, due\.previous;/);
    expect(code).toMatch(/revoke all on function public\.fh_claim_search\(integer\) from public, anon, authenticated;/);
    expect(code).toMatch(/grant execute on function public\.fh_claim_search\(integer\) to service_role;/);
  });
  it("takes companies with no board after guessing and after the careers task (or with no site it could read), every 60 days", () => {
    const claim = fn("fh_claim_search");
    for (const rule of [
      /x\.ats is null/, /x\.ats_checked_at is not null/, /x\.source <> 'hn'/,
      /x\.careers_checked_at is not null or x\.website is null or x\.website !~\* '\^https:\/\/'/,
      /x\.search_checked_at is null or x\.search_checked_at < now\(\) - interval '60 days'/, /set search_checked_at = now\(\)/,
    ]) expect(claim).toMatch(rule);
  });
});
