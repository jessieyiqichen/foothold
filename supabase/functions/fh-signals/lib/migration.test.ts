// The migrations repeat values the rules use. These tests fail when the two drift. They read the SQL files only.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { QUOTE_MAX } from "./sentences";
import { BOUNDS } from "./salary";
import { VISAS } from "./visa";
import { NEEDS_YEARS_MIN, YEARS_MAX } from "./years";
import { MODEL_TRIES_MAX, PENDING_MAX } from "./rows";
import { SIGNALS_MODEL } from "./model";
import { SIGNALS_VERSION } from "./extract";
import { CITIZENSHIP_BASES, REQ_KINDS, REQ_VALUES } from "./requirements";

const read = (name: string) => readFileSync(new URL(`../../../migrations/${name}`, import.meta.url), "utf8");
const table = read("20261122200000_foothold_posting_signals.sql");
const reads = read("20261122200100_foothold_signals_reads.sql");
const companies = read("20261122200200_foothold_signals_companies.sql");
const reqTable = read("20261129300000_foothold_requirements_signals.sql");
const reqFilters = read("20261129300100_foothold_requirements_filters.sql");
const reqFacets = read("20261129300200_foothold_requirement_facets.sql");
const loosen = read("20261129300300_foothold_roles_loosen.sql");

describe("the signals migrations", () => {
  it("never turn hide-years on by themselves: null means off, and no profile is read for it", () => {
    expect(table + reads + companies).not.toContain("fh_hide_years_default");
    const calls = [...reads.matchAll(/public\.fh_signals_filter\(([^;]*?)\) x;/g)].map((m) => m[1]);
    expect(calls).toHaveLength(3);
    for (const c of calls) expect(c.trim().endsWith(", false")).toBe(true);
  });
  it("bound the model's tries per row, give up by clearing pending, and reset the count on every write", () => {
    expect(table).toContain(`model_tries smallint not null default 0 check (model_tries between 0 and ${MODEL_TRIES_MAX})`);
    expect(table).toContain(`least(s.model_tries + 1, ${MODEL_TRIES_MAX})`);
    expect(table).toContain(`when s.model_tries + 1 >= ${MODEL_TRIES_MAX} then null`);
    expect(table).toContain("model_tries = 0");
    expect(table).toContain("grant execute on function public.fh_signals_model_failed(bigint[]) to service_role;");
  });
  it("refuse a pending entry with no kind, and report written, emptied and skipped", () => {
    expect(table).toContain("or e ->> 'kind' is null");
    expect(table).toMatch(/'written', [\s\S]*'emptied', [\s\S]*'skipped', /);
  });
  it("allow exactly the visa ids", () => {
    const m = /visa text check \(visa in \(([^)]*)\)\)/.exec(table);
    expect(m?.[1].match(/'([a-z_]+)'/g)?.map((s) => s.slice(1, -1))).toEqual([...VISAS]);
  });
  it("bound quotes, years, pending and salaries as the rules do", () => {
    expect(table.match(/char_length\((\w+_quote)\) between 1 and (\d+)/g)?.length).toBe(5);
    for (const m of table.matchAll(/char_length\(\w+_quote\) between 1 and (\d+)/g)) expect(Number(m[1])).toBe(QUOTE_MAX);
    expect(table).toContain(`years_min between 0 and ${YEARS_MAX}`);
    expect(table).toContain(`jsonb_array_length(pending) between 1 and ${PENDING_MAX}`);
    expect(table).toContain(`salary_min between ${BOUNDS.year.min} and ${BOUNDS.year.max}`);
    expect(table).toContain(`salary_min between ${BOUNDS.hour.min} and ${BOUNDS.hour.max}`);
  });
  it("accept the model's name as settled_by", () => {
    expect(new RegExp(/settled_by ~ '([^']+)'/.exec(table)?.[1] ?? "^$").test(SIGNALS_MODEL)).toBe(true);
  });
  it("use the same years threshold everywhere", () => {
    for (const sql of [reads, companies]) {
      const all = [...sql.matchAll(/years_min >= (\d+)/g)].map((m) => Number(m[1]));
      expect(all.length).toBeGreaterThan(0);
      expect(new Set(all)).toEqual(new Set([NEEDS_YEARS_MIN]));
    }
  });
  it("let the worker record its runs", () => {
    expect(table).toMatch(/fh_runs_source_check[\s\S]*'signals', 'signals-model'\)\)/);
  });
  it("keep only the worker able to claim and write", () => {
    for (const fn of ["fh_claim_signals(integer, integer)", "fh_set_signals(integer, jsonb)"]) {
      expect(table).toContain(`revoke all on function public.${fn} from public, anon, authenticated;`);
      expect(table).toContain(`grant execute on function public.${fn} to service_role;`);
    }
    expect(table).toContain("revoke all on table public.fh_posting_signals from public, anon, authenticated;");
    expect(table).not.toMatch(/grant [^;]*on table public\.fh_posting_signals to [^;]*anon/);
  });
  it("write an unsafe row empty, so it leaves the claim queue, and count only rows written with their values", () => {
    for (const col of ["years_min", "salary_min", "visa", "equity", "k401", "pending"]) expect(table).toContain(`case when c.ok then c.${col} end`);
    expect(table).toContain("'written', count(*) filter (where c.ok)");
    expect(table).toContain("from written w join checked c on c.posting_id = w.posting_id;");
  });
});

