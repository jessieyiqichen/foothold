-- Foothold: one Experience filter on Jobs, part 1 of 2 (the list and its counts). NOT APPLIED: written on 2026-11-30
-- (experience-filter branch) for the lead to apply, then part 2 (20261201400100_foothold_experience_loosen.sql), then
-- the web deploy. These functions read the caller's own profile and serve signed-out visitors, so the files go to
-- `reviewer` first. Two files only to keep each under 400 lines; apply both, in order, in one go.
--
-- The user's decision (2026-11-30): Level (read from the title) and Experience (the most years a posting asks for)
-- become ONE multi-select Experience filter with five buckets, each with its count:
--   intern        Internship
--   new_grad      New grad, 0-2 years
--   years_3_5     3-5 years
--   years_6_plus  6+ years
--   not_stated    Not stated
-- How a posting gets its bucket (fh_experience_bucket): a title that says intern is Internship whatever the years; else
-- the years the posting states win (fh_posting_signals.years_min, required or preferred: 0-2, 3-5, 6+); with no years
-- stated the title decides (entry: New grad; senior: 3-5; management: 6+); neither: Not stated. Senior went to 3-5 on
-- the user's word (2026-11-30): of the senior titles that state years, 51% ask for 3-5 and 44% for 6+; of management
-- titles, 71% ask for 6+.
--
-- New parameter, appended last on fh_roles, fh_roles_facets, fh_public_roles (and in part 2 on fh_requirement_facets
-- and fh_roles_loosen): p_experience text[] default null. Null or empty = off; unknown ids are dropped and a list of
-- only unknown ids matches nothing (fh_experience_filter, like fh_roles_filter does for levels). It is NOT read from
-- the profile: the new web app maps the profile's levels to buckets itself and always sends the list, plus p_levels
-- '{}' so the title level no longer filters. The old app never sends p_experience, so for it nothing changes: every
-- old parameter keeps its name, position, default and meaning (p_levels, p_hide_years, p_max_years). Both apps work
-- during the switch. fh_roles_facets also returns a new facet 'experience' (the five counts, each ignoring the
-- Experience filter itself, as every facet ignores its own); the 'level' rows stay for the old app.
--
-- Computed, not stored. The bucket needs fh_postings.level and fh_posting_signals.years_min, two tables written by two
-- workers (fh-roles relabels titles, fh-signals reads years), so a stored column would need triggers on both or
-- changes in both workers and could go stale; computed it is always current. No index: each bucket is 2 to 31% of open
-- postings and every list is driven by the tags overlap and closed_at, so an index on the bucket would not be used.
-- Cost, timed on live data 2026-11-30 (warm, the profile with the most tags, 29,992 candidate postings): the join to
-- fh_posting_signals +25 ms, the bucket +6 ms. fh_experience_bucket must stay inlinable (language sql, immutable, no
-- SET clause): the same function with `set search_path = ''` is not inlined and took 290 ms against 77 ms. It names no
-- table and is only ever called from functions that set search_path '', so it resolves in pg_catalog; the Supabase
-- linter will still list it under "function search path mutable", which is expected.
--
-- Everything else is copied unchanged from the live definitions (checked against 20261129300100 on 2026-11-30):
-- security invoker (fh_roles, fh_roles_facets) or definer (fh_public_roles), search_path, plan_cache_mode, grants.
--
-- Rollback (before the web deploy, or after reverting it): drop the five new signatures (19, 16, 18, 16, 16 arguments),
-- run the `create function` and grant statements of fh_roles, fh_roles_facets and fh_public_roles from
-- 20261129300100_foothold_requirements_filters.sql, fh_requirement_facets from 20261129300200 and fh_roles_loosen from
-- 20261129300300, then drop fh_experience_bucket(text, integer) and fh_experience_filter(text[]). No data changes.

-- 0. The bucket, and the filter as a page sends it ---------------------------------------------------------------------

create function public.fh_experience_bucket(p_level text, p_years_min integer)
returns text
language sql immutable parallel safe
as $$
  select case
    when p_level = 'intern' then 'intern'
    when p_years_min is not null then
      case when p_years_min <= 2 then 'new_grad' when p_years_min <= 5 then 'years_3_5' else 'years_6_plus' end
    when p_level = 'entry' then 'new_grad'
    when p_level = 'senior' then 'years_3_5'
    when p_level = 'management' then 'years_6_plus'
    else 'not_stated'
  end
$$;
revoke all on function public.fh_experience_bucket(text, integer) from public, anon, authenticated, service_role;
grant execute on function public.fh_experience_bucket(text, integer) to authenticated;

