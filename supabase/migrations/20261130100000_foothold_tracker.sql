-- Foothold Tracker, part 1: stages on fh_decisions (user, 2026-11-29, docs/tracker.md). NOT APPLIED: written by the
-- web session on 2026-11-29 for the lead to apply after `reviewer`. It changes a per-person table and a function that
-- reads it; no policy or grant on fh_decisions changes, and row-level security stays as it is (own rows only).
--
-- What it adds:
--   * decision takes the tracker's stages: saved, reached_out, replied, interviewing, offer, closed; skipped stays and
--     never shows on the Saved page. The existing saved and reached_out rows keep their meaning.
--   * closed_reason: no_reply, turned_down or passed; set exactly when the decision is closed.
--   * reached_out_at: when the person said the message went out. The 7-day follow-up counts from it.
--   * remind_at: "Remind me in 7 days" on a role that needs a follow-up; the role stays out of "Needs you" until then.
--   * fh_saved returns every stage but skipped, with the three new columns.
--
-- decided_at now moves only when the decision itself changes. Before, any write moved it; with remind_at and the
-- reason on the row, "Remind me in 7 days" would otherwise move the role to the top of the list and count as one of
-- today's decisions on Today (apps/web/src/lib/cards/day.ts counts saved, reached_out and skipped since midnight).

-- 1. The stages and the reason ----------------------------------------------------------------------------------------

alter table public.fh_decisions drop constraint fh_decisions_decision_check;
alter table public.fh_decisions add constraint fh_decisions_decision_check
  check (decision in ('saved', 'reached_out', 'replied', 'interviewing', 'offer', 'closed', 'skipped'));

alter table public.fh_decisions
  add column closed_reason text check (closed_reason in ('no_reply', 'turned_down', 'passed')),
  add column reached_out_at timestamptz,
  add column remind_at timestamptz;

-- 2. The database keeps the dates and the reason consistent ------------------------------------------------------------
-- decided_at: the database's clock, moved only when the decision changes (an insert counts as one).
-- remind_at: cleared when the decision changes, since a reminder belongs to the stage it was set on. Kept as sent on an
--   insert, so Undo after Remove puts it back.
-- closed_reason: cleared when the decision is not closed; the check below then requires it exactly on closed.
-- reached_out_at: cleared for saved and skipped (Undo of "Mark reached out" goes back to saved); set to now when a row
--   becomes reached_out without one. Kept as it is for replied, interviewing, offer and closed, and when an insert
--   sends it (Undo after Remove). The page could send an earlier date for its own row; that changes only its own list.
create or replace function public.fh_decisions_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.decided_at = now();
  elsif new.decision is distinct from old.decision then
    new.decided_at = now();
    new.remind_at = null;
  else
    new.decided_at = old.decided_at;
  end if;
  if new.decision <> 'closed' then
    new.closed_reason = null;
  end if;
  if new.decision in ('saved', 'skipped') then
    new.reached_out_at = null;
  elsif new.decision = 'reached_out' and new.reached_out_at is null then
    new.reached_out_at = now();
  end if;
  return new;
end $$;
revoke all on function public.fh_decisions_touch() from public, anon, authenticated;

-- The rows already reached out started their clock when they were marked. The decision does not change, so the
-- trigger above keeps decided_at as it is.
update public.fh_decisions set reached_out_at = decided_at where decision = 'reached_out' and reached_out_at is null;

-- Named apart from the value check above, which Postgres names fh_decisions_closed_reason_check (review, 2026-11-29).
alter table public.fh_decisions add constraint fh_decisions_closed_reason_when_closed
  check ((decision = 'closed') = (closed_reason is not null));

-- For the web client (review, 2026-11-29): an upsert that sends reached_out_at, even as null, copies the value the
-- BEFORE INSERT trigger filled in (now) over the stored date and restarts the 7-day clock. Upserts send only
-- company_id, decision and decided_at; reached_out_at and remind_at are written with .update() or .insert().

-- 3. The Saved page: every stage but skipped -------------------------------------------------------------------------
-- Copied from 20261128100000_foothold_open_role_count.sql, with closed_reason, reached_out_at and remind_at added and
-- the stage filter widened. Its result type changes, so it is dropped and created again; grants as before.
drop function public.fh_saved();
create function public.fh_saved()
returns table (
  company_id bigint, name text, one_liner text, website text, team_size integer, batch text, stage text,
  investors text[], last_posted_at timestamptz, recent_roles integer, shared text[], score numeric, roles jsonb,
  person jsonb, decision text, decided_at timestamptz, founders_url text,
  closed_reason text, reached_out_at timestamptz, remind_at timestamptz
)
language sql stable security invoker set search_path = '' as $$
  with mine as (
    select d.company_id, d.decision, d.decided_at, d.closed_reason, d.reached_out_at, d.remind_at
    from public.fh_decisions d
    where d.user_id = ((select auth.jwt()) ->> 'sub')
      and d.decision in ('saved', 'reached_out', 'replied', 'interviewing', 'offer', 'closed')
  )
  select c.id, c.name, c.one_liner, c.website, c.team_size, c.batch, c.stage, c.lists,
         public.fh_open_role_newest(c.id), public.fh_open_role_count(c.id), coalesce(f.shared, '{}'), coalesce(f.score, 0), coalesce(f.roles, '[]'::jsonb),
         public.fh_company_person(c.id), m.decision, m.decided_at, public.fh_founders_url(c.source, c.source_url, c.slug),
         m.closed_reason, m.reached_out_at, m.remind_at
  from mine m
  join public.fh_companies c on c.id = m.company_id
  left join public.fh_company_fit(60, array(select mi.company_id from mine mi)) f on f.company_id = c.id
  order by m.decided_at desc, c.id;
$$;
revoke all on function public.fh_saved() from public, anon, authenticated, service_role;
grant execute on function public.fh_saved() to authenticated;
