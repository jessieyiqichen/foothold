-- Foothold: new accounts cannot use up everyone's daily drafts or alumni searches (security review, 2026-11-30; user,
-- 2026-12-01: "风险中高的能修就修一下吧"). NOT APPLIED: written by the web session for the lead to apply after
-- `reviewer`. It replaces two functions with the same signatures and grants; no table, policy or grant changes.
--
-- The gap: fh_take_draft_run and fh_take_alumni_run are callable by any signed-in person, and Clerk sign-up is open,
-- so 2 fresh accounts could take all 15 alumni searches of the day and 20 all 200 drafts. Nothing is billed past the
-- caps, but nobody else could use either feature that day.
--
-- The fix (option A of the review, with a reserve): an account is new for the first 24 hours of its profile
-- (fh_profiles.created_at, now always the database's clock: section 0). A profile is needed for either, and deleting
-- and adding the resume again only makes it new again. A new account gets fewer tries a day, and all new accounts
-- together may use only part of the day's total, so accounts older than a day always keep the rest. A run whose
-- person has since deleted their profile still counts as a new account's (review, 2026-12-01: otherwise deleting the
-- resume would hand the share back):
--
--                     per person   first day   everyone   new accounts together   kept for older accounts
--   drafts                 10           6          200              150                       50
--   alumni searches        10           2           15               10                        5
--
-- Why these numbers: today's fair visitors are all new accounts; 6 tries cover an intro suggestion on the profile
-- (lib/pitch takes a try too), a first message, another angle, a follow-up and two retries when the model is busy (a
-- try is taken before the model answers; review, 2026-12-01). 2 searches show the alumni feature twice; alumni was 15
-- a day for everyone before this (Brave's credit), so at a busy fair it runs out after about five new visitors either
-- way. Using up the new accounts' share takes 25 accounts for drafts and 5 for alumni, and it never touches the 50
-- drafts and 5 searches held for older accounts (the user's own demo among them, as long as its profile is over a day
-- old: deleting and adding its resume today would make it new). apps/web/src/lib/connector/constants.ts and apps/web/src/lib/alumni/copy.ts state
-- the same per-person numbers on the page; change both together.
--
-- Counting: each check runs under the same advisory locks as before, in the same order (the person's, then the fixed
-- one for everyone), and the new-accounts count is taken under the everyone lock, so concurrent calls cannot both pass
-- it. "New" is read at the moment of the call: an account that turns a day old moves to the older accounts' side.

-- 0. A profile's created_at is the database's clock -----------------------------------------------------------------------
-- The profile's insert grant covers every column and only its update trigger kept created_at (20261111180000), so a
-- person could send an old created_at and never count as new (review, 2026-12-01). On insert by a signed-in person it
-- is now always now(); the table's owner (a migration, the rehearsal below) may still set it.
create function public.fh_profiles_created() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.created_at = now();
  end if;
  return new;
end $$;
create trigger fh_profiles_created before insert on public.fh_profiles
  for each row execute function public.fh_profiles_created();
revoke all on function public.fh_profiles_created() from public, anon, authenticated;

-- 1. Drafts (and follow-ups and intro suggestions, which take the same tries) ---------------------------------------
-- Copied from 20261116200000_foothold_drafts.sql, with c_first_day, c_new_accounts and the two new checks added.
create or replace function public.fh_take_draft_run(p_company bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  -- Tries per person per UTC day; apps/web/src/lib/connector/constants.ts says the same number on the page
  c_per_person constant integer := 10;
  -- Tries on an account's first day (DAILY_DRAFT_LIMIT and FIRST_DAY_DRAFT_LIMIT on the page)
  c_first_day constant integer := 6;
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
       >= (case when v_new then c_first_day else c_per_person end) then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('fh_draft_runs:everyone', 0));
  if (select count(*) from public.fh_draft_runs r where r.at >= v_day) >= c_everyone then
    return false;
  end if;
  if v_new and (
    select count(*) from public.fh_draft_runs r
    left join public.fh_profiles p on p.user_id = r.user_id
    where r.at >= v_day and (p.user_id is null or p.created_at > now() - c_new_for)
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
       >= (case when v_new then c_first_day else c_per_person end) then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('fh_alumni_runs:everyone', 0));
  if (select count(*) from public.fh_alumni_runs r where r.at >= v_day) >= c_everyone then
    return false;
  end if;
  if v_new and (
    select count(*) from public.fh_alumni_runs r
    left join public.fh_profiles p on p.user_id = r.user_id
    where r.at >= v_day and (p.user_id is null or p.created_at > now() - c_new_for)
  ) >= c_new_accounts then
    return false;
  end if;
  insert into public.fh_alumni_runs (user_id, company_id) values (v_user, p_company);
  return true;
end $$;
revoke all on function public.fh_take_alumni_run(bigint) from public, anon, authenticated, service_role;
grant execute on function public.fh_take_alumni_run(bigint) to authenticated;

-- 3. Rehearsal (run by the lead in the SQL editor after applying; it changes nothing) -----------------------------------
-- One DO block that ends in an exception on purpose: every insert and every try in it is rolled back, and the
-- exception's message is the result, so the SQL editor shows it (it shows only the last statement's output). Made-up
-- people with no real Clerk ids. It assumes fewer than 30 real draft tries today by anyone, and at most 13 real alumni
-- searches today (at most 8 of them by new accounts), since the everyone caps and the new accounts' share count real
-- rows too; read the counts at the start of the result against that.
-- Expected message:
--   REHEARSAL (rolled back) today_drafts=N today_alumni=M | new drafts: t t t t t t f | new alumni: t t f |
--   old drafts: t t t t t t t t t t f | forged created_at kept as new: t | share used: new f, old t |
--   deleted profile: counted K, an inner join would count K-6
--
-- do $$
-- declare
--   r text := '';
--   i integer;
-- begin
--   r := 'today_drafts=' || (select count(*) from public.fh_draft_runs where at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc')
--     || ' today_alumni=' || (select count(*) from public.fh_alumni_runs where at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc');
--   insert into public.fh_profiles (user_id, resume_text, tags_version, created_at) values
--     ('rehearsal_new', 'Rehearsal resume.', 1, now()), ('rehearsal_old', 'Rehearsal resume.', 1, now() - interval '2 days'),
--     ('rehearsal_new2', 'Rehearsal resume.', 1, now()), ('rehearsal_old2', 'Rehearsal resume.', 1, now() - interval '2 days');
--   set local role authenticated;
--   -- A new account: 6 tries, then refused; 2 searches, then refused
--   perform set_config('request.jwt.claims', '{"sub": "rehearsal_new", "role": "authenticated"}', true);
--   r := r || ' | new drafts:';
--   for i in 1..7 loop r := r || ' ' || left(public.fh_take_draft_run(null)::text, 1); end loop;
--   r := r || ' | new alumni:';
--   for i in 1..3 loop r := r || ' ' || left(public.fh_take_alumni_run(null)::text, 1); end loop;
--   -- An account over a day old: 10 tries, then refused
--   perform set_config('request.jwt.claims', '{"sub": "rehearsal_old", "role": "authenticated"}', true);
--   r := r || ' | old drafts:';
--   for i in 1..11 loop r := r || ' ' || left(public.fh_take_draft_run(null)::text, 1); end loop;
--   -- A signed-in person sending an old created_at is still new
--   perform set_config('request.jwt.claims', '{"sub": "rehearsal_forged", "role": "authenticated"}', true);
--   insert into public.fh_profiles (user_id, resume_text, tags_version, created_at) values ('rehearsal_forged', 'x', 1, '2020-01-01');
--   r := r || ' | forged created_at kept as new: ' || left(((select created_at from public.fh_profiles where user_id = 'rehearsal_forged') > now() - interval '1 minute')::text, 1);
--   -- New accounts' share used up (144 runs by 24 other new accounts, 6 each, inserted as the owner; with rehearsal_new's
--   -- 6 that is 150): a new one refused, an old one not
--   reset role;
--   insert into public.fh_profiles (user_id, resume_text, tags_version, created_at)
--     select 'rehearsal_crowd_' || g, 'Rehearsal resume.', 1, now() from generate_series(1, 25) g;
--   insert into public.fh_draft_runs (user_id, company_id, at)
--     select 'rehearsal_crowd_' || (1 + (g - 1) / 6), null, now() from generate_series(1, 144) g;
--   set local role authenticated;
--   perform set_config('request.jwt.claims', '{"sub": "rehearsal_new2", "role": "authenticated"}', true);
--   r := r || ' | share used: new ' || left(public.fh_take_draft_run(null)::text, 1);
--   perform set_config('request.jwt.claims', '{"sub": "rehearsal_old2", "role": "authenticated"}', true);
--   r := r || ', old ' || left(public.fh_take_draft_run(null)::text, 1);
--   -- A crowd account deletes its profile: its 6 runs still count toward the new accounts' share (the left join); the
--   -- old inner join would have dropped them, so the two counts differ by exactly 6
--   reset role;
--   delete from public.fh_profiles where user_id = 'rehearsal_crowd_1';
--   r := r || ' | deleted profile: counted ' || (select count(*) from public.fh_draft_runs d left join public.fh_profiles p on p.user_id = d.user_id
--       where d.at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc' and (p.user_id is null or p.created_at > now() - interval '24 hours'))
--     || ', an inner join would count ' || (select count(*) from public.fh_draft_runs d join public.fh_profiles p on p.user_id = d.user_id
--       where d.at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc' and p.created_at > now() - interval '24 hours');
--   raise exception 'REHEARSAL (rolled back) %', r;
-- end $$;
--
-- The share line: new accounts' runs before it are rehearsal_new's 6 and the crowd's 144, so 150, the share; the new
-- account is refused there, and the old account passes as long as today's total is under 200.
