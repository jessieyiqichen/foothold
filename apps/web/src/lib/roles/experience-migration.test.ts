// The Experience bucket is decided twice: by fh_experience_bucket in the database, which filters and counts, and by
// EXPERIENCE_RULE here, which the tests and the old-link reading use. These tests read the SQL files only: they fail
// if the two rules drift apart, if the bucket ids or their bits differ, or if the grants differ from before
// (anon only on fh_public_roles; review, 2026-11-30).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EXPERIENCE, EXPERIENCE_RULE, experienceOf } from "./experience";

const read = (name: string) => readFileSync(new URL(`../../../../../supabase/migrations/${name}`, import.meta.url), "utf8");
const part1 = read("20261201400000_foothold_experience_filter.sql");
const part2 = read("20261201400100_foothold_experience_public_counts.sql");
const before = ["20261129300100_foothold_requirements_filters.sql", "20261129300200_foothold_requirement_facets.sql", "20261129300300_foothold_roles_loosen.sql"]
  .map(read).join("\n");
const IDS = EXPERIENCE.map((o) => o.id);

/** A function's body: what sits between its $$ quotes. */
function body(sql: string, name: string): string {
  const start = sql.indexOf(`create function public.${name}(`);
  const open = sql.indexOf("$$", start);
  const close = sql.indexOf("$$", open + 2);
  if (start < 0 || open < 0 || close < 0) throw new Error(`no ${name} in the migration`);
  return sql.slice(open + 2, close);
}

const pairs = (text: string, re: RegExp) => Object.fromEntries([...text.matchAll(re)].map((m) => [m[1], m[2]]));
const TITLE = /when p_level = '(\w+)' then '(\w+)'/g;

/** fh_experience_bucket read back into the shape of EXPERIENCE_RULE. */
function sqlRule() {
  const sql = body(part1, "fh_experience_bucket");
  const years = sql.indexOf("when p_years_min is not null");
  const inner = sql.indexOf("end", years);
  const cuts = [...sql.slice(years, inner).matchAll(/p_years_min <= (\d+) then '(\w+)'/g)].map((m) => ({ upTo: Number(m[1]), bucket: m[2] }));
  const few = [...sql.slice(0, years).matchAll(/when p_years_min <= (\d+) and p_level = '(\w+)' then '(\w+)'/g)];
  return {
    titleFirst: pairs(sql.slice(0, years), TITLE),
    fewYearsTitle: { upTo: few.length > 0 && few.every((m) => m[1] === few[0][1]) ? Number(few[0][1]) : NaN, titles: Object.fromEntries(few.map((m) => [m[2], m[3]])) },
    yearsCuts: cuts,
    yearsAbove: /else '(\w+)'\s*$/.exec(sql.slice(years, inner))?.[1],
    titleFallback: pairs(sql.slice(inner), TITLE),
    none: /else '(\w+)'\s*end\s*$/.exec(sql)?.[1],
  };
}

describe("fh_experience_bucket says what EXPERIENCE_RULE says", () => {
  it("in the same order: an intern title first, then Senior or management asking 2 years or fewer, then years cut at 2 and 5, then the title, then Not stated", () => {
    expect(sqlRule()).toEqual(EXPERIENCE_RULE);
  });

  it("gives every level and every number of years the bucket experienceOf gives", () => {
    const rule = sqlRule();
    const fromSql = (level: string | null, years: number | null): string => {
      const first = level !== null ? rule.titleFirst[level] : undefined;
      if (first) return first;
      const floor = level !== null ? rule.fewYearsTitle.titles[level] : undefined;
      if (floor && years !== null && years <= rule.fewYearsTitle.upTo) return floor;
      if (years !== null) return rule.yearsCuts.find((cut) => years <= cut.upTo)?.bucket ?? rule.yearsAbove ?? "";
      return (level !== null ? rule.titleFallback[level] : undefined) ?? rule.none ?? "";
    };
    for (const level of ["intern", "entry", "unspecified", "senior", "management", null, "boss"]) {
      for (const years of [null, 0, 1, 2, 3, 4, 5, 6, 10, 35]) expect(experienceOf(level, years), `${level} ${years}`).toBe(fromSql(level, years));
    }
  });

  it("names only the five buckets", () => {
    const named = [...body(part1, "fh_experience_bucket").matchAll(/then '(\w+)'|else '(\w+)'/g)].map((m) => m[1] ?? m[2]);
    expect(named.every((id) => (IDS as readonly string[]).includes(id))).toBe(true);
  });

  it("stays inlinable: plain SQL, immutable, no SET clause (the same function with one took 290 ms against 77)", () => {
    const head = part1.slice(part1.indexOf("create function public.fh_experience_bucket("), part1.indexOf("as $$", part1.indexOf("create function public.fh_experience_bucket(")));
    expect(head).toContain("language sql immutable parallel safe");
    expect(head).not.toMatch(/\bset\b/);
  });
});

describe("the bucket ids and their bits are the web's", () => {
  it("cleans p_experience to the five ids", () => {
    expect(body(part1, "fh_experience_filter")).toContain(`array[${IDS.map((id) => `'${id}'`).join(", ")}]`);
  });

  it("counts each set of buckets by bits in the filter's order", () => {
    expect(body(part1, "fh_roles_facets")).toContain(`array_position(array[${IDS.map((id) => `'${id}'`).join(", ")}], b.exp)`);
    expect(body(part1, "fh_roles_facets")).toContain("generate_series(1, 31)");
  });
});

/** Every `grant execute on function public.X(...) to ...;` in a text, by function name. */
const grants = (sql: string) => pairs(sql, /^grant execute on function public\.(\w+)\([^)]*\) to ([\w, ]+);$/gm);

describe("grants are as before", () => {
  const now = grants(`${part1}\n${part2}`);

  it("lets anon run only fh_public_roles, as before; every other function is for signed-in callers", () => {
    expect(now).toEqual({
      fh_experience_bucket: "authenticated", fh_experience_filter: "authenticated",
      fh_roles: "authenticated", fh_roles_facets: "authenticated", fh_public_roles: "anon, authenticated",
      fh_requirement_facets: "authenticated", fh_roles_loosen: "authenticated",
    });
    const old = grants(before);
    for (const name of ["fh_roles", "fh_roles_facets", "fh_public_roles", "fh_requirement_facets", "fh_roles_loosen"]) expect(now[name], name).toBe(old[name]);
  });

  it("revokes everything first from each function it creates, and runs only fh_public_roles as its owner", () => {
    const created = [...`${part1}\n${part2}`.matchAll(/^create function public\.(\w+)\(/gm)].map((m) => m[1]);
    expect(created).toHaveLength(7);
    for (const name of created) expect(`${part1}\n${part2}`).toMatch(new RegExp(`^revoke all on function public\\.${name}\\([^)]*\\) from public, anon, authenticated, service_role;$`, "m"));
    expect(`${part1}\n${part2}`.match(/^language plpgsql stable security definer$/gm)).toHaveLength(1);
    expect(body(part2, "fh_public_roles").length).toBeGreaterThan(0);
    expect(body(part2, "fh_public_roles")).not.toContain("fh_profiles");
  });
});
