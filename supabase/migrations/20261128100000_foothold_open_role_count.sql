-- Foothold: one count of a company's open roles, the same on every page (user, 2026-11-28: "统一口径"). Until now the
-- Companies list counted every open posting of the last 60 days (a title posted in two places counted twice), the
-- company page listed up to 30 titles of the last 180 days ("More roles at Figma (29)"), and its facts and the Today and
-- Saved cards said "roles posted, last 60 days" but signed in counted only the roles matching the person (Figma 10).
-- Now every one of them reads, with "last posted" the newest of the same roles:
--   an open role posted in the last 60 days (a Hacker News post with no date counts), one per title.
-- Figma 68, Illumio 55 on 2026-11-28. Same signatures and columns, so each function is replaced in place and keeps its
-- grants (re-issued below as before):
--   fh_open_role_count, fh_open_role_newest (new): the count and the newest posting date, by company id. Security
--     invoker: fh_company, fh_today and fh_saved (invoker, signed in) and fh_public_company (definer, runs as the
--     owner) call them; granted to authenticated only.
--   fh_companies_list: open_roles is that count.
--   fh_today, fh_saved: recent_roles and last_posted_at are those; their order still follows the person's fit.
--   fh_company, fh_public_company: recent_roles and last_posted_at are those, and the roles listed are open and of the last 60 days
--     (the asked role always), up to 200 instead of 30 (123 companies had more than 30 that day, the most 192), so the
--     page lists every role it counts.
-- fh_company_fit is unchanged: its recent_roles and last_posted_at still count the person's matching roles, for ranking.
-- Known edges (review, 2026-11-28): an asked role older than 60 days is listed but not counted, so a page can list one
-- more than it counts; a company with more than 200 titles would list fewer than it counts (none that day).
-- Reviewed 2026-11-28 (Today, Saved and "last posted" added after it); applied 2026-11-28 on the user's word (log.md).

create function public.fh_open_role_count(p_company bigint)
returns integer
language sql stable security invoker set search_path = '' as $$
  select count(distinct coalesce(lower(btrim(p.title)), 'id:' || p.id::text))::integer
  from public.fh_postings p
  where p.company_id = p_company
    and p.closed_at is null
    and (p.posted_at >= now() - interval '60 days' or (p.posted_at is null and p.source = 'hn'));
$$;

create function public.fh_open_role_newest(p_company bigint)
returns timestamptz
language sql stable security invoker set search_path = '' as $$
  select max(p.posted_at)
  from public.fh_postings p
  where p.company_id = p_company
    and p.closed_at is null
    and (p.posted_at >= now() - interval '60 days' or (p.posted_at is null and p.source = 'hn'));
$$;

-- 1. The Companies list

create or replace function public.fh_companies_list(
  p_query text default null, p_stages text[] default '{}', p_lists text[] default '{}', p_hiring boolean default true,
  p_sort text default 'recent', p_limit integer default 50, p_offset integer default 0
)
returns table (
  company_id bigint, name text, one_liner text, stage text, batch text, investors text[], open_roles integer,
  last_posted_at timestamptz, score numeric, total bigint
)
language plpgsql stable security definer
set search_path = ''
set plan_cache_mode = 'force_custom_plan'
as $$
#variable_conflict use_column
declare
  v_query text := nullif(left(btrim(coalesce(p_query, ''), E' \t\r\n'), 100), '');
  v_pattern text;
  v_fit boolean := p_sort = 'fit' and coalesce((select auth.jwt()) ->> 'sub', '') <> '';
  v_stages text[] := (coalesce(p_stages, '{}'))[1:20];
  v_yc boolean := 'yc' = any ((coalesce(p_lists, '{}'))[1:20]);
  v_lists text[] := array(select l from unnest((coalesce(p_lists, '{}'))[1:20]) as l where l <> 'yc');
