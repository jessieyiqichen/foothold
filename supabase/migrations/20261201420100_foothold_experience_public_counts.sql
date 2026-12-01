-- Foothold: one Experience filter on Jobs, part 2 of 2 (the signed-out list, the Work rights counts and the "why so
-- few" counts). NOT APPLIED: written on 2026-11-30 (experience-filter branch) for the lead to apply right after part 1
-- (20261201420000_foothold_experience_filter.sql, which has the user's decision, the bucket rule, the reasons for a
-- computed bucket and the rollback). Reads the caller's own profile, so it goes to `reviewer` with part 1.
--
-- All three take p_experience text[] default null, appended last, cleaned by fh_experience_filter (part 1):
--   fh_public_roles (security definer, executable by anon and authenticated as before) filters by it; it never reads
--   a profile, so a signed-out visitor's Experience is only what the page sends.
--   fh_requirement_facets applies it like every other filter, so the Work rights counts match the list.
--   fh_roles_loosen adds a 15th id, 'experience': active when the cleaned list is set, n = roles with only the
--   Experience filter removed. The 14 old ids and their meaning are unchanged, so the old app reads the same rows.
-- Everything else is copied unchanged from the live definitions (20261129300100, 20261129300200, 20261129300300,
-- checked 2026-11-30).

-- 1. Jobs for a signed-out visitor ---------------------------------------------------------------------------------------

drop function public.fh_public_roles(text[], text[], integer, text, text, integer, integer, boolean, text, integer, boolean, boolean, boolean, boolean, boolean, boolean, integer);

create function public.fh_public_roles(
  p_families text[] default '{}', p_levels text[] default '{}', p_days integer default 60, p_query text default null,
  p_place text default null, p_limit integer default 50, p_offset integer default 0,
  p_hide_years boolean default null, p_visa text default null, p_min_salary integer default null,
  p_equity boolean default null, p_k401 boolean default null,
  p_hide_no_sponsor boolean default null, p_opt_cpt boolean default null, p_no_citizenship boolean default null,
  p_relocation boolean default null, p_max_years integer default null, p_experience text[] default null
)
returns table (
  id bigint, title text, company_id bigint, company_name text, url text, locations text[], posted_at timestamptz,
  family text, level text, total bigint, needs_years boolean, signals jsonb
)
language plpgsql stable security definer
set search_path = ''
set plan_cache_mode = 'force_custom_plan'
as $$
#variable_conflict use_column
declare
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
  -- fh_experience_filter keeps at most the first 20 ids, like the families and levels below
  v_experience text[] := public.fh_experience_filter(p_experience);
begin
  select r.families, r.levels, r.since, r.q_pattern, r.place_pattern, r.remote
    into v_families, v_levels, v_since, v_query, v_place, v_remote
  from public.fh_roles_filter((coalesce(p_families, '{}'))[1:20], (coalesce(p_levels, '{}'))[1:20], p_days, p_query, p_place) r;
  -- No profile is read here: a null p_hide_years means off
  select x.hide_years, x.visa, x.min_salary, x.equity, x.k401, x.hide_no_sponsor, x.opt_cpt, x.no_citizenship, x.relocation, x.max_years
    into v_hide, v_visa, v_min_salary, v_equity, v_k401, v_no_sponsor, v_opt_cpt, v_no_citizenship, v_relocation, v_max_years
  from public.fh_signals_filter(p_hide_years, left(p_visa, 100), p_min_salary, p_equity, p_k401, false,
                               p_hide_no_sponsor, p_opt_cpt, p_no_citizenship, p_relocation, p_max_years) x;

  return query
  with picked as (
    select p.id, p.title, p.company_id, p.company_name, p.url, p.location, p.posted_at, p.family, p.level,
           coalesce(g.years_required and g.years_min >= 3, false) as needs_years,
           coalesce(p.company_id::text, 'name:' || lower(p.company_name)) as company_key,
           coalesce(lower(btrim(p.title)), 'id:' || p.id::text) as title_key
    from public.fh_postings p
    left join public.fh_posting_signals g on g.posting_id = p.id
    where p.closed_at is null
      and (v_since is null or p.posted_at >= v_since or (p.posted_at is null and p.source = 'hn'))
      and (cardinality(v_families) = 0 or p.family = any (v_families))
      and (cardinality(v_levels) = 0 or p.level = any (v_levels))
      and (v_experience is null or public.fh_experience_bucket(p.level, g.years_min) = any (v_experience))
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
      and (not v_no_sponsor or g.sponsorship is distinct from 'no')
      and (not v_opt_cpt or g.opt_cpt is distinct from 'no')
      and (not v_no_citizenship or g.citizenship is distinct from 'yes')
      and (not v_relocation or g.relocation is distinct from 'no')
      and (v_max_years is null or (v_max_years >= 0 and not coalesce(g.years_required and g.years_min > v_max_years, false)))
  ),
  ranked as (
    select k.*, row_number() over (partition by k.company_key, k.title_key order by k.posted_at desc nulls last, k.id) as pick,
           max(k.posted_at) over (partition by k.company_key, k.title_key) as newest,
           array_agg(k.location) over (partition by k.company_key, k.title_key) as places
    from picked k
  ),
  page as (
    select r.id, r.title, r.company_id, r.company_name, r.url, r.places, r.newest, r.family, r.level, r.needs_years,
           count(*) over () as total
    from ranked r
    where r.pick = 1
    order by r.newest desc nulls last, r.id
    limit least(greatest(coalesce(p_limit, 50), 1), 100)
    offset least(greatest(coalesce(p_offset, 0), 0), 10000)
  )
  select pg.id, regexp_replace(pg.title, '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '', 'g'), pg.company_id, pg.company_name, pg.url,
         array(select distinct regexp_replace(l.place, '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '', 'g')
               from unnest(pg.places) as l(place) where l.place is not null order by 1),
         pg.newest, pg.family, pg.level, pg.total, pg.needs_years, public.fh_signals_json(g, true)
  from page pg
  left join public.fh_posting_signals g on g.posting_id = pg.id
  order by pg.newest desc nulls last, pg.id;
end $$;
revoke all on function public.fh_public_roles(text[], text[], integer, text, text, integer, integer, boolean, text, integer, boolean, boolean, boolean, boolean, boolean, boolean, integer, text[]) from public, anon, authenticated, service_role;
grant execute on function public.fh_public_roles(text[], text[], integer, text, text, integer, integer, boolean, text, integer, boolean, boolean, boolean, boolean, boolean, boolean, integer, text[]) to anon, authenticated;

-- 2. The counts beside Work rights (signed in) ---------------------------------------------------------------------------

drop function public.fh_requirement_facets(text[], text[], integer, text, text, boolean, text, integer, boolean, boolean, boolean, boolean, boolean, boolean, integer);

create function public.fh_requirement_facets(
  p_families text[] default null, p_levels text[] default null, p_days integer default 60, p_query text default null,
  p_place text default null,
  p_hide_years boolean default null, p_visa text default null, p_min_salary integer default null,
  p_equity boolean default null, p_k401 boolean default null,
  p_hide_no_sponsor boolean default null, p_opt_cpt boolean default null, p_no_citizenship boolean default null,
  p_relocation boolean default null, p_max_years integer default null, p_experience text[] default null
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
  v_experience text[] := public.fh_experience_filter(p_experience);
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
        and (v_experience is null or public.fh_experience_bucket(p.level, g.years_min) = any (v_experience))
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
revoke all on function public.fh_requirement_facets(text[], text[], integer, text, text, boolean, text, integer, boolean, boolean, boolean, boolean, boolean, boolean, integer, text[]) from public, anon, authenticated, service_role;
grant execute on function public.fh_requirement_facets(text[], text[], integer, text, text, boolean, text, integer, boolean, boolean, boolean, boolean, boolean, boolean, integer, text[]) to authenticated;

-- 3. What holds roles back (signed in) -----------------------------------------------------------------------------------

drop function public.fh_roles_loosen(text[], text[], integer, text, text, boolean, text, integer, boolean, boolean, boolean, boolean, boolean, boolean, integer);

create function public.fh_roles_loosen(
  p_families text[] default null, p_levels text[] default null, p_days integer default 60, p_query text default null,
  p_place text default null,
  p_hide_years boolean default null, p_visa text default null, p_min_salary integer default null,
  p_equity boolean default null, p_k401 boolean default null,
  p_hide_no_sponsor boolean default null, p_opt_cpt boolean default null, p_no_citizenship boolean default null,
  p_relocation boolean default null, p_max_years integer default null, p_experience text[] default null
)
returns table (filter text, n bigint)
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
  v_experience text[] := public.fh_experience_filter(p_experience);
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
  with base as (
    select coalesce(p.company_id::text, 'name:' || lower(p.company_name)) as ck,
           coalesce(lower(btrim(p.title)), 'id:' || p.id::text) as tk,
           coalesce(cardinality(v_families) = 0 or p.family = any (v_families), false) as fam,
           coalesce(cardinality(v_levels) = 0 or p.level = any (v_levels), false) as lvl,
           coalesce(v_experience is null or public.fh_experience_bucket(p.level, g.years_min) = any (v_experience), false) as exp,
           coalesce(v_since is null or p.posted_at >= v_since or (p.posted_at is null and p.source = 'hn'), false) as dys,
           coalesce((v_place is null or p.location ilike v_place escape '\')
                    and (not v_remote or p.location ~* 'remote|anywhere|distributed'), false) as plc,
           coalesce(v_visa is null or (v_visa = 'sponsors' and g.visa = 'sponsors')
                    or (v_visa = 'not_citizens_only' and g.visa is distinct from 'citizens_only'), false) as vis,
           coalesce(v_min_salary is null or (g.salary_currency = 'USD'
                    and coalesce(g.salary_max, g.salary_min) * (case when g.salary_period = 'hour' then 2080 else 1 end) >= v_min_salary), false) as sal,
           coalesce(not v_hide or not coalesce(g.years_required and g.years_min >= 3, false), false) as hyr,
           coalesce(not v_equity or coalesce(g.equity, false), false) as eqt,
           coalesce(not v_k401 or coalesce(g.k401, false), false) as k4,
           coalesce(not v_no_sponsor or g.sponsorship is distinct from 'no', false) as nsp,
           coalesce(not v_opt_cpt or g.opt_cpt is distinct from 'no', false) as opt,
           coalesce(not v_no_citizenship or g.citizenship is distinct from 'yes', false) as cit,
           coalesce(not v_relocation or g.relocation is distinct from 'no', false) as rel,
           coalesce(v_max_years is null or (v_max_years >= 0 and not coalesce(g.years_required and g.years_min > v_max_years, false)), false) as mxy
    from public.fh_postings p
    left join public.fh_posting_signals g on g.posting_id = p.id
    where p.tags && v_tags
      and p.closed_at is null
      and (v_query is null or p.title ilike v_query escape '\' or p.company_name ilike v_query escape '\')
  ),
  failed as (
    select b.*, (not b.fam)::int + (not b.lvl)::int + (not b.exp)::int + (not b.dys)::int + (not b.plc)::int + (not b.vis)::int
                + (not b.sal)::int + (not b.hyr)::int + (not b.eqt)::int + (not b.k4)::int + (not b.nsp)::int
                + (not b.opt)::int + (not b.cit)::int + (not b.rel)::int + (not b.mxy)::int as fails
    from base b
  ),
  roles as (
    select bool_or(f.fails = (not f.fam)::int) as fam, bool_or(f.fails = (not f.lvl)::int) as lvl,
           bool_or(f.fails = (not f.exp)::int) as exp,
           bool_or(f.fails = (not f.dys)::int) as dys, bool_or(f.fails = (not f.plc)::int) as plc,
           bool_or(f.fails = (not f.vis)::int) as vis, bool_or(f.fails = (not f.sal)::int) as sal,
           bool_or(f.fails = (not f.hyr)::int) as hyr, bool_or(f.fails = (not f.eqt)::int) as eqt,
           bool_or(f.fails = (not f.k4)::int) as k4, bool_or(f.fails = (not f.nsp)::int) as nsp,
           bool_or(f.fails = (not f.opt)::int) as opt, bool_or(f.fails = (not f.cit)::int) as cit,
           bool_or(f.fails = (not f.rel)::int) as rel, bool_or(f.fails = (not f.mxy)::int) as mxy
    from failed f
    group by f.ck, f.tk
  ),
  counted as (
    select count(*) filter (where r.fam) as fam, count(*) filter (where r.lvl) as lvl, count(*) filter (where r.exp) as exp,
           count(*) filter (where r.dys) as dys,
           count(*) filter (where r.plc) as plc, count(*) filter (where r.vis) as vis, count(*) filter (where r.sal) as sal,
           count(*) filter (where r.hyr) as hyr, count(*) filter (where r.eqt) as eqt, count(*) filter (where r.k4) as k4,
           count(*) filter (where r.nsp) as nsp, count(*) filter (where r.opt) as opt, count(*) filter (where r.cit) as cit,
           count(*) filter (where r.rel) as rel, count(*) filter (where r.mxy) as mxy
    from roles r
  )
  select o.f, o.k
  from counted c
  cross join lateral (values
    ('family'::text, c.fam, cardinality(v_families) > 0),
    ('level', c.lvl, cardinality(v_levels) > 0),
    ('experience', c.exp, v_experience is not null),
    ('days', c.dys, v_since is not null),
    ('place', c.plc, v_place is not null or v_remote),
    ('visa', c.vis, v_visa is not null),
    ('min_salary', c.sal, v_min_salary is not null),
    ('hide_years', c.hyr, v_hide),
    ('equity', c.eqt, v_equity),
    ('k401', c.k4, v_k401),
    ('no_sponsor', c.nsp, v_no_sponsor),
    ('opt_cpt', c.opt, v_opt_cpt),
    ('no_citizenship', c.cit, v_no_citizenship),
    ('relocation', c.rel, v_relocation),
    ('max_years', c.mxy, v_max_years is not null)) as o(f, k, active)
  where o.active;
end $$;
revoke all on function public.fh_roles_loosen(text[], text[], integer, text, text, boolean, text, integer, boolean, boolean, boolean, boolean, boolean, boolean, integer, text[]) from public, anon, authenticated, service_role;
grant execute on function public.fh_roles_loosen(text[], text[], integer, text, text, boolean, text, integer, boolean, boolean, boolean, boolean, boolean, boolean, integer, text[]) to authenticated;
