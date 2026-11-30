-- Foothold: four requirement signals, part 3 of 3: the counts beside the Requirements options. NOT APPLIED: written by
-- data-scout on 2026-11-29 for the lead to apply after parts 1 and 2 (20261129300000_foothold_requirements_signals.sql:
-- the columns and the user's definitions; 20261129300100_foothold_requirements_filters.sql: the filters and
-- fh_signals_filter, which this function calls). It reads the caller's own profile, so it goes to `reviewer` first.
--
-- fh_requirement_facets takes exactly the parameters of fh_roles_facets and returns eight rows (facet, value, n): the
-- number of roles (company and title) each option would leave if it were on, with every other filter as set:
--   'req_no_sponsor', 'req_opt_cpt', 'req_no_citizenship', 'req_relocation' (value 'true'), and 'req_max_years'
--   (values '1', '3', '5', '9'). An option already on is counted the same way. A role counts when any of its postings
--   passes, as in fh_roles_facets.
-- Why a separate function, called by the page only when its Requirements menu opens: timed by the coordinator on live
-- data, warm, latest real profile, 2026-11-29: fh_roles_facets took 240 ms; with these counts folded in, 415 ms. With
-- every signal filter off, fh_roles_facets never reads fh_posting_signals, so the planner drops that join; these counts
-- must read it for every row. Counted here on their own, with families, levels, days, query and place applied first in
-- WHERE (the indexes on family, level and posted_at cut the rows before the join), they took 106 ms.
--
-- Security invoker, search_path '', plan_cache_mode force_custom_plan, executable by authenticated only, like
-- fh_roles_facets. No public variant: fh_public_roles has no requirement counts.

create function public.fh_requirement_facets(
  p_families text[] default null, p_levels text[] default null, p_days integer default 60, p_query text default null,
  p_place text default null,
  p_hide_years boolean default null, p_visa text default null, p_min_salary integer default null,
  p_equity boolean default null, p_k401 boolean default null,
  p_hide_no_sponsor boolean default null, p_opt_cpt boolean default null, p_no_citizenship boolean default null,
  p_relocation boolean default null, p_max_years integer default null
)
returns table (facet text, value text, n bigint)
language plpgsql stable security invoker
set search_path = ''
set plan_cache_mode = 'force_custom_plan'
as $$
#variable_conflict use_column
declare
  v_tags text[];
  v_families text[];
  v_levels text[];
  v_since timestamptz;
  v_query text;
  v_place text;
  v_remote boolean;
  v_hide boolean;
  v_visa text;
  v_min_salary integer;
  v_equity boolean;
  v_k401 boolean;
  v_no_sponsor boolean;
  v_opt_cpt boolean;
  v_no_citizenship boolean;
  v_relocation boolean;
  v_max_years integer;
