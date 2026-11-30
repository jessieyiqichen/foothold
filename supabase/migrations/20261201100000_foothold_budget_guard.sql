-- Foothold: new accounts cannot use up everyone's daily drafts or alumni searches (security review, 2026-11-30; user,
-- 2026-12-01: "风险中高的能修就修一下吧"). NOT APPLIED: written by the web session for the lead to apply after
-- `reviewer`. It replaces two functions with the same signatures and grants; no table, policy or grant changes.
--
-- The gap: fh_take_draft_run and fh_take_alumni_run are callable by any signed-in person, and Clerk sign-up is open,
-- so 2 fresh accounts could take all 15 alumni searches of the day and 20 all 200 drafts. Nothing is billed past the
-- caps, but nobody else could use either feature that day.
--
-- The fix (option A of the review, with a reserve): an account is new for the first 24 hours of its profile
-- (fh_profiles.created_at; a profile is needed for either, and deleting and adding the resume again only makes it new
-- again). A new account gets fewer tries a day, and all new accounts together may use only part of the day's total,
-- so accounts older than a day always keep the rest:
--
--                     per person   first day   everyone   new accounts together   kept for older accounts
--   drafts                 10           4          200              150                       50
--   alumni searches        10           2           15               10                        5
--
-- Why these numbers: today's fair visitors are all new accounts; 4 drafts lets one write a first message, try another
-- angle and a follow-up; 2 searches show the alumni feature twice. Using up the new accounts' share now takes 38
-- accounts for drafts and 5 for alumni, and it never touches the 50 drafts and 5 searches held for older accounts
-- (the user's own demo among them). apps/web/src/lib/connector/constants.ts and apps/web/src/lib/alumni/copy.ts state
-- the same per-person numbers on the page; change both together.
--
-- Counting: each check runs under the same advisory locks as before, in the same order (the person's, then the fixed
-- one for everyone), and the new-accounts count is taken under the everyone lock, so concurrent calls cannot both pass
-- it. "New" is read at the moment of the call: an account that turns a day old moves to the older accounts' side.

-- 1. Drafts (and follow-ups, which take the same tries) ------------------------------------------------------------------
-- Copied from 20261116200000_foothold_drafts.sql, with c_first_day, c_new_accounts and the two new checks added.
create or replace function public.fh_take_draft_run(p_company bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  -- Tries per person per UTC day; apps/web/src/lib/connector/constants.ts says the same number on the page
  c_per_person constant integer := 10;
  -- Tries on an account's first day (DAILY_DRAFT_LIMIT and FIRST_DAY_DRAFT_LIMIT on the page)
  c_first_day constant integer := 4;
  -- Tries for everyone together per UTC day (lead's call, 2026-11-16), a ceiling on the shared model quota
  c_everyone constant integer := 200;
  -- Of those, what accounts in their first day may use together; the rest is kept for older accounts
  c_new_accounts constant integer := 150;
  c_new_for constant interval := interval '24 hours';
  c_keep constant interval := interval '2 days';
  v_user text := (select auth.jwt()) ->> 'sub';
  v_day timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc';
  v_new boolean;
begin
  if v_user is null or v_user = '' then
    return false;
  end if;
  select p.created_at > now() - c_new_for into v_new from public.fh_profiles p where p.user_id = v_user;
  if v_new is null then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('fh_draft_runs:' || v_user, 0));
  delete from public.fh_draft_runs r where r.user_id = v_user and r.at < now() - c_keep;
  if (select count(*) from public.fh_draft_runs r where r.user_id = v_user and r.at >= v_day)
       >= case when v_new then c_first_day else c_per_person end then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('fh_draft_runs:everyone', 0));
  if (select count(*) from public.fh_draft_runs r where r.at >= v_day) >= c_everyone then
    return false;
  end if;
  if v_new and (
    select count(*) from public.fh_draft_runs r
    join public.fh_profiles p on p.user_id = r.user_id
    where r.at >= v_day and p.created_at > now() - c_new_for
  ) >= c_new_accounts then
    return false;
  end if;
  insert into public.fh_draft_runs (user_id, company_id) values (v_user, p_company);
  return true;
end $$;
revoke all on function public.fh_take_draft_run(bigint) from public, anon, authenticated, service_role;
grant execute on function public.fh_take_draft_run(bigint) to authenticated;

-- 2. Alumni searches ------------------------------------------------------------------------------------------------------
-- Copied from 20261129200000_foothold_alumni.sql, with the same two additions.
create or replace function public.fh_take_alumni_run(p_company bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  -- Companies a person may search per UTC day; apps/web/src/lib/alumni/copy.ts says the same on the profile
  c_per_person constant integer := 10;
  -- Companies on an account's first day (ALUMNI_FIRST_DAY on the page)
  c_first_day constant integer := 2;
  -- Companies for everyone together per UTC day: at most two requests each, so 30 requests a day, about 900 a month,
  -- inside Brave's monthly credit of about 1,000 requests (2026-11-29; review: 30 companies would have been ~1,800)
  c_everyone constant integer := 15;
  -- Of those, what accounts in their first day may use together; the rest is kept for older accounts
  c_new_accounts constant integer := 10;
  c_new_for constant interval := interval '24 hours';
  c_keep constant interval := interval '2 days';
  v_user text := (select auth.jwt()) ->> 'sub';
  v_day timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc';
  v_new boolean;
begin
  if v_user is null or v_user = '' then
    return false;
  end if;
  select p.created_at > now() - c_new_for into v_new from public.fh_profiles p where p.user_id = v_user;
  if v_new is null then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('fh_alumni_runs:' || v_user, 0));
  delete from public.fh_alumni_runs r where r.user_id = v_user and r.at < now() - c_keep;
  if (select count(*) from public.fh_alumni_runs r where r.user_id = v_user and r.at >= v_day)
       >= case when v_new then c_first_day else c_per_person end then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('fh_alumni_runs:everyone', 0));
  if (select count(*) from public.fh_alumni_runs r where r.at >= v_day) >= c_everyone then
    return false;
  end if;
  if v_new and (
    select count(*) from public.fh_alumni_runs r
    join public.fh_profiles p on p.user_id = r.user_id
    where r.at >= v_day and p.created_at > now() - c_new_for
  ) >= c_new_accounts then
    return false;
  end if;
  insert into public.fh_alumni_runs (user_id, company_id) values (v_user, p_company);
  return true;