create function public.fh_experience_filter(p_experience text[])
returns text[]
language sql immutable set search_path = ''
as $$
  select case
    when p_experience is null or coalesce(cardinality(p_experience), 0) = 0 then null
    else coalesce(
      nullif(array(select distinct x from unnest(p_experience[1:20]) as u(x)
                   where x = any (array['intern', 'new_grad', 'years_3_5', 'years_6_plus', 'not_stated'])), '{}'),
      array['(none)'])
  end
$$;
revoke all on function public.fh_experience_filter(text[]) from public, anon, authenticated, service_role;
grant execute on function public.fh_experience_filter(text[]) to authenticated;

-- 1. All roles (signed in) -------------------------------------------------------------------------------------------

drop function public.fh_roles(text[], text[], integer, text, text, text, integer, integer, boolean, text, integer, boolean, boolean, boolean, boolean, boolean, boolean, integer);

create function public.fh_roles(
  p_families text[] default null, p_levels text[] default null, p_days integer default 60, p_query text default null,
  p_place text default null, p_sort text default 'fit', p_limit integer default 50, p_offset integer default 0,
  p_hide_years boolean default null, p_visa text default null, p_min_salary integer default null,
  p_equity boolean default null, p_k401 boolean default null,
  p_hide_no_sponsor boolean default null, p_opt_cpt boolean default null, p_no_citizenship boolean default null,
  p_relocation boolean default null, p_max_years integer default null, p_experience text[] default null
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
revoke all on function public.fh_roles(text[], text[], integer, text, text, text, integer, integer, boolean, text, integer, boolean, boolean, boolean, boolean, boolean, boolean, integer, text[]) from public, anon, authenticated, service_role;
grant execute on function public.fh_roles(text[], text[], integer, text, text, text, integer, integer, boolean, text, integer, boolean, boolean, boolean, boolean, boolean, boolean, integer, text[]) to authenticated;

-- 2. The counts beside each option (signed in) -------------------------------------------------------------------------

drop function public.fh_roles_facets(text[], text[], integer, text, text, boolean, text, integer, boolean, boolean, boolean, boolean, boolean, boolean, integer);

create function public.fh_roles_facets(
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
  with base as materialized (
    select coalesce(p.company_id::text, 'name:' || lower(p.company_name)) as ck,
           coalesce(lower(btrim(p.title)), 'id:' || p.id::text) as tk,
           p.family, p.level, p.posted_at, p.source = 'hn' and p.posted_at is null as undated_hn,
           public.fh_experience_bucket(p.level, g.years_min) as exp,
           (cardinality(v_families) = 0 or p.family = any (v_families)) as fam_ok,
           (cardinality(v_levels) = 0 or p.level = any (v_levels)) as lvl_ok,
           (v_since is null or p.posted_at >= v_since or (p.posted_at is null and p.source = 'hn')) as day_ok,
           (v_experience is null or public.fh_experience_bucket(p.level, g.years_min) = any (v_experience)) as exp_ok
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
      and (not v_no_sponsor or g.sponsorship is distinct from 'no')
      and (not v_opt_cpt or g.opt_cpt is distinct from 'no')
      and (not v_no_citizenship or g.citizenship is distinct from 'yes')
      and (not v_relocation or g.relocation is distinct from 'no')
      and (v_max_years is null or (v_max_years >= 0 and not coalesce(g.years_required and g.years_min > v_max_years, false)))
  )
  select 'family'::text, b.family, count(distinct (b.ck, b.tk))
  from base b where b.lvl_ok and b.day_ok and b.exp_ok and b.family is not null group by b.family
  union all
  select 'level'::text, b.level, count(distinct (b.ck, b.tk))
  from base b where b.fam_ok and b.day_ok and b.exp_ok and b.level is not null group by b.level
  union all
  select 'experience'::text, b.exp, count(distinct (b.ck, b.tk))
  from base b where b.fam_ok and b.lvl_ok and b.day_ok group by b.exp
  union all
  select 'days'::text, d.v, count(distinct (b.ck, b.tk))
  from (values ('7', 7), ('30', 30), ('60', 60), ('any', null)) as d(v, days)
  join base b on b.fam_ok and b.lvl_ok and b.exp_ok
    and (d.days is null or b.undated_hn or b.posted_at >= now() - make_interval(days => d.days))
  group by d.v;
end $$;
revoke all on function public.fh_roles_facets(text[], text[], integer, text, text, boolean, text, integer, boolean, boolean, boolean, boolean, boolean, boolean, integer, text[]) from public, anon, authenticated, service_role;
grant execute on function public.fh_roles_facets(text[], text[], integer, text, text, boolean, text, integer, boolean, boolean, boolean, boolean, boolean, boolean, integer, text[]) to authenticated;

-- 3. Jobs for a signed-out visitor ---------------------------------------------------------------------------------------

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