// fh_strip_emails' three patterns, run here in JavaScript: they use only constructs both engines read the same way
// (no \b, which means backspace in Postgres).
describe("fh_strip_emails", () => {
  const body = table.slice(table.indexOf("create function public.fh_strip_emails"), table.indexOf("revoke all on function public.fh_strip_emails"));
  const patterns = [...body.matchAll(/\n\s+'((?:[^']|'')+)', '', 'gi'\)/g)].map((m) => new RegExp(m[1].replace(/''/g, "'"), "gi"));
  const strip = (text: string) => patterns.reduce((t, re) => t.replace(re, ""), text);
  it("has three patterns", () => expect(patterns).toHaveLength(3));
  it("removes plain and disguised addresses", () => {
    expect(strip("Email jobs@acme.com today")).toBe("Email  today");
    expect(strip("Write to jane (at) acme.com today")).toBe("Write to  today");
    expect(strip("Write to jane [at] acme dot com today")).toBe("Write to  today");
    expect(strip("Write to jane {at} acme(dot)io today")).toBe("Write to  today");
    expect(strip("Write to jane at acme dot com today")).toBe("Write to  today");
    expect(strip("jane (at) acme.com. Next")).toBe(". Next");
  });
  it("leaves ordinary text alone", () => {
    for (const t of ["Meet us at Acme in Boston.", "Look at the dot plot.", "We work at scale (at least 1M users).", "Pay at $120k."]) expect(strip(t)).toBe(t);
  });
  it("is what every public quote goes through", () => {
    for (const q of ["years", "salary", "visa", "equity", "k401"]) {
      expect(table).toContain(`case when p_strip_emails then public.fh_strip_emails(s.${q}_quote) else s.${q}_quote end`);
    }
  });
});

