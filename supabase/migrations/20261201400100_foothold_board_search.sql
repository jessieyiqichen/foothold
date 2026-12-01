-- Foothold: the jobs worker's search task finds a company's job board by one web search (Brave), without visiting the
-- company's site (fh-jobs {"task":"search"}, supabase/functions/fh-jobs/search.ts and lib/search-run.ts).
-- NOT APPLIED: written by data-scout for the lead to apply after 20261201400000_foothold_careers_pages.sql, which it
-- builds on (careers_checked_at, fh_set_board_if_free). It adds a column, one table only its function writes, widens
-- the run-source check and adds two functions for the worker; no row-level security on an existing table, no grant on
-- a table and no user data change.
--
-- search_checked_at: when the company was last searched for. A company is searched once, and again after 60 days. A
-- claimed company the worker did not finish (budget spent, search failed, an error, time ran out) is put back to the
-- stamp it had before.
--
-- fh_search_runs and fh_take_search(p_company): the search budget, counted in the database so no number of calls can
-- go past it, the way fh_take_alumni_run counts the web app's alumni searches. At most 150 searches a UTC day for all
-- calls together (lead, 2026-11-30), and none within a second of another (Brave's one request a second). Dry runs
-- spend searches too: they are real requests. Rows are kept 3 days. Answers 'ok', 'daily budget' or 'too soon'.
--   Cost: the alumni migrations record Brave's monthly credit as about 1,000 requests and plan about 900 a month for
--   alumni. 150 a day is about 4,500 a month. If this task uses the same Brave subscription, lower c_per_day or give
--   it its own key before scheduling it.
--
-- fh_claim_search(n): the next companies due, at most 10 a call: no board (ats is null), checked by guessing, and
-- either read by the careers task (careers_checked_at set, still no board) or with no https website the careers task
-- could read; not a row made from an HN post (fh_claim_companies' reason); never searched or searched more than 60
-- days ago; never-searched first, then hiring ones, then by id. Stamps them in the same statement and returns each
-- one's previous stamp.
--
-- Rollback order: roll back this file BEFORE 20261201400000_foothold_careers_pages.sql (this one builds on it).
-- Rollback: drop function public.fh_claim_search(integer); drop function public.fh_take_search(bigint);
--           drop table public.fh_search_runs; alter table public.fh_companies drop column search_checked_at; and the
--           check without 'search' (as in 20261201400000_foothold_careers_pages.sql), after deleting any fh_runs rows
--           with source 'search'.

alter table public.fh_companies add column if not exists search_checked_at timestamptz;

create table if not exists public.fh_search_runs (
  id bigint generated always as identity primary key,
  company_id bigint references public.fh_companies (id) on delete set null,
  at timestamptz not null default now()
);
create index if not exists fh_search_runs_at_idx on public.fh_search_runs (at);
alter table public.fh_search_runs enable row level security;
-- No policy and no grant: rows are written only through fh_take_search.
revoke all on table public.fh_search_runs from anon, authenticated, public, service_role;

alter table public.fh_runs drop constraint fh_runs_source_check;
alter table public.fh_runs add constraint fh_runs_source_check
  check (source in ('yc', 'hn', 'vc', 'ats', 'tag', 'roles', 'refresh', 'people', 'hn-companies', 'signals', 'signals-model', 'careers', 'search'));

create or replace function public.fh_take_search(p_company bigint) returns text
language plpgsql security definer set search_path = '' as $$
declare
  -- Searches for everyone together per UTC day (see the cost note above)
  c_per_day constant integer := 150;
  -- Brave allows one request a second
  c_gap constant interval := interval '1 second';
  c_keep constant interval := interval '3 days';
  v_day timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc';
begin
  perform pg_advisory_xact_lock(hashtextextended('fh_search_runs:everyone', 0));
  delete from public.fh_search_runs r where r.at < now() - c_keep;
  if (select count(*) from public.fh_search_runs r where r.at >= v_day) >= c_per_day then
    return 'daily budget';
  end if;
  -- clock_timestamp(), not now(): a second call that waited on the lock must see the time it really runs at
  if exists (select 1 from public.fh_search_runs r where r.at > clock_timestamp() - c_gap) then
    return 'too soon';
  end if;
  insert into public.fh_search_runs (company_id, at) values (p_company, clock_timestamp());
  return 'ok';
end $$;
revoke all on function public.fh_take_search(bigint) from public, anon, authenticated;
grant execute on function public.fh_take_search(bigint) to service_role;

create or replace function public.fh_claim_search(n integer)
returns table (id bigint, name text, website text, domain text, slug text, previous timestamptz)
language sql security definer set search_path = '' as $$
  with due as (
    select x.id, x.search_checked_at as previous from public.fh_companies x
    where x.ats is null
      and x.ats_checked_at is not null
      and x.source <> 'hn'
      and (x.careers_checked_at is not null or x.website is null or x.website !~* '^https://')
      and (x.search_checked_at is null or x.search_checked_at < now() - interval '60 days')
    order by x.search_checked_at nulls first, x.is_hiring desc, x.id
    limit least(greatest(n, 1), 10)
    for update skip locked
  )
  update public.fh_companies c
  set search_checked_at = now()
  from due
  where c.id = due.id
  returning c.id, c.name, c.website, c.domain, c.slug, due.previous;
$$;
revoke all on function public.fh_claim_search(integer) from public, anon, authenticated;
grant execute on function public.fh_claim_search(integer) to service_role;
