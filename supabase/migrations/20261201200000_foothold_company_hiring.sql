-- Foothold: Companies reads each company's open-role count from a small table kept by a schedule, instead of counting
-- them over the last 60 days of postings on every request (speed work, user 2026-11-30: "第2项也今晚做").
-- NOT APPLIED: written by the ci-baseline session for the lead to apply after `reviewer`.
--
-- Why: fh_companies_list counted distinct titles per company over every open posting of the last 60 days on each
-- call (about 18,000 rows, 3,500 heap pages, roughly 27 MB; its sort spilled 1.9 MB to disk). Warm that took about
-- 125 ms; on a cold database it read those pages from disk, and the first fit-ordered call took 3.9 s (lead,
-- 2026-11-30). The table below holds the same numbers for the about 1,330 hiring companies.
--
-- Same answers: fh_refresh_company_hiring() runs exactly the query the list ran (same filter, same distinct-title count,
-- same newest date). The list's results equal the old ones as of the last refresh. A schedule refreshes it every
-- 2 minutes, so a newly posted or closed role shows in the counts within 2 minutes, and the 60-day window slides at
-- most 2 minutes late. The refresh rewrites the table in one statement each for deletes and upserts, so a reader sees
-- either the old or the new counts, never a mix.
--
-- Not changed: fh_company_fit (Today, the company page and Jobs share it). Its `count(*) from fh_postings` is an
-- index-only scan that fetched 19,692 heap rows only because the visibility map was out of date; a VACUUM (ANALYZE)
-- of fh_postings fixes that without changing any score (see the hand-back).
--
-- Rollback, in this order (the list must stop reading the table before the table goes, or Companies errors):
--   1. re-run only the `create or replace function public.fh_companies_list(...)` statement from
--      20261128100000_foothold_open_role_count.sql (not the whole file: its other functions have no `or replace`);
--      `create or replace` keeps the grants;
--   2. select cron.unschedule('fh-company-hiring-refresh');
--   3. drop function public.fh_refresh_company_hiring();
--   4. drop table public.fh_company_hiring;
--
-- After applying, check the schedule runs (pg_cron does not say when a job stops):
--   select status, return_message, start_time from cron.job_run_details
--   where jobid = (select jobid from cron.job where jobname = 'fh-company-hiring-refresh') order by start_time desc limit 5;

-- 1. The table ------------------------------------------------------------------------------------------------------

create table public.fh_company_hiring (
  company_id bigint primary key references public.fh_companies (id) on delete cascade,
  open_roles integer not null check (open_roles > 0),
  newest timestamptz
);

-- Read only by fh_companies_list (security definer) and written only by the refresh (both run as the owner): no role
-- reads or writes it directly, the server key included (review, 2026-12-01).
alter table public.fh_company_hiring enable row level security;
revoke all on table public.fh_company_hiring from public, anon, authenticated, service_role;

-- 2. The refresh: the list's former count, kept --------------------------------------------------------------------

create or replace function public.fh_refresh_company_hiring()
returns integer language sql security definer set search_path = '' as $$
  with counts as (
    select p.company_id, count(distinct coalesce(lower(btrim(p.title)), 'id:' || p.id::text))::integer as n, max(p.posted_at) as newest
    from public.fh_postings p
    where p.company_id is not null and p.closed_at is null
      and (p.posted_at >= now() - interval '60 days' or (p.posted_at is null and p.source = 'hn'))
    group by p.company_id
  ),
  gone as (
    delete from public.fh_company_hiring h
    where not exists (select 1 from counts k where k.company_id = h.company_id)
    returning 1
  ),
  put as (
    insert into public.fh_company_hiring as h (company_id, open_roles, newest)
    select k.company_id, k.n, k.newest from counts k
    on conflict (company_id) do update set open_roles = excluded.open_roles, newest = excluded.newest
    where h.open_roles is distinct from excluded.open_roles or h.newest is distinct from excluded.newest
    returning 1
  )
  select (select count(*) from counts)::integer;
$$;
revoke all on function public.fh_refresh_company_hiring() from public, anon, authenticated;
grant execute on function public.fh_refresh_company_hiring() to service_role;

-- Filled once now, so the list is right from the moment it reads the table
select public.fh_refresh_company_hiring();

-- 3. The schedule ---------------------------------------------------------------------------------------------------

select cron.schedule('fh-company-hiring-refresh', '*/2 * * * *', $cron$ select public.fh_refresh_company_hiring(); $cron$);

-- 4. The list reads the table ---------------------------------------------------------------------------------------
-- The same function as in 20261128100000_foothold_open_role_count.sql, with `hiring` read from fh_company_hiring.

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
    select h.company_id, h.open_roles as n, h.newest from public.fh_company_hiring h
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

revoke all on function public.fh_companies_list(text, text[], text[], boolean, text, integer, integer) from public, anon, authenticated, service_role;
grant execute on function public.fh_companies_list(text, text[], text[], boolean, text, integer, integer) to anon, authenticated;