// The requirement signals (user's definitions, 2026-11-29): 20261129300000 (columns, write, json) and 20261129300100
// (filters). Written, not applied: these tests read the files only.
describe("the requirements migrations", () => {
  const listOf = (m: RegExpExecArray | null) => m?.[1].match(/'([a-z_]+)'/g)?.map((x) => x.slice(1, -1));
  it("allow exactly yes, no and unclear for each of the four, and exactly the citizenship bases", () => {
    for (const k of REQ_KINDS) expect(listOf(new RegExp(`add column ${k} text check \\(${k} in \\(([^)]*)\\)\\)`).exec(reqTable)), k).toEqual([...REQ_VALUES]);
    expect(listOf(/add column citizenship_basis text check \(citizenship_basis in \(([^)]*)\)\)/.exec(reqTable))).toEqual([...CITIZENSHIP_BASES]);
  });
  it("keep value, quote and basis together, and basis 'sponsorship' only beside sponsorship yes with its quote", () => {
    for (const k of REQ_KINDS) {
      expect(reqTable).toContain(`(${k} is null) = (${k}_quote is null)`);
      expect(reqTable).toContain(`add column ${k}_quote text check (char_length(${k}_quote) between 1 and ${QUOTE_MAX})`);
    }
    expect(reqTable).toContain("(citizenship is null) = (citizenship_basis is null)");
    expect(reqTable).toContain("coalesce(citizenship = 'no' and sponsorship = 'yes' and citizenship_quote = sponsorship_quote, false)");
  });
  it("make visa agree with the requirements from the current version on", () => {
    expect(reqTable).toContain(`check (version < ${SIGNALS_VERSION} or (`);
    expect(reqTable).toContain("(visa is not distinct from 'sponsors') = (sponsorship is not distinct from 'yes')");
    expect(reqTable).toContain("(visa is not distinct from 'citizens_only') = (citizenship is not distinct from 'yes' and citizenship_basis is not distinct from 'stated')");
    expect(reqTable).toContain("(visa is not distinct from 'no_sponsorship') = (sponsorship is not distinct from 'no' and citizenship is distinct from 'yes')");
  });
  it("write the new columns only when every quote is in the text, and accept the new pending kinds", () => {
    for (const k of REQ_KINDS) {
      expect(reqTable).toContain(`(i.${k}_quote is null or strpos(p.text, i.${k}_quote) > 0)`);
      expect(reqTable).toContain(`case when c.ok then c.${k} end, case when c.ok then c.${k}_quote end`);
      expect(reqTable).toContain(`${k} = excluded.${k}, ${k}_quote = excluded.${k}_quote`);
    }
    const kinds = listOf(/e ->> 'kind' in \(([^)]*)\)/.exec(reqTable));
    expect(kinds).toEqual([...REQ_KINDS, "visa"]); // visa: v2's kind, so the v2 worker is not refused before the deploy
    expect(reqTable).toContain("case when c.ok then c.citizenship_basis end");
    expect(reqTable).toContain("model_tries = 0");
    expect(reqTable).toContain("create or replace function public.fh_set_signals(version integer, rows jsonb)");
    expect(reqTable).toContain("revoke all on function public.fh_set_signals(integer, jsonb) from public, anon, authenticated;");
    expect(reqTable).toContain("grant execute on function public.fh_set_signals(integer, jsonb) to service_role;");
  });
  it("add requirements to fh_signals_json from the current version on, all four keys, emails stripped", () => {
    expect(reqTable).toContain(`'requirements', case when s.version >= ${SIGNALS_VERSION} and not s.emptied then jsonb_build_object(`);
    for (const k of REQ_KINDS) {
      expect(reqTable).toContain(`'${k}', jsonb_build_object('value', coalesce(s.${k}, 'not_stated'), 'quote', q.${k}`);
      expect(reqTable).toContain(`case when p_strip_emails then public.fh_strip_emails(s.${k}_quote) else s.${k}_quote end as ${k}`);
    }
    expect(reqTable).toContain("'basis', s.citizenship_basis");
    expect(reqTable).toContain("create or replace function public.fh_signals_json(s public.fh_posting_signals, p_strip_emails boolean default false)");
    expect(reqTable).toContain("revoke all on function public.fh_signals_json(public.fh_posting_signals, boolean) from public, anon, authenticated, service_role;");
    expect(reqTable).toContain("grant execute on function public.fh_signals_json(public.fh_posting_signals, boolean) to authenticated;");
  });
  it("mark a row written empty, so its requirements are never shown as not stated", () => {
    expect(reqTable).toContain("add column emptied boolean not null default false,");
    expect(reqTable).toContain("relocation, relocation_quote, emptied, pending, settled_by, extracted_at, checked_at)");
    expect(reqTable).toContain("case when c.ok then c.relocation_quote end, not coalesce(c.ok, false),");
    expect(reqTable).toContain("emptied = excluded.emptied");
  });
  it("say in the header to apply it before deploying the v3 worker", () => {
    expect(reqTable).toContain("Apply this file BEFORE deploying the v3 worker");
  });
  it("never touch a policy or a table grant", () => {
    for (const sql of [reqTable, reqFilters, reqFacets]) {
      expect(sql).not.toMatch(/create policy|alter policy|drop policy|(?:grant|revoke) [^;]* on table|enable row level security|disable row level security/i);
    }
  });
});