begin
  select f.tags into v_tags from public.fh_profiles f where f.user_id = ((select auth.jwt()) ->> 'sub');
  if not found or coalesce(cardinality(v_tags), 0) = 0 then
    return;
  end if;
  select r.families, r.levels, r.since, r.q_pattern, r.place_pattern, r.remote
    into v_families, v_levels, v_since, v_query, v_place, v_remote
  from public.fh_roles_filter(p_families, p_levels, p_days, p_query, p_place) r;
  select x.hide_years, x.visa, x.min_salary, x.equity, x.k401, x.hide_no_sponsor, x.opt_cpt, x.no_citizenship, x.relocation, x.max_years
    into v_hide, v_visa, v_min_salary, v_equity, v_k401, v_no_sponsor, v_opt_cpt, v_no_citizenship, v_relocation, v_max_years
  from public.fh_signals_filter(p_hide_years, p_visa, p_min_salary, p_equity, p_k401, false,
                               p_hide_no_sponsor, p_opt_cpt, p_no_citizenship, p_relocation, p_max_years) x;

  return query
  with roles as (
    -- One row a role: whether any of its postings passes each option with the other four as set
    select bool_or(k.opt_ok and k.cit_ok and k.rel_ok and k.yrs_ok and k.ns_pass) as ns,
           bool_or(k.ns_ok and k.cit_ok and k.rel_ok and k.yrs_ok and k.opt_pass) as opt,
           bool_or(k.ns_ok and k.opt_ok and k.rel_ok and k.yrs_ok and k.cit_pass) as cit,
           bool_or(k.ns_ok and k.opt_ok and k.cit_ok and k.yrs_ok and k.rel_pass) as rel,
           bool_or(k.ns_ok and k.opt_ok and k.cit_ok and k.rel_ok and coalesce(k.years_need <= 1, true)) as y1,
           bool_or(k.ns_ok and k.opt_ok and k.cit_ok and k.rel_ok and coalesce(k.years_need <= 3, true)) as y3,
           bool_or(k.ns_ok and k.opt_ok and k.cit_ok and k.rel_ok and coalesce(k.years_need <= 5, true)) as y5,
           bool_or(k.ns_ok and k.opt_ok and k.cit_ok and k.rel_ok and coalesce(k.years_need <= 9, true)) as y9
    from (
      select coalesce(p.company_id::text, 'name:' || lower(p.company_name)) as ck,
             coalesce(lower(btrim(p.title)), 'id:' || p.id::text) as tk,
             g.sponsorship is distinct from 'no' as ns_pass,
             g.opt_cpt is distinct from 'no' as opt_pass,
             g.citizenship is distinct from 'yes' as cit_pass,
             g.relocation is distinct from 'no' as rel_pass,
             case when g.years_required then g.years_min end as years_need,
             (not v_no_sponsor or g.sponsorship is distinct from 'no') as ns_ok,
             (not v_opt_cpt or g.opt_cpt is distinct from 'no') as opt_ok,
             (not v_no_citizenship or g.citizenship is distinct from 'yes') as cit_ok,
             (not v_relocation or g.relocation is distinct from 'no') as rel_ok,
             (v_max_years is null or (v_max_years >= 0 and not coalesce(g.years_required and g.years_min > v_max_years, false))) as yrs_ok
      from public.fh_postings p
      left join public.fh_posting_signals g on g.posting_id = p.id
      where p.tags && v_tags
        and p.closed_at is null
        and (v_since is null or p.posted_at >= v_since or (p.posted_at is null and p.source = 'hn'))
        and (cardinality(v_families) = 0 or p.family = any (v_families))
        and (cardinality(v_levels) = 0 or p.level = any (v_levels))
        and (v_query is null or p.title ilike v_query escape '\' or p.company_name ilike v_query escape '\')
        and (v_place is null or p.location ilike v_place escape '\')
        and (not v_remote or p.location ~* 'remote|anywhere|distributed')
        and (not v_hide or not coalesce(g.years_required and g.years_min >= 3, false))
        and (v_visa is null or (v_visa = 'sponsors' and g.visa = 'sponsors')
             or (v_visa = 'not_citizens_only' and g.visa is distinct from 'citizens_only'))
        and (v_min_salary is null or (g.salary_currency = 'USD'
             and coalesce(g.salary_max, g.salary_min) * (case when g.salary_period = 'hour' then 2080 else 1 end) >= v_min_salary))
        and (not v_equity or coalesce(g.equity, false))
        and (not v_k401 or coalesce(g.k401, false))
    ) k
    group by k.ck, k.tk
  ),
  counted as (
    select count(*) filter (where r.ns) as ns, count(*) filter (where r.opt) as opt, count(*) filter (where r.cit) as cit,
           count(*) filter (where r.rel) as rel, count(*) filter (where r.y1) as y1, count(*) filter (where r.y3) as y3,
           count(*) filter (where r.y5) as y5, count(*) filter (where r.y9) as y9
    from roles r
  )
  select o.f, o.v, o.k
  from counted c
  cross join lateral (values
    ('req_no_sponsor'::text, 'true'::text, c.ns), ('req_opt_cpt', 'true', c.opt), ('req_no_citizenship', 'true', c.cit),
    ('req_relocation', 'true', c.rel), ('req_max_years', '1', c.y1), ('req_max_years', '3', c.y3),
    ('req_max_years', '5', c.y5), ('req_max_years', '9', c.y9)) as o(f, v, k);
end $$;
revoke all on function public.fh_requirement_facets(text[], text[], integer, text, text, boolean, text, integer, boolean, boolean, boolean, boolean, boolean, boolean, integer) from public, anon, authenticated, service_role;
grant execute on function public.fh_requirement_facets(text[], text[], integer, text, text, boolean, text, integer, boolean, boolean, boolean, boolean, boolean, boolean, integer) to authenticated;
