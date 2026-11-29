-- Foothold: alumni to write to (user, 2026-11-29, designed one question at a time). When a person starts their first
-- message to a company, the server searches the web (Brave Search API) for LinkedIn profiles at that company that name
-- one of their schools; when there are none, people on the team the role belongs to. Foothold never opens LinkedIn
-- itself, and nothing found is stored: the names and links go back to the page and stay there while it is open.
--
-- 1. fh_profiles.schools: the schools the person set themself, when they change the list read from their resume. Null:
--    read them from the resume. Up to 6 names of 2 to 120 characters. The row's policies (each person reads and writes
--    only their own row) and the table's grants (authenticated only) already cover a new column.
-- 2. fh_alumni_runs and fh_take_alumni_run: searches cost money (Brave bills per request, the user pays), so each one
--    is taken like a draft try (20261116200000_foothold_drafts.sql): per person and for everyone together per UTC day,
--    under the same advisory-lock order, only through the function, and only by a person with a profile.
-- Reviewed 2026-11-29 (fixes after it: everyone's limit 30 -> 15 companies, fh_schools_ok not anon's). Rolled-back
-- trials: the owner sets schools and other columns (the check runs as them), '' and 7 schools are refused, the 11th run
-- of a person and the 16th of everyone are refused, a direct insert into fh_alumni_runs is refused, anon is refused.
-- Applied 2026-11-29 on the user's word (log.md).

-- A check may not hold a subquery, so the per-name rule lives in an immutable function (pure, reads no table).
create function public.fh_schools_ok(p_schools text[]) returns boolean
language sql immutable set search_path = '' as $$
  select p_schools is null or (
    cardinality(p_schools) between 1 and 6
    and array_position(p_schools, null) is null
    and (select bool_and(char_length(s) between 2 and 120) from unnest(p_schools) as s)
  );
$$;
-- Not anon's (review, 2026-11-29); authenticated keeps EXECUTE, because a CHECK runs its function as the role writing
-- the row, and every write to fh_profiles is that person's own.
revoke all on function public.fh_schools_ok(text[]) from public, anon, service_role;
grant execute on function public.fh_schools_ok(text[]) to authenticated;

alter table public.fh_profiles
  add column schools text[] check (public.fh_schools_ok(schools));

create table public.fh_alumni_runs (
  user_id text not null default (auth.jwt() ->> 'sub'),
  company_id bigint references public.fh_companies (id) on delete set null,
  at timestamptz not null default now()
);
create index fh_alumni_runs_user_at_idx on public.fh_alumni_runs (user_id, at);
create index fh_alumni_runs_at_idx on public.fh_alumni_runs (at);

alter table public.fh_alumni_runs enable row level security;
create policy "Read own alumni runs" on public.fh_alumni_runs for select to authenticated
  using (((select auth.jwt()) ->> 'sub') = user_id);
-- No insert, update or delete policy or grant: runs are taken only through fh_take_alumni_run.
revoke all on table public.fh_alumni_runs from anon, authenticated, public, service_role;
grant select on table public.fh_alumni_runs to authenticated;

-- Takes one of today's alumni searches for the signed-in person, or refuses. One run is one company: the alumni
-- search and, when it finds nobody, the team search (at most two Brave requests).
create function public.fh_take_alumni_run(p_company bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  -- Companies a person may search per UTC day; apps/web/src/lib/alumni/copy.ts says the same on the profile
  c_per_person constant integer := 10;
  -- Companies for everyone together per UTC day: at most two requests each, so 30 requests a day, about 900 a month,
  -- inside Brave's monthly credit of about 1,000 requests (2026-11-29; review: 30 companies would have been ~1,800)
  c_everyone constant integer := 15;
  c_keep constant interval := interval '2 days';
  v_user text := (select auth.jwt()) ->> 'sub';
  v_day timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc';
begin
  if v_user is null or v_user = '' then
    return false;
  end if;
  if not exists (select 1 from public.fh_profiles p where p.user_id = v_user) then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('fh_alumni_runs:' || v_user, 0));
  delete from public.fh_alumni_runs r where r.user_id = v_user and r.at < now() - c_keep;
  if (select count(*) from public.fh_alumni_runs r where r.user_id = v_user and r.at >= v_day) >= c_per_person then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('fh_alumni_runs:everyone', 0));
  if (select count(*) from public.fh_alumni_runs r where r.at >= v_day) >= c_everyone then
    return false;
  end if;
  insert into public.fh_alumni_runs (user_id, company_id) values (v_user, p_company);
  return true;
end $$;
revoke all on function public.fh_take_alumni_run(bigint) from public, anon, authenticated, service_role;
grant execute on function public.fh_take_alumni_run(bigint) to authenticated;