describe("the requirement filters (20261129300100)", () => {
  const NEW_PARAMS = "  p_hide_no_sponsor boolean default null, p_opt_cpt boolean default null, p_no_citizenship boolean default null,\n"
    + "  p_relocation boolean default null, p_max_years integer default null\n)";
  const NEW_TYPES = "boolean, boolean, boolean, boolean, integer";
  const fns = {
    fh_roles: { types: "text[], text[], integer, text, text, text, integer, integer, boolean, text, integer, boolean, boolean", security: "invoker", to: "authenticated" },
    fh_roles_facets: { types: "text[], text[], integer, text, text, boolean, text, integer, boolean, boolean", security: "invoker", to: "authenticated" },
    fh_public_roles: { types: "text[], text[], integer, text, text, integer, integer, boolean, text, integer, boolean, boolean", security: "definer", to: "anon, authenticated" },
  } as const;
  const defOf = (name: string) => {
    const start = reqFilters.indexOf(`create function public.${name}(`);
    return reqFilters.slice(start, reqFilters.indexOf("end $$;", start));
  };
  it("drop the live signature, keep every old parameter and add the five last with null defaults", () => {
    for (const [name, f] of Object.entries(fns)) {
      expect(reqFilters).toContain(`drop function public.${name}(${f.types});`);
      const live = reads.slice(reads.indexOf(`create function public.${name}(`));
      const oldParams = live.slice(0, live.indexOf("\n)"));
      const def = defOf(name);
      expect(def.startsWith(`${oldParams},\n${NEW_PARAMS}`), name).toBe(true);
    }
  });
  it("keep each function's security, search_path, plan_cache_mode and grants", () => {
    for (const [name, f] of Object.entries(fns)) {
      const def = defOf(name);
      expect(def).toContain(`language plpgsql stable security ${f.security}\nset search_path = ''\nset plan_cache_mode = 'force_custom_plan'`);
      expect(reqFilters).toContain(`revoke all on function public.${name}(${f.types}, ${NEW_TYPES}) from public, anon, authenticated, service_role;`);
      expect(reqFilters).toContain(`grant execute on function public.${name}(${f.types}, ${NEW_TYPES}) to ${f.to};`);
      expect(reads).toContain(`grant execute on function public.${name}(${f.types}) to ${f.to};`);
    }
  });
  it("clean the filters in one place, never turning hide-years on (the sixth argument is false)", () => {
    const calls = [...reqFilters.matchAll(/public\.fh_signals_filter\(([^;]*?)\) x;/g)].map((m) => m[1].replace("left(p_visa, 100)", "p_visa").split(",").map((a) => a.trim()));
    expect(calls).toHaveLength(3);
    for (const c of calls) {
      expect(c[5]).toBe("false");
      expect(c.slice(6)).toEqual(["p_hide_no_sponsor", "p_opt_cpt", "p_no_citizenship", "p_relocation", "p_max_years"]);
    }
    expect(reqFilters).toContain("drop function public.fh_signals_filter(boolean, text, integer, boolean, boolean, boolean);");
    expect(reqFilters).toContain("grant execute on function public.fh_signals_filter(boolean, text, integer, boolean, boolean, boolean, boolean, boolean, boolean, boolean, integer) to authenticated;");
  });
  it("hide only roles whose post contradicts the filter, in the list, the public list and the counts alike", () => {
    const terms = [
      "(not v_no_sponsor or g.sponsorship is distinct from 'no')", "(not v_opt_cpt or g.opt_cpt is distinct from 'no')",
      "(not v_no_citizenship or g.citizenship is distinct from 'yes')", "(not v_relocation or g.relocation is distinct from 'no')",
      "(v_max_years is null or (v_max_years >= 0 and not coalesce(g.years_required and g.years_min > v_max_years, false)))",
    ];
    for (const name of ["fh_roles", "fh_public_roles", "fh_roles_facets"]) for (const t of terms) expect(defOf(name), `${name} ${t}`).toContain(`      and ${t}\n`);
  });
  it("accept max years 1, 3, 5 and 9 only", () => {
    expect(reqFilters).toContain("when p_max_years in (1, 3, 5, 9) then p_max_years else -1 end");
  });
  it("keep fh_roles_facets as it was plus WHERE terms that fold away when off: no requirement counts, no signal columns", () => {
    const facets = defOf("fh_roles_facets");
    expect(facets).not.toContain("req_");
    expect(facets).not.toMatch(/_pass\b|years_need|\b(?:ns|opt|cit|rel|yrs)_ok\b|bool_or/);
    expect(facets.match(/from public\.fh_postings/g)).toHaveLength(1);
    expect(facets.match(/join public\.fh_posting_signals/g)).toHaveLength(1);
    // the select list of the base reads no signal column, so the planner can drop the join when every filter is off
    const select = facets.slice(facets.indexOf("with base as materialized ("), facets.indexOf("from public.fh_postings p"));
    expect(select).not.toMatch(/\bg\./);
  });
});

