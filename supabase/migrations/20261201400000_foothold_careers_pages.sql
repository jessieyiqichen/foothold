-- Foothold: the jobs worker's careers task finds a company's job board from the company's own site (fh-jobs
-- {"task":"careers"}, supabase/functions/fh-jobs/careers.ts and lib/careers-run.ts).
-- NOT APPLIED: written by data-scout for the lead to apply. It adds a column, widens the run-source check and adds two
-- functions for the worker; it changes no row-level security, no grant on a table and no user data.
--
-- Why: board discovery only guesses board names from a company's slug, domain and name, and most companies checked
-- that way had no board found. A company whose board name differs from its name, or whose board is linked only from
-- its own site, is missed. The careers task reads the site's robots.txt, its home page and at most one careers page,
-- and takes the board name from the links there.
--
-- careers_checked_at: when the task last read the company's site. A company is read once, and again only after 30
-- days. A claimed company the worker did not finish (a 429, an error, the call's time ran out) is put back to the
-- stamp it had before.
--
-- fh_claim_careers(n): the next companies due, at most 10 a call (review, 2026-11-30: the time a call may take): an
-- https website, no board (ats is null), already checked by guessing (ats_checked_at set; a company handed back by the
-- ats task is left to it), not a row made from an HN post (its website comes from a stranger's post, the same reason
-- fh_claim_companies skips them), never read or read more than 30 days ago; never-read first, then hiring ones, then
-- by id. Stamps them in the same statement, so two calls never take the same company, and returns each one's previous
-- stamp.
--
-- fh_set_board_if_free(p_company, p_ats, p_slug): sets ats and ats_slug on one company only if no other company has
-- that board (same system, board name in any letter case), under a transaction lock on the board, so two companies
-- in one batch (or two calls at once) can never both take it (review, 2026-11-30, reproduced). The careers task calls
-- it before writing any role and writes nothing when it answers false. No unique index is added: live data already
-- holds boards shared by several companies, left by the guessing task (ats task); that is a separate problem.
--
-- A dry run ({"dry":true}) calls neither function and does not read careers_checked_at, so dry runs work before this
-- migration is applied.
--
-- Rollback order: roll back 20261201400100_foothold_board_search.sql FIRST if it was applied (its claim reads
-- careers_checked_at and its run-source check lists 'careers'), then this file.
-- Rollback: drop function public.fh_claim_careers(integer); drop function public.fh_set_board_if_free(bigint, text, text);
--           drop index if exists public.fh_companies_careers; alter table public.fh_companies drop column careers_checked_at;
--           and the check without 'careers' (as in 20261122200000_foothold_posting_signals.sql), after deleting any
--           fh_runs rows with source 'careers'.

alter table public.fh_companies add column if not exists careers_checked_at timestamptz;

create index if not exists fh_companies_careers on public.fh_companies (careers_checked_at) where ats is null;

alter table public.fh_runs drop constraint fh_runs_source_check;
alter table public.fh_runs add constraint fh_runs_source_check
  check (source in ('yc', 'hn', 'vc', 'ats', 'tag', 'roles', 'refresh', 'people', 'hn-companies', 'signals', 'signals-model', 'careers'));

-- Its return type changed while it was a draft; dropping first lets the file apply over a trial run of the draft.
drop function if exists public.fh_claim_careers(integer);

create or replace function public.fh_claim_careers(n integer)
returns table (id bigint, name text, website text, domain text, slug text, previous timestamptz)
language sql security definer set search_path = '' as $$
  with due as (
    select x.id, x.careers_checked_at as previous from public.fh_companies x
    where x.ats is null
      and x.ats_checked_at is not null
      and x.source <> 'hn'
      and x.website ~* '^https://'
      and (x.careers_checked_at is null or x.careers_checked_at < now() - interval '30 days')
    order by x.careers_checked_at nulls first, x.is_hiring desc, x.id
    limit least(greatest(n, 1), 10)
    for update skip locked
  )
  update public.fh_companies c
  set careers_checked_at = now()
  from due
  where c.id = due.id
  returning c.id, c.name, c.website, c.domain, c.slug, due.previous;
$$;
revoke all on function public.fh_claim_careers(integer) from public, anon, authenticated;
grant execute on function public.fh_claim_careers(integer) to service_role;

create or replace function public.fh_set_board_if_free(p_company bigint, p_ats text, p_slug text)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_company is null or p_ats is null or p_slug is null then
    return false;
  end if;
  -- Held until the calling transaction ends: a second call for the same board waits, then sees this one's update.
  perform pg_advisory_xact_lock(hashtext(p_ats || ':' || lower(p_slug)));
  if exists (
    select 1 from public.fh_companies o
    where o.id <> p_company and o.ats = p_ats and lower(o.ats_slug) = lower(p_slug)
  ) then
    return false;
  end if;
  update public.fh_companies set ats = p_ats, ats_slug = p_slug where id = p_company and ats is null;
  return found;
end;
$$;
revoke all on function public.fh_set_board_if_free(bigint, text, text) from public, anon, authenticated;
grant execute on function public.fh_set_board_if_free(bigint, text, text) to service_role;
