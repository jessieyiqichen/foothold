import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TASKS } from "./request";

// The careers task's migration, read as text: the lead applies it, never a test.
const dir = new URL("../../../migrations/", import.meta.url);
const name = "20261201410000_foothold_careers_pages.sql";
const sql = readFileSync(new URL(name, dir), "utf8");
const code = sql.split("\n").filter((l) => !l.trimStart().startsWith("--")).join("\n");

/** The run sources the newest earlier migration allows, from its fh_runs_source_check. */
function earlierSources(): string[] {
  const files = readdirSync(dir).filter((f) => f < name && f.endsWith(".sql")).sort();
  let last: string[] = [];
  for (const f of files) {
    const m = /add constraint fh_runs_source_check\s+check \(source in \(([^)]*)\)\)/.exec(readFileSync(new URL(f, dir), "utf8"));
    if (m) last = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
  }
  return last;
}

describe("the careers migration", () => {
  it("says in its header that it is not applied", () => {
    expect(sql.split("\n").slice(0, 5).join("\n")).toMatch(/NOT APPLIED/);
  });
  it("adds the column that records when a company's site was read", () => {
    expect(code).toMatch(/alter table public\.fh_companies add column if not exists careers_checked_at timestamptz;/);
  });
  it("lets the worker record a careers run, keeping every earlier source", () => {
    const m = /add constraint fh_runs_source_check\s+check \(source in \(([^)]*)\)\)/.exec(code);
    const sources = [...(m?.[1] ?? "").matchAll(/'([^']+)'/g)].map((x) => x[1]);
    expect(earlierSources().length).toBeGreaterThan(5);
    expect(sources).toEqual([...earlierSources(), "careers"]);
    expect(TASKS).toContain("careers");
  });
  it("claims like fh_claim_companies: definer, empty search_path, skip locked, capped, service role only", () => {
    expect(code).toMatch(/create or replace function public\.fh_claim_careers\(n integer\)/);
    expect(code).toMatch(/drop function if exists public\.fh_claim_careers\(integer\);/);
    expect(code).toMatch(/returns table \(id bigint, name text, website text, domain text, slug text, previous timestamptz\)/);
    expect(code).toMatch(/security definer set search_path = ''/);
    expect(code).toMatch(/for update skip locked/);
    expect(code).toMatch(/limit least\(greatest\(n, 1\), 10\)/); // the worker's own cap (lib/request.ts) is 10 too
    expect(code).toMatch(/revoke all on function public\.fh_claim_careers\(integer\) from public, anon, authenticated;/);
    expect(code).toMatch(/grant execute on function public\.fh_claim_careers\(integer\) to service_role;/);
  });
  it("takes only companies with an https website, no board, checked by guessing, not from HN, unread for 30 days", () => {
    const claim = code.slice(code.indexOf("create or replace function public.fh_claim_careers"));
    for (const rule of [
      /x\.ats is null/, /x\.ats_checked_at is not null/, /x\.source <> 'hn'/, /x\.website ~\* '\^https:\/\/'/,
      /x\.careers_checked_at is null or x\.careers_checked_at < now\(\) - interval '30 days'/, /set careers_checked_at = now\(\)/,
    ]) expect(claim).toMatch(rule);
  });
  it("returns the stamp each company had before, so an unfinished one can be put back", () => {
    expect(code).toMatch(/x\.careers_checked_at as previous/);
    expect(code).toMatch(/returning c\.id, c\.name, c\.website, c\.domain, c\.slug, due\.previous;/);
  });
});

describe("fh_set_board_if_free", () => {
  const fn = code.slice(code.indexOf("create or replace function public.fh_set_board_if_free"));
  it("is a definer function with an empty search_path that only the service role may run", () => {
    expect(fn).toMatch(/^create or replace function public\.fh_set_board_if_free\(p_company bigint, p_ats text, p_slug text\)\s+returns boolean/);
    expect(fn).toMatch(/security definer set search_path = ''/);
    expect(code).toMatch(/revoke all on function public\.fh_set_board_if_free\(bigint, text, text\) from public, anon, authenticated;/);
    expect(code).toMatch(/grant execute on function public\.fh_set_board_if_free\(bigint, text, text\) to service_role;/);
  });
  it("locks on the board, in lower case, before looking, and refuses a board another company has in any case", () => {
    const lock = fn.indexOf("pg_advisory_xact_lock(hashtext(p_ats || ':' || lower(p_slug)))");
    const look = fn.indexOf("o.id <> p_company and o.ats = p_ats and lower(o.ats_slug) = lower(p_slug)");
    expect(lock).toBeGreaterThan(-1);
    expect(look).toBeGreaterThan(lock);
    expect(fn).toMatch(/then\s+return false;/);
  });
  it("sets only ats and ats_slug, only on a company with no board yet, and says whether it did", () => {
    expect(fn).toMatch(/update public\.fh_companies set ats = p_ats, ats_slug = p_slug where id = p_company and ats is null;/);
    expect(fn).toMatch(/return found;/);
  });
  it("adds no unique index: the guessing task already left duplicate boards in live data", () => {
    expect(code).not.toMatch(/create unique index/i);
  });
});