// The counts beside the Requirements options, a separate function the page calls only when that menu opens (the
// coordinator's timing, 2026-11-29: folded into fh_roles_facets they took it from 240 ms to 415 ms).
describe("fh_requirement_facets (20261129300200)", () => {
  const TYPES = "text[], text[], integer, text, text, boolean, text, integer, boolean, boolean, boolean, boolean, boolean, boolean, integer";
  const def = reqFacets.slice(reqFacets.indexOf("create function public.fh_requirement_facets("), reqFacets.indexOf("end $$;"));
  const paramsOf = (sql: string, name: string) => {
    const start = sql.indexOf(`create function public.${name}(`);
    return sql.slice(sql.indexOf("(", start), sql.indexOf("\n)", start));
  };
  it("takes exactly fh_roles_facets' parameters and returns the same shape", () => {
    expect(paramsOf(reqFacets, "fh_requirement_facets")).toBe(paramsOf(reqFilters, "fh_roles_facets"));
    expect(def).toContain("returns table (facet text, value text, n bigint)");
  });
  it("is security invoker with search_path and plan_cache_mode, executable by authenticated only", () => {
    expect(def).toContain("language plpgsql stable security invoker\nset search_path = ''\nset plan_cache_mode = 'force_custom_plan'");
    expect(reqFacets).toContain(`revoke all on function public.fh_requirement_facets(${TYPES}) from public, anon, authenticated, service_role;`);
    expect(reqFacets).toContain(`grant execute on function public.fh_requirement_facets(${TYPES}) to authenticated;`);
    expect(reqFacets.match(/grant /g)).toHaveLength(1);
    expect(reqFacets).not.toMatch(/to anon/);
  });
  it("filters by families, levels, days, query and place in WHERE before grouping, in one read and one join", () => {
    for (const t of [
      "and (v_since is null or p.posted_at >= v_since or (p.posted_at is null and p.source = 'hn'))",
      "and (cardinality(v_families) = 0 or p.family = any (v_families))", "and (cardinality(v_levels) = 0 or p.level = any (v_levels))",
      "and (v_query is null or p.title ilike v_query escape '\\' or p.company_name ilike v_query escape '\\')",
      "and (v_place is null or p.location ilike v_place escape '\\')",
    ]) expect(def, t).toContain(t);
    expect(def.match(/from public\.fh_postings/g)).toHaveLength(1);
    expect(def.match(/join public\.fh_posting_signals/g)).toHaveLength(1);
    expect(def).toContain("group by k.ck, k.tk");
    expect(def).not.toContain("materialized");
  });
  it("cleans its filters through fh_signals_filter, never turning hide-years on", () => {
    const call = /public\.fh_signals_filter\(([^;]*?)\) x;/.exec(def)?.[1].split(",").map((a) => a.trim());
    expect(call?.[5]).toBe("false");
    expect(call?.slice(6)).toEqual(["p_hide_no_sponsor", "p_opt_cpt", "p_no_citizenship", "p_relocation", "p_max_years"]);
  });
  it("returns the eight options, max years 1, 3, 5 and 9", () => {
    for (const f of ["req_no_sponsor", "req_opt_cpt", "req_no_citizenship", "req_relocation"]) expect(def).toContain(`'${f}'`);
    const counted = [...def.matchAll(/\('req_max_years', '(\d+)', c\.y(\d+)\)/g)].map((m) => [m[1], m[2]]);
    expect(counted).toEqual([["1", "1"], ["3", "3"], ["5", "5"], ["9", "9"]]);
    for (const n of [1, 3, 5, 9]) expect(def).toContain(`coalesce(k.years_need <= ${n}, true)) as y${n}`);
  });
});

