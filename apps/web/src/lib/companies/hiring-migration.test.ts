// The Companies list reads each company's open-role count from fh_company_hiring (20261201200000), kept by a schedule,
// instead of counting on every request. These tests read the SQL files only: they fail if the kept count drifts from
// the count the list made before, or if the table is opened to readers.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (name: string) => readFileSync(new URL(`../../../../../supabase/migrations/${name}`, import.meta.url), "utf8");
const before = read("20261128100000_foothold_open_role_count.sql");
const hiring = read("20261201200000_foothold_company_hiring.sql");

/** The body of the `counts`/`hiring` CTE: the select up to its group by, with spacing made uniform. */
const countQuery = (sql: string, cte: "hiring" | "counts") => {
  const start = sql.indexOf(`${cte} as (`);
  const end = sql.indexOf("group by p.company_id", start);
  if (start < 0 || end < 0) throw new Error(`no ${cte} count in the migration`);
  return sql.slice(start + `${cte} as (`.length, end + "group by p.company_id".length).replace(/\s+/g, " ").trim();
};

describe("the kept Companies counts", () => {
  it("are counted exactly as the list counted them before (same filter, distinct titles, newest date)", () => {
    expect(countQuery(hiring, "counts")).toBe(countQuery(before.slice(before.indexOf("function public.fh_companies_list")), "hiring"));
  });

  it("are what the list now reads, and the list no longer counts postings itself", () => {
    // The statement itself, under section 4, not the rollback note in the header that names it
    const list = hiring.slice(hiring.indexOf("create or replace function public.fh_companies_list", hiring.indexOf("-- 4. The list")));
    expect(list).toContain("from public.fh_company_hiring h");
    expect(list).not.toContain("from public.fh_postings");
  });

  it("are refreshed every 2 minutes, and filled once when the migration is applied", () => {
    expect(hiring).toContain("select cron.schedule('fh-company-hiring-refresh', '*/2 * * * *'");
    expect(hiring).toMatch(/^select public\.fh_refresh_company_hiring\(\);$/m);
  });

  it("are read by no one directly: row-level security on, every grant revoked (the server key too), the refresh for service_role only", () => {
    expect(hiring).toContain("alter table public.fh_company_hiring enable row level security;");
    expect(hiring).toContain("revoke all on table public.fh_company_hiring from public, anon, authenticated, service_role;");
    expect(hiring).toContain("revoke all on function public.fh_refresh_company_hiring() from public, anon, authenticated;");
    expect(hiring).toContain("grant execute on function public.fh_refresh_company_hiring() to service_role;");
  });

  it("are removed by a rollback that restores the list before dropping the table", () => {
    const steps = ["create or replace function public.fh_companies_list", "cron.unschedule('fh-company-hiring-refresh')", "drop function public.fh_refresh_company_hiring()", "drop table public.fh_company_hiring"];
    const header = hiring.slice(0, hiring.indexOf("-- 1. The table"));
    const at = steps.map((step) => header.indexOf(step));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it("leave the list's signature and grants as they were", () => {
    const grant = "grant execute on function public.fh_companies_list(text, text[], text[], boolean, text, integer, integer) to anon, authenticated;";
    expect(before).toContain(grant);
    expect(hiring).toContain(grant);
  });
});
