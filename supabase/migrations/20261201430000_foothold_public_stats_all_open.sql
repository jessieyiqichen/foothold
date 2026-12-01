-- Foothold: the numbers strip on Jobs counts every open role, not only those posted in the last 60 days, to match the
-- list, whose Posted filter now defaults to any time (user, 2026-12-01: "Yes, widen both"). A role still on its
-- company's board is open whatever its date: the daily refresh closes the ones taken down. On 2026-12-01 the strip said
-- 16,351 open roles while 32,725 were open.
-- Same signature, security definer, search_path and grants as before (create or replace keeps the grants); only the
-- 60-day condition goes. "Added this week" and "companies hiring" are counted over the same open roles.
--
-- Rollback: create or replace the function with the condition back, as below plus
--   and (p.posted_at >= now() - interval '60 days' or (p.posted_at is null and p.source = 'hn'))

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
  )
  select count(distinct (f.company_key, f.title_key)),
         count(distinct (f.company_key, f.title_key)) filter (where f.first_seen_at >= now() - interval '7 days'),
         count(distinct f.company_id)
  from fresh f;
$$;
