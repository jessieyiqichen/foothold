-- The worker key (security review, 2026-12-01): fh-jobs, fh-scout, fh-roles and fh-signals run with the service-role
-- key and their addresses are public, so until now anyone could make them fetch third-party sites and write rows.
-- From now on every call must carry the header x-fh-worker-key, and the workers refuse it (401, nothing read or
-- written) unless the database says the key is right (supabase/functions/_shared/workerKey.ts).
--
-- The key never passes through a person or a file: it is made here, inside the database, stored in the Vault, and
-- read back only by fh_worker_key_ok and by the cron jobs at the moment they call. Nothing here prints it.
--
-- NOT APPLIED. The lead applies it, before deploying the workers that check the key (see "Rollout" at the end).

-- 1. The key: 32 random bytes, in hex, made once. Applying this file again keeps the key that exists.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'fh_worker_key') then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'fh_worker_key',
      'Foothold workers: the x-fh-worker-key header. Read only by public.fh_worker_key_ok and the fh- cron jobs.'
    );
  end if;
end $$;

-- 2. The check the workers ask. True only when `given` is 64 hex characters and equals the Vault's key. The two are
-- compared as SHA-256 digests, so the time the comparison takes says nothing about how much of the key was right.
-- security definer, so it can read the Vault; only the service role (the workers) may call it.
create or replace function public.fh_worker_key_ok(given text)
returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select extensions.digest(convert_to(given, 'UTF8'), 'sha256') = extensions.digest(convert_to(s.decrypted_secret, 'UTF8'), 'sha256')
    from vault.decrypted_secrets s
    where s.name = 'fh_worker_key' and given ~ '^[0-9a-f]{64}$'
  ), false);
$$;
revoke all on function public.fh_worker_key_ok(text) from public, anon, authenticated;
grant execute on function public.fh_worker_key_ok(text) to service_role;

-- 3. The cron jobs send the key. cron.schedule with an existing name replaces that job's command; the schedules and
-- bodies are the ones in 20261110183000_foothold_scout_cron.sql and 20261114121000_foothold_refresh_cron.sql. The key
-- is read from the Vault each time a job runs; the job's stored command (and cron.job_run_details) holds only the query.
-- Known and left as it is: pg_net keeps each request, headers included, in net.http_request_queue for the moment until
-- its worker sends it. supabase_admin grants select on that table to PUBLIC (checked 2026-12-01), which the postgres
-- role cannot take back. The net schema is not exposed through the API, so no signed-in or signed-out caller can reach
-- it; the queue was empty when checked.
select cron.schedule(
  'fh-scout-hn-daily',
  '0 6 * * *',
  $$
  select net.http_post(
    url := 'https://huhlnktlxocphsejyjpm.supabase.co/functions/v1/fh-scout',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-fh-worker-key', (select decrypted_secret from vault.decrypted_secrets where name = 'fh_worker_key')),
    body := '{"source":"hn"}'::jsonb,
    timeout_milliseconds := 120000
  );
  $$
);
select cron.schedule(
  'fh-scout-yc-weekly',
  '0 7 * * 1',
  $$
  select net.http_post(
    url := 'https://huhlnktlxocphsejyjpm.supabase.co/functions/v1/fh-scout',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-fh-worker-key', (select decrypted_secret from vault.decrypted_secrets where name = 'fh_worker_key')),
    body := '{"source":"yc"}'::jsonb,
    timeout_milliseconds := 180000
  );
  $$
);
select cron.schedule(
  'fh-jobs-refresh-daily',
  '* 8-10 * * *',
  $$
  select net.http_post(
    url := 'https://huhlnktlxocphsejyjpm.supabase.co/functions/v1/fh-jobs',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-fh-worker-key', (select decrypted_secret from vault.decrypted_secrets where name = 'fh_worker_key')),
    body := '{"task":"refresh","limit":25}'::jsonb,
    timeout_milliseconds := 150000
  );
  $$
);

-- Rollout:
--   0. Before applying, confirm the three jobs are owned by postgres (cron.schedule replaces a job only for the same
--      owner): select jobid, jobname, username, active from cron.job where command ilike '%functions/v1/fh-%';
--   1. Apply this migration. The workers still deployed do not check the key and ignore the new header, so the cron
--      jobs keep working; nothing stops in between.
--   2. Run the checks below.
--   3. Deploy fh-jobs, fh-scout, fh-roles and fh-signals (each with supabase/functions/_shared/). From then on a call
--      without the key gets 401. The cron jobs already send it, so no scheduled run is missed.
--   4. To run a task by hand, call it from the SQL editor with the same header (scripts/run-jobs.sh says how).
--   5. Once the four workers are deployed and checked, remove the older secret no worker reads any more:
--      supabase secrets unset FH_WORKER_KEY  (an old fh-signals version rolled back to would otherwise accept it again).
--
-- Checks after applying (read-only; none prints the key):
--   -- a) the key exists and has its shape:
--   select (select decrypted_secret ~ '^[0-9a-f]{64}$' from vault.decrypted_secrets where name = 'fh_worker_key') as key_ready;
--   -- b) exactly three cron jobs call a worker (all owned by postgres, so cron.schedule replaced them rather than adding
--   --    new ones), each reads the key from the Vault, and none holds a key itself (expect 3 rows, all true):
--   select jobid, jobname, username, active, command like '%vault.decrypted_secrets%' as reads_vault,
--          command !~ '[0-9a-f]{64}' as no_literal_key
--   from cron.job where command ilike '%functions/v1/fh-%' order by jobid;
--   -- c) the value the jobs send is accepted, a wrong one is not (expect true, false, false):
--   select public.fh_worker_key_ok((select decrypted_secret from vault.decrypted_secrets where name = 'fh_worker_key')) as cron_key_ok,
--          public.fh_worker_key_ok(repeat('0', 64)) as wrong_key_ok, public.fh_worker_key_ok(null) as null_ok;
--   -- d) who may ask (expect anon false, authenticated false, service_role true):
--   select r.rolname, has_function_privilege(r.rolname, 'public.fh_worker_key_ok(text)', 'execute') as can_execute
--   from pg_roles r where r.rolname in ('anon', 'authenticated', 'service_role') order by 1;
--   -- e) no request is left waiting in the pg_net queue after the jobs ran (a count only; never select headers):
--   select count(*) as queued from net.http_request_queue;
--
-- Rolling back (only after redeploying the workers without the check, or they refuse the cron jobs):
--   the three cron.schedule calls of the two earlier migrations, unchanged, put back the commands without the header;
--   drop function public.fh_worker_key_ok(text); delete from vault.secrets where name = 'fh_worker_key';
