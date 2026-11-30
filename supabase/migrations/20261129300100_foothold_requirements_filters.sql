-- Foothold: four requirement signals, part 2 of 2: the filters on the roles lists and their counts. NOT APPLIED:
-- written by data-scout on 2026-11-29 for the lead to apply after part 1 (20261129300000_foothold_requirements_signals.sql,
-- which adds the columns and has the user's definitions). The lead approved these parameters on 2026-11-29. These
-- functions read the caller's own profile and serve signed-out visitors, so the file goes to `reviewer` first.
--
-- New parameters on fh_roles, fh_roles_facets and fh_public_roles, appended last, all default null (= off):
--   p_hide_no_sponsor boolean, p_opt_cpt boolean, p_no_citizenship boolean, p_relocation boolean, p_max_years integer.
-- Each one that is true hides only roles whose post explicitly contradicts it; not stated and not-yet-read rows stay:
--   p_hide_no_sponsor hides sponsorship = 'no'; p_opt_cpt hides opt_cpt = 'no'; p_no_citizenship hides citizenship =
--   'yes'; p_relocation hides relocation = 'no'; p_max_years (1, 3, 5 or 9 only; any other value matches nothing, like a
--   wrong id elsewhere) hides years_required and years_min > p_max_years. fh_signals_filter cleans them, one place.
-- fh_roles_facets adds the counts each option would give if it were on, with every other filter as set: facets
-- 'req_no_sponsor', 'req_opt_cpt', 'req_no_citizenship', 'req_relocation' (value 'true') and 'req_max_years' (values
-- '1', '3', '5', '9'). Same single read of fh_postings, joined to fh_posting_signals by key once, into the same
-- materialized base: the five filters become columns of that base instead of WHERE terms, and the new counts are
-- FILTER aggregates over one grouping of it. The facet counts of family, level and days apply the five filters too.
--
-- The functions are dropped and created again (new signatures); everything else is copied unchanged from
-- 20261122200100_foothold_signals_reads.sql: every existing parameter's name, position and default, security invoker
-- (fh_roles, fh_roles_facets) or definer (fh_public_roles), search_path, plan_cache_mode, grants. Applying it before
-- the web sends the new parameters changes nothing a visitor sees, beyond the extra facet rows.

-- 0. The filters a page sends, cleaned in one place (the 6-parameter version is replaced) ------------------------------

drop function public.fh_signals_filter(boolean, text, integer, boolean, boolean, boolean);

create function public.fh_signals_filter(
  p_hide_years boolean, p_visa text, p_min_salary integer, p_equity boolean, p_k401 boolean, p_default boolean,
  p_hide_no_sponsor boolean, p_opt_cpt boolean, p_no_citizenship boolean, p_relocation boolean, p_max_years integer,
  out hide_years boolean, out visa text, out min_salary integer, out equity boolean, out k401 boolean,
  out hide_no_sponsor boolean, out opt_cpt boolean, out no_citizenship boolean, out relocation boolean, out max_years integer
)
language sql immutable set search_path = '' as $$
  select coalesce(p_hide_years, p_default, false),
         case when nullif(btrim(coalesce(p_visa, '')), '') is null then null
              when p_visa in ('sponsors', 'not_citizens_only') then p_visa else '(none)' end,
         case when p_min_salary is null or p_min_salary <= 0 then null else least(p_min_salary, 1000000) end,
         coalesce(p_equity, false),
         coalesce(p_k401, false),
         coalesce(p_hide_no_sponsor, false), coalesce(p_opt_cpt, false), coalesce(p_no_citizenship, false), coalesce(p_relocation, false),
         -- null = off; -1 (any value but 1, 3, 5, 9) matches nothing
         case when p_max_years is null then null when p_max_years in (1, 3, 5, 9) then p_max_years else -1 end;
$$;
revoke all on function public.fh_signals_filter(boolean, text, integer, boolean, boolean, boolean, boolean, boolean, boolean, boolean, integer) from public, anon, authenticated, service_role;
grant execute on function public.fh_signals_filter(boolean, text, integer, boolean, boolean, boolean, boolean, boolean, boolean, boolean, integer) to authenticated;

-- 1. All roles (signed in) -------------------------------------------------------------------------------------------

drop function public.fh_roles(text[], text[], integer, text, text, text, integer, integer, boolean, text, integer, boolean, boolean);

create function public.fh_roles(
  p_families text[] default null, p_levels text[] default null, p_days integer default 60, p_query text default null,
  p_place text default null, p_sort text default 'fit', p_limit integer default 50, p_offset integer default 0,
  p_hide_years boolean default null, p_visa text default null, p_min_salary integer default null,
  p_equity boolean default null, p_k401 boolean default null,
  p_hide_no_sponsor boolean default null, p_opt_cpt boolean default null, p_no_citizenship boolean default null,
  p_relocation boolean default null, p_max_years integer default null
)
returns table (
  id bigint, title text, company_name text, url text, locations text[], posted_at timestamptz,
  family text, level text, shared text[], score numeric, total bigint, needs_years boolean, signals jsonb
)
language plpgsql stable security invoker
set search_path = ''
set plan_cache_mode = 'force_custom_plan'
as $$
#variable_conflict use_column
declare
  v_tags text[];
  v_all bigint;
  v_families text[];
  v_levels text[];
  v_since timestamptz;
  v_query text;
  v_place text;
  v_remote boolean;
  v_newest boolean := p_sort = 'newest';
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
  select count(*) into v_all from public.fh_postings;

  return query
  with weights as materialized (
    select t.tag, coalesce(ln(greatest(v_all::numeric / c.n, 1)), 0) as w
    from (select distinct u.tag from unnest(v_tags) as u(tag) where u.tag is not null) t
    left join public.fh_tag_counts c on c.tag = t.tag
  ),
  scored as (
    select p.id, p.title, p.company_name, p.url, p.location, p.posted_at, p.family, p.level, s.shared, s.score,
           coalesce(g.years_required and g.years_min >= 3, false) as needs_years,
           coalesce(p.company_id::text, 'name:' || lower(p.company_name)) as company_key,
           coalesce(lower(btrim(p.title)), 'id:' || p.id::text) as title_key
    from public.fh_postings p
    left join public.fh_posting_signals g on g.posting_id = p.id
    cross join lateral (
      select array_agg(w.tag order by w.w desc, w.tag) as shared, round(coalesce(sum(w.w), 0), 4) as score
      from weights w
      where w.tag = any (p.tags)
    ) s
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
      and (not v_no_sponsor or g.sponsorship is distinct from 'no')
      and (not v_opt_cpt or g.opt_cpt is distinct from 'no')
      and (not v_no_citizenship or g.citizenship is distinct from 'yes')
      and (not v_relocation or g.relocation is distinct from 'no')
      and (v_max_years is null or (v_max_years >= 0 and not coalesce(g.years_required and g.years_min > v_max_years, false)))
  ),
  ranked as (
    select s.id, s.title, s.company_name, s.url, s.family, s.level, s.shared, s.score, s.needs_years,
           row_number() over (partition by s.company_key, s.title_key
                              order by s.score desc, s.posted_at desc nulls last, s.id) as pick,
           max(s.posted_at) over (partition by s.company_key, s.title_key) as newest,
           array_agg(s.location) over (partition by s.company_key, s.title_key) as places
    from scored s
  ),
  page as (
    select r.id, r.title, r.company_name, r.url, r.places, r.newest, r.family, r.level, r.shared, r.score, r.needs_years,
           count(*) over () as total
    from ranked r
    where r.pick = 1
    order by (case when v_newest then r.newest end) desc nulls last, (case when not v_newest then r.needs_years end),
             r.score desc, r.newest desc nulls last, r.id
    limit least(greatest(coalesce(p_limit, 50), 1), 100)
    offset greatest(coalesce(p_offset, 0), 0)
  )
  select pg.id, pg.title, pg.company_name, pg.url,
         array(select distinct l.place from unnest(pg.places) as l(place) where l.place is not null order by 1) as locations,
         pg.newest as posted_at, pg.family, pg.level, pg.shared, pg.score, pg.total, pg.needs_years,
         public.fh_signals_json(g, false) as signals
  from page pg
  left join public.fh_posting_signals g on g.posting_id = pg.id
  order by (case when v_newest then pg.newest end) desc nulls last, (case when not v_newest then pg.needs_years end),
           pg.score desc, pg.newest desc nulls last, pg.id;
end $$;
revoke all on function public.fh_roles(text[], text[], integer, text, text, text, integer, integer, boolean, text, integer, boolean, boolean, boolean, boolean, boolean, boolean, integer) from public, anon, authenticated, service_role;
grant execute on function public.fh_roles(text[], text[], integer, text, text, text, integer, integer, boolean, text, integer, boolean, boolean, boolean, boolean, boolean, boolean, integer) to authenticated;

-- 2. The counts beside each option (signed in) -------------------------------------------------------------------------

drop function public.fh_roles_facets(text[], text[], integer, text, text, boolean, text, integer, boolean, boolean);

create function public.fh_roles_facets(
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
  with base as materialized (
    select coalesce(p.company_id::text, 'name:' || lower(p.company_name)) as ck,
           coalesce(lower(btrim(p.title)), 'id:' || p.id::text) as tk,
           p.family, p.level, p.posted_at, p.source = 'hn' and p.posted_at is null as undated_hn,
           (cardinality(v_families) = 0 or p.family = any (v_families)) as fam_ok,
           (cardinality(v_levels) = 0 or p.level = any (v_levels)) as lvl_ok,
           (v_since is null or p.posted_at >= v_since or (p.posted_at is null and p.source = 'hn')) as day_ok,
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
  )
  select 'family'::text, b.family, count(distinct (b.ck, b.tk))
  from base b where b.lvl_ok and b.day_ok and b.ns_ok and b.opt_ok and b.cit_ok and b.rel_ok and b.yrs_ok and b.family is not null group by b.family
  union all
  select 'level'::text, b.level, count(distinct (b.ck, b.tk))
  from base b where b.fam_ok and b.day_ok and b.ns_ok and b.opt_ok and b.cit_ok and b.rel_ok and b.yrs_ok and b.level is not null group by b.level
  union all
  select 'days'::text, d.v, count(distinct (b.ck, b.tk))
  from (values ('7', 7), ('30', 30), ('60', 60), ('any', null)) as d(v, days)
  join base b on b.fam_ok and b.lvl_ok and b.ns_ok and b.opt_ok and b.cit_ok and b.rel_ok and b.yrs_ok
    and (d.days is null or b.undated_hn or b.posted_at >= now() - make_interval(days => d.days))
  group by d.v
  union all
  -- The five requirement options, each counted as if it were on, with every other filter as set: one grouping of the
  -- same base by role (company and title), a role counting when any of its postings passes, then FILTER counts.
  select r.f, r.v, r.k
  from (
    select count(*) filter (where q.ns) as ns, count(*) filter (where q.opt) as opt, count(*) filter (where q.cit) as cit,
           count(*) filter (where q.rel) as rel, count(*) filter (where q.y1) as y1, count(*) filter (where q.y3) as y3,
           count(*) filter (where q.y5) as y5, count(*) filter (where q.y9) as y9
    from (
      select bool_or(b.opt_ok and b.cit_ok and b.rel_ok and b.yrs_ok and b.ns_pass) as ns,
             bool_or(b.ns_ok and b.cit_ok and b.rel_ok and b.yrs_ok and b.opt_pass) as opt,
             bool_or(b.ns_ok and b.opt_ok and b.rel_ok and b.yrs_ok and b.cit_pass) as cit,
             bool_or(b.ns_ok and b.opt_ok and b.cit_ok and b.yrs_ok and b.rel_pass) as rel,
             bool_or(b.ns_ok and b.opt_ok and b.cit_ok and b.rel_ok and coalesce(b.years_need <= 1, true)) as y1,
             bool_or(b.ns_ok and b.opt_ok and b.cit_ok and b.rel_ok and coalesce(b.years_need <= 3, true)) as y3,
             bool_or(b.ns_ok and b.opt_ok and b.cit_ok and b.rel_ok and coalesce(b.years_need <= 5, true)) as y5,
             bool_or(b.ns_ok and b.opt_ok and b.cit_ok and b.rel_ok and coalesce(b.years_need <= 9, true)) as y9
      from base b
      where b.fam_ok and b.lvl_ok and b.day_ok
      group by b.ck, b.tk
    ) q
  ) c
  cross join lateral (values
    ('req_no_sponsor'::text, 'true'::text, c.ns), ('req_opt_cpt', 'true', c.opt), ('req_no_citizenship', 'true', c.cit),
    ('req_relocation', 'true', c.rel), ('req_max_years', '1', c.y1), ('req_max_years', '3', c.y3),
    ('req_max_years', '5', c.y5), ('req_max_years', '9', c.y9)) as r(f, v, k);
end $$;
revoke all on function public.fh_roles_facets(text[], text[], integer, text, text, boolean, text, integer, boolean, boolean, boolean, boolean, boolean, boolean, integer) from public, anon, authenticated, service_role;
grant execute on function public.fh_roles_facets(text[], text[], integer, text, text, boolean, text, integer, boolean, boolean, boolean, boolean, boolean, boolean, integer) to authenticated;

-- 3. Jobs for a signed-out visitor ---------------------------------------------------------------------------------------

drop function public.fh_public_roles(text[], text[], integer, text, text, integer, integer, boolean, text, integer, boolean, boolean);

create function public.fh_public_roles(
  p_families text[] default '{}', p_levels text[] default '{}', p_days integer default 60, p_query text default null,
  p_place text default null, p_limit integer default 50, p_offset integer default 0,
  p_hide_years boolean default null, p_visa text default null, p_min_salary integer default null,
  p_equity boolean default null, p_k401 boolean default null,
  p_hide_no_sponsor boolean default null, p_opt_cpt boolean default null, p_no_citizenship boolean default null,
  p_relocation boolean default null, p_max_years integer default null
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
revoke all on function public.fh_public_roles(text[], text[], integer, text, text, integer, integer, boolean, text, integer, boolean, boolean, boolean, boolean, boolean, boolean, integer) from public, anon, authenticated, service_role;
grant execute on function public.fh_public_roles(text[], text[], integer, text, text, integer, integer, boolean, text, integer, boolean, boolean, boolean, boolean, boolean, boolean, integer) to anon, authenticated;