// "Why so few matches": the count each active filter holds back (task agreed with the lead, 2026-11-29).
describe("fh_roles_loosen (20261129300300)", () => {
  const TYPES = "text[], text[], integer, text, text, boolean, text, integer, boolean, boolean, boolean, boolean, boolean, boolean, integer";
  const IDS = ["family", "level", "days", "place", "visa", "min_salary", "hide_years", "equity", "k401", "no_sponsor", "opt_cpt", "no_citizenship", "relocation", "max_years"];
  const COLS = ["fam", "lvl", "dys", "plc", "vis", "sal", "hyr", "eqt", "k4", "nsp", "opt", "cit", "rel", "mxy"];
  const def = loosen.slice(loosen.indexOf("create function public.fh_roles_loosen("), loosen.indexOf("end $$;"));
  const paramsOf = (sql: string, name: string) => {
    const start = sql.indexOf(`create function public.${name}(`);
    return sql.slice(sql.indexOf("(", start), sql.indexOf("\n)", start));
  };
  it("takes exactly fh_roles_facets' parameters and returns (filter, n)", () => {
    expect(paramsOf(loosen, "fh_roles_loosen")).toBe(paramsOf(reqFilters, "fh_roles_facets"));
    expect(def).toContain("returns table (filter text, n bigint)");
  });
  it("is security invoker with search_path and plan_cache_mode, executable by authenticated only", () => {
    expect(def).toContain("language plpgsql stable security invoker\nset search_path = ''\nset plan_cache_mode = 'force_custom_plan'");
    expect(loosen).toContain(`revoke all on function public.fh_roles_loosen(${TYPES}) from public, anon, authenticated, service_role;`);
    expect(loosen).toContain(`grant execute on function public.fh_roles_loosen(${TYPES}) to authenticated;`);
    expect(loosen.match(/grant /g)).toHaveLength(1);
    expect(loosen).not.toMatch(/to anon/);
  });
  it("returns the 14 agreed ids, each only when its filter is active", () => {
    const rows = [...def.matchAll(/\('([a-z_0-9]+)'(?:::text)?, c\.(\w+), /g)].map((m) => [m[1], m[2]]);
    expect(rows.map((r) => r[0])).toEqual(IDS);
    expect(rows.map((r) => r[1])).toEqual(COLS);
    expect(def).toContain("where o.active;");
    expect(def).toContain("('family'::text, c.fam, cardinality(v_families) > 0)");
    expect(def).toContain("('place', c.plc, v_place is not null or v_remote)");
  });
  it("loosens one filter at a time: every filter in the failure count, and a bool_or and a count for each", () => {
    for (const c of COLS) {
      expect(def).toContain(`(not b.${c})::int`);
      expect(def).toContain(`bool_or(f.fails = (not f.${c})::int) as ${c}`);
      expect(def).toContain(`count(*) filter (where r.${c}) as ${c}`);
      expect(def).toMatch(new RegExp(`, false\\) as ${c},?\\n`));
    }
    expect(def).toContain("group by f.ck, f.tk");
  });
  it("reads fh_postings once, joins the signals once, and filters only by what is never loosened", () => {
    expect(def.match(/from public\.fh_postings/g)).toHaveLength(1);
    expect(def.match(/join public\.fh_posting_signals/g)).toHaveLength(1);
    const where = def.slice(def.indexOf("    where p.tags && v_tags"), def.indexOf("  ),\n  failed as"));
    expect(where.trim().split("\n").map((l) => l.trim())).toEqual([
      "where p.tags && v_tags", "and p.closed_at is null",
      "and (v_query is null or p.title ilike v_query escape '\\' or p.company_name ilike v_query escape '\\')",
    ]);
  });
  it("cleans its filters as fh_roles does, never turning hide-years on", () => {
    expect(def).toContain("from public.fh_roles_filter(p_families, p_levels, p_days, p_query, p_place) r;");
    const call = /public\.fh_signals_filter\(([^;]*?)\) x;/.exec(def)?.[1].split(",").map((a) => a.trim());
    expect(call?.[5]).toBe("false");
    expect(call?.slice(6)).toEqual(["p_hide_no_sponsor", "p_opt_cpt", "p_no_citizenship", "p_relocation", "p_max_years"]);
  });
});

// The identity fh_roles_loosen relies on, checked over every pass/fail pattern of four filters: a posting passes every
// filter but X exactly when the number it fails equals (not X ? 1 : 0).
describe("the failure-count identity", () => {
  it("holds for every pattern", () => {
    for (let mask = 0; mask < 16; mask++) {
      const pass = [0, 1, 2, 3].map((i) => (mask & (1 << i)) !== 0);
      const fails = pass.filter((p) => !p).length;
      for (let x = 0; x < 4; x++) {
        const othersPass = pass.every((p, i) => i === x || p);
        expect(fails === (pass[x] ? 0 : 1)).toBe(othersPass);
      }
    }
  });
});