begin
  v_pattern := case when v_query is null then null
    else '%' || replace(replace(replace(v_query, '\', '\\'), '%', '\%'), '_', '\_') || '%' end;

  return query
  with hiring as (
    select p.company_id, count(distinct coalesce(lower(btrim(p.title)), 'id:' || p.id::text))::integer as n, max(p.posted_at) as newest
    from public.fh_postings p
    where p.company_id is not null and p.closed_at is null
      and (p.posted_at >= now() - interval '60 days' or (p.posted_at is null and p.source = 'hn'))
    group by p.company_id
  ),
  fit as (
    select f.company_id, f.score from public.fh_company_fit(60, null) f where v_fit
  ),
  matched as (
    select c.id, c.name, c.one_liner, c.stage, c.batch, c.lists, coalesce(h.n, 0) as n, h.newest, fi.score
    from public.fh_companies c
    left join hiring h on h.company_id = c.id
    left join fit fi on fi.company_id = c.id
    where (not coalesce(p_hiring, true) or h.n > 0)
      and (v_pattern is null or c.name ilike v_pattern escape '\' or c.one_liner ilike v_pattern escape '\')
      and (cardinality(v_stages) = 0 or c.stage = any (v_stages))
      and ((cardinality(v_lists) = 0 and not v_yc) or c.lists && v_lists or (v_yc and c.batch is not null))
  )
  select m.id, m.name, m.one_liner, m.stage, m.batch, m.lists, m.n, m.newest, m.score, count(*) over ()
  from matched m
  order by
    (case when v_fit then m.score end) desc nulls last,
    (case when p_sort = 'roles' then m.n end) desc nulls last,
    m.newest desc nulls last, m.id
  limit least(greatest(coalesce(p_limit, 50), 1), 100)
  offset least(greatest(coalesce(p_offset, 0), 0), 10000);
end $$;

-- 2. One company's page (signed in)

create or replace function public.fh_company(p_company bigint default null, p_role bigint default null)
returns table (
  company_id bigint, name text, one_liner text, website text, team_size integer, batch text, stage text,
  investors text[], last_posted_at timestamptz, recent_roles integer, shared text[], score numeric, roles jsonb,
  best_role bigint, person jsonb, decision text, decided_at timestamptz, founders_url text
)
language sql stable security invoker set search_path = '' as $$
  with me as (
    select ((select auth.jwt()) ->> 'sub') as user_id
  ),
  target as (
    select coalesce(p_company, (select p.company_id from public.fh_postings p where p.id = p_role)) as id
  ),
  fit as (
    select f.* from public.fh_company_fit(60, array[(select t.id from target t)]) f
  ),
  best as (
    select nullif((select f.roles -> 0 ->> 'id' from fit f), '')::bigint as id
  ),
  my_tags as (
    select coalesce((select f.tags from public.fh_profiles f where f.user_id = (select m.user_id from me m)), '{}') as tags
  ),
  open_roles as (
    select p.id, p.title, p.url, p.posted_at, p.family, p.level,
           array(select t.tag from unnest(p.tags) as t(tag) where t.tag = any (mt.tags) order by t.tag) as shared,
           coalesce(g.years_required and g.years_min >= 3, false) as needs_years,
           coalesce(lower(btrim(p.title)), 'id:' || p.id::text) as title_key
    from public.fh_postings p
    cross join my_tags mt
    left join public.fh_posting_signals g on g.posting_id = p.id
    where p.company_id = (select t.id from target t)
      and p.closed_at is null
      and (p.posted_at >= now() - interval '60 days' or (p.posted_at is null and p.source = 'hn') or p.id = p_role)
  ),
  one_per_title as (
    select distinct on (o.title_key) o.*
    from open_roles o
    order by o.title_key, (o.id = p_role) desc, (o.id = (select b.id from best b)) desc, o.needs_years,
             cardinality(o.shared) desc, o.posted_at desc nulls last, o.id
  ),
  shown as (
    select o.* from one_per_title o
    order by (o.id = p_role) desc, (o.id = (select b.id from best b)) desc, o.needs_years,
             cardinality(o.shared) desc, o.posted_at desc nulls last, o.id
    limit 200
  )
  select c.id, c.name, c.one_liner, c.website, c.team_size, c.batch, c.stage, c.lists,
         public.fh_open_role_newest(c.id), public.fh_open_role_count(c.id), coalesce(f.shared, '{}'), coalesce(f.score, 0),
         coalesce((
           select jsonb_agg(jsonb_build_object(
                    'id', s.id, 'title', s.title, 'url', s.url, 'posted_at', s.posted_at,
                    'family', s.family, 'level', s.level, 'shared', to_jsonb(s.shared), 'needs_years', s.needs_years,
                    'signals', public.fh_signals_json(g, false)
                  ) order by (s.id = (select b.id from best b)) desc, s.needs_years, cardinality(s.shared) desc, s.posted_at desc nulls last, s.id)
           from shown s
           left join public.fh_posting_signals g on g.posting_id = s.id), '[]'::jsonb),
         (select b.id from best b),
         public.fh_company_person(c.id), d.decision, d.decided_at, public.fh_founders_url(c.source, c.source_url, c.slug)
  from public.fh_companies c
  left join fit f on f.company_id = c.id
  left join public.fh_decisions d on d.company_id = c.id and d.user_id = (select m.user_id from me m)
  where c.id = (select t.id from target t);
$$;

-- 3. One company's page for a signed-out visitor

create or replace function public.fh_public_company(p_company bigint default null, p_role bigint default null)
returns table (
  company_id bigint, name text, one_liner text, website text, team_size integer, batch text, stage text,
  investors text[], last_posted_at timestamptz, recent_roles integer, roles jsonb, founders_url text
)
language sql stable security definer set search_path = '' as $$
  with target as (
    select coalesce(p_company, (select p.company_id from public.fh_postings p where p.id = p_role)) as id
  ),
  open_roles as (
    select p.id, p.title, p.url, p.posted_at, p.family, p.level,
           coalesce(g.years_required and g.years_min >= 3, false) as needs_years,
           coalesce(lower(btrim(p.title)), 'id:' || p.id::text) as title_key
    from public.fh_postings p
    left join public.fh_posting_signals g on g.posting_id = p.id
    where p.company_id = (select t.id from target t)
      and p.closed_at is null
      and (p.posted_at >= now() - interval '60 days' or (p.posted_at is null and p.source = 'hn') or p.id = p_role)
  ),
  one_per_title as (
    select distinct on (o.title_key) o.*
    from open_roles o
    order by o.title_key, (o.id = p_role) desc, o.needs_years, o.posted_at desc nulls last, o.id
  ),
  shown as (
    select o.* from one_per_title o
    order by (o.id = p_role) desc, o.needs_years, o.posted_at desc nulls last, o.id
    limit 200
  )
  select c.id, c.name, c.one_liner, c.website, c.team_size, c.batch, c.stage, c.lists,
         public.fh_open_role_newest(c.id),
         public.fh_open_role_count(c.id),
         coalesce((
           select jsonb_agg(jsonb_build_object(
                    'id', s.id, 'title', regexp_replace(s.title, '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '', 'g'),
                    'url', s.url, 'posted_at', s.posted_at, 'family', s.family, 'level', s.level, 'shared', '[]'::jsonb,
                    'needs_years', s.needs_years, 'signals', public.fh_signals_json(g, true)
                  ) order by (s.id = p_role) desc, s.needs_years, s.posted_at desc nulls last, s.id)
           from shown s
           left join public.fh_posting_signals g on g.posting_id = s.id), '[]'::jsonb),
         public.fh_founders_url(c.source, c.source_url, c.slug)
  from public.fh_companies c
  where c.id = (select t.id from target t);
$$;

-- 4. Today

create or replace function public.fh_today(p_limit integer default 5)
returns table (
  company_id bigint, name text, one_liner text, website text, team_size integer, batch text, stage text,
  investors text[], last_posted_at timestamptz, recent_roles integer, shared text[], score numeric, roles jsonb,
  person jsonb, founders_url text
)
language sql stable security invoker set search_path = '' as $$
  select c.id, c.name, c.one_liner, c.website, c.team_size, c.batch, c.stage, c.lists,
         public.fh_open_role_newest(c.id), public.fh_open_role_count(c.id), f.shared, f.score, f.roles,
         public.fh_company_person(c.id), public.fh_founders_url(c.source, c.source_url, c.slug)
  from public.fh_company_fit(60, null) f
  join public.fh_companies c on c.id = f.company_id
  where not exists (
    select 1 from public.fh_decisions d
    where d.company_id = c.id and d.user_id = ((select auth.jwt()) ->> 'sub')
  )
  order by f.score desc, f.last_posted_at desc nulls last, c.id
  limit least(greatest(coalesce(p_limit, 5), 1), 50);
$$;

-- 5. Saved

create or replace function public.fh_saved()
returns table (
  company_id bigint, name text, one_liner text, website text, team_size integer, batch text, stage text,
  investors text[], last_posted_at timestamptz, recent_roles integer, shared text[], score numeric, roles jsonb,
  person jsonb, decision text, decided_at timestamptz, founders_url text
)
language sql stable security invoker set search_path = '' as $$
  with mine as (
    select d.company_id, d.decision, d.decided_at
    from public.fh_decisions d
    where d.user_id = ((select auth.jwt()) ->> 'sub') and d.decision in ('saved', 'reached_out')
  )
  select c.id, c.name, c.one_liner, c.website, c.team_size, c.batch, c.stage, c.lists,
         public.fh_open_role_newest(c.id), public.fh_open_role_count(c.id), coalesce(f.shared, '{}'), coalesce(f.score, 0), coalesce(f.roles, '[]'::jsonb),
         public.fh_company_person(c.id), m.decision, m.decided_at, public.fh_founders_url(c.source, c.source_url, c.slug)
  from mine m
  join public.fh_companies c on c.id = m.company_id
  left join public.fh_company_fit(60, array(select mi.company_id from mine mi)) f on f.company_id = c.id
  order by m.decided_at desc, c.id;
$$;

revoke all on function public.fh_open_role_count(bigint) from public, anon, authenticated, service_role;
grant execute on function public.fh_open_role_count(bigint) to authenticated;
revoke all on function public.fh_open_role_newest(bigint) from public, anon, authenticated, service_role;
grant execute on function public.fh_open_role_newest(bigint) to authenticated;
revoke all on function public.fh_today(integer) from public, anon, authenticated, service_role;
grant execute on function public.fh_today(integer) to authenticated;
revoke all on function public.fh_saved() from public, anon, authenticated, service_role;
grant execute on function public.fh_saved() to authenticated;
revoke all on function public.fh_companies_list(text, text[], text[], boolean, text, integer, integer) from public, anon, authenticated, service_role;
grant execute on function public.fh_companies_list(text, text[], text[], boolean, text, integer, integer) to anon, authenticated;
revoke all on function public.fh_company(bigint, bigint) from public, anon, authenticated, service_role;
grant execute on function public.fh_company(bigint, bigint) to authenticated;
revoke all on function public.fh_public_company(bigint, bigint) from public, anon, authenticated, service_role;
grant execute on function public.fh_public_company(bigint, bigint) to anon, authenticated;
