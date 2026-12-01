-- Foothold: the jobs worker's careers task finds a company's job board from the company's own site (fh-jobs
-- {"task":"careers"}, supabase/functions/fh-jobs/careers.ts and lib/careers-run.ts).
-- NOT APPLIED: written by data-scout for the lead to apply. It adds a column, widens the run-source check and adds one
-- claim function for the worker; it changes no row-level security, no grant on a table and no user data.
--
-- Why: board discovery only guesses board names from a company's slug, domain and name, and most companies checked
-- that way had no board found. A company whose board name differs from its name, or whose board is linked only from
-- its own site, is missed. The careers task reads the site's robots.txt, its home page and
-- at most one careers page, and takes the board name from the links there.
--
-- careers_checked_at: when the task last read the company's site. A company is read once, and again only after 30
-- days. The worker clears it when a board refused us (429), so a later call reads that company again.
--
-- fh_claim_careers(n): the next companies due, at most 25 a call: an https website, no board (ats is null), already
-- checked by guessing (ats_checked_at set; a company handed back by the ats task is left to it), not a row made from
-- an HN post (its website comes from a stranger's post, the same reason fh_claim_companies skips them), never read or
-- read more than 30 days ago; never-read first, then hiring ones, then by id. Stamps them in the same statement, so two
-- calls never take the same company.
--
-- A dry run ({"dry":true}) does not call this function and does not read careers_checked_at, so dry runs work before
-- this migration is applied.
--
-- Rollback: drop function public.fh_claim_careers(integer); drop index if exists public.fh_companies_careers;
--           alter table public.fh_companies drop column careers_checked_at; and the check without 'careers' (as in
--           20261122200000_foothold_posting_signals.sql), after deleting any fh_runs rows with source 'careers'.

alter table public.fh_companies add column if not exists careers_checked_at timestamptz;

create index if not exists fh_companies_careers on public.fh_companies (careers_checked_at) where ats is null;

alter table public.fh_runs drop constraint fh_runs_source_check;
alter table public.fh_runs add constraint fh_runs_source_check
  check (source in ('yc', 'hn', 'vc', 'ats', 'tag', 'roles', 'refresh', 'people', 'hn-companies', 'signals', 'signals-model', 'careers'));

create or replace function public.fh_claim_careers(n integer)
returns table (id bigint, name text, website text, domain text, slug text)
language sql security definer set search_path = '' as $$
  update public.fh_companies c
  set careers_checked_at = now()
  where c.id in (
    select x.id from public.fh_companies x
    where x.ats is null
      and x.ats_checked_at is not null
      and x.source <> 'hn'
      and x.website ~* '^https://'
      and (x.careers_checked_at is null or x.careers_checked_at < now() - interval '30 days')
    order by x.careers_checked_at nulls first, x.is_hiring desc, x.id
    limit least(greatest(n, 1), 25)
    for update skip locked
  )
  returning c.id, c.name, c.website, c.domain, c.slug;
$$;
revoke all on function public.fh_claim_careers(integer) from public, anon, authenticated;
grant execute on function public.fh_claim_careers(integer) to service_role;
