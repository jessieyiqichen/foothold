-- Foothold: the numbers strip on Jobs counts roles posted in the last 60 days again, as it did before
-- 20261201430000, because the list's Posted filter went back to 60 days the same night: a signed-out list over every
-- open role ran past the anon role's 3 s statement timeout (2026-12-01). Same body as before 430000.

create or replace function public.fh_public_stats()
returns table (open_roles bigint, added_week bigint, hiring_companies bigint)
language sql stable security definer
set search_path = ''
as $$
  with fresh as (
    select coalesce(p.company_id::text, 'name:' || lower(p.company_name)) as company_key,
           coalesce(lower(btrim(p.title)), 'id:' || p.id::text) as title_key,
           p.company_id, p.first_seen_at
    from public.fh_postings p
    where p.closed_at is null
      and (p.posted_at >= now() - interval '60 days' or (p.posted_at is null and p.source = 'hn'))
  )
  select count(distinct (f.company_key, f.title_key)),
         count(distinct (f.company_key, f.title_key)) filter (where f.first_seen_at >= now() - interval '7 days'),
         count(distinct f.company_id)
  from fresh f;
$$;