end $$;
revoke all on function public.fh_take_alumni_run(bigint) from public, anon, authenticated, service_role;
grant execute on function public.fh_take_alumni_run(bigint) to authenticated;

-- 3. Rehearsal, rolled back (run by the lead in the SQL editor after applying; it changes nothing) ----------------------
-- Two made-up people: rehearsal_new (profile made now) and rehearsal_old (profile made two days ago). Expected:
--   new: tries 1 to 4 true, the 5th false; alumni 1 and 2 true, the 3rd false.
--   old: tries 1 to 10 true, the 11th false; alumni 1 to 10 true (if fewer than 5 of today's 15 were used before).
--   new accounts together: with 150 of today's drafts already taken by new accounts, a new one is refused and an old
--   one is not (the second block).
-- The rehearsal people have no real Clerk ids, and everything below is inside one transaction that is rolled back.
--
-- begin;
--   insert into public.fh_profiles (user_id, resume_text, tags_version, created_at)
--     values ('rehearsal_new', 'Rehearsal resume.', 1, now()), ('rehearsal_old', 'Rehearsal resume.', 1, now() - interval '2 days');
--   set local role authenticated;
--   set local request.jwt.claims = '{"sub": "rehearsal_new", "role": "authenticated"}';
--   select n, public.fh_take_draft_run(null) as draft from generate_series(1, 5) n;                -- t t t t f
--   select n, public.fh_take_alumni_run(null) as alumni from generate_series(1, 3) n;              -- t t f
--   set local request.jwt.claims = '{"sub": "rehearsal_old", "role": "authenticated"}';
--   select n, public.fh_take_draft_run(null) as draft from generate_series(1, 11) n;               -- t x10, then f
-- rollback;
--
-- begin;
--   insert into public.fh_profiles (user_id, resume_text, tags_version, created_at)
--     values ('rehearsal_new', 'Rehearsal resume.', 1, now()), ('rehearsal_old', 'Rehearsal resume.', 1, now() - interval '2 days');
--   -- 150 of today's tries by 38 other new accounts (as the owner: fh_draft_runs takes no direct insert from authenticated)
--   insert into public.fh_profiles (user_id, resume_text, tags_version, created_at)
--     select 'rehearsal_crowd_' || g, 'Rehearsal resume.', 1, now() from generate_series(1, 38) g;
--   insert into public.fh_draft_runs (user_id, company_id, at)
--     select 'rehearsal_crowd_' || (1 + (g - 1) / 4), null, now() from generate_series(1, 150) g;
--   set local role authenticated;
--   set local request.jwt.claims = '{"sub": "rehearsal_new", "role": "authenticated"}';
--   select public.fh_take_draft_run(null);                                                         -- f (new accounts' share used)
--   set local request.jwt.claims = '{"sub": "rehearsal_old", "role": "authenticated"}';
--   select public.fh_take_draft_run(null);                                                         -- t (kept for older accounts)
-- rollback;
--
-- Note: both blocks assume today's real use is small (the everyone caps of 200 and 15 count real rows too). Run them
-- where that holds, or read a false in the "old" lines against today's real count first.
