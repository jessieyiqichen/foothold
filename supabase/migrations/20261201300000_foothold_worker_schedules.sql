-- Foothold: the four worker tasks that only ever ran by hand now run every day (user, 2026-11-30: "Yes, schedule them",
-- then "没有自动跑的，全部改成自动吧"). Board discovery runs after the weekly YC import (Mondays 07:00 UTC) on every
-- day; the other three run after the board refresh (fh-jobs-refresh-daily, 08:00 to 10:59 UTC), so the roles it wrote
-- are read the same morning:
--   fh-jobs-ats-daily       07:10 to 07:58, every 4 minutes  looks for the job board of companies never checked (20 a
--                                                           call, at most 13 calls a day); 231 were waiting on
--                                                           2026-11-30. fh_claim_companies takes only those, so a
--                                                           day with no new company claims nothing.
--   fh-signals-rules-daily  11:00 to 12:58, every 2 minutes  reads new or changed postings for years, pay, visa and the
--                                                           four requirements (500 a call; free, no model). Before
--                                                           this, the day's new roles showed "Not read yet".
--   fh-roles-daily          11:01 to 12:59, every 2 minutes  labels kind of work and level with the current title
--                                                           rules (500 a call); 10,138 open roles still carried
--                                                           version 1 labels on 2026-11-30.
--   fh-jobs-tag-daily       11:05 to 11:55, every 10 minutes tags postings with the current skill vocabulary (300 a
--                                                           call); new roles are tagged as they are written, so this
--                                                           only catches up after a vocabulary change.
-- Each call is idle once there is nothing left: the workers then read once and write nothing, not even a run row. Every
-- call carries the worker key read from the Vault at run time, like the three jobs in 20261201100100_foothold_worker_key.
-- The paid model task of fh-signals is not scheduled; it stays a call by hand.
--
-- Rollback: select cron.unschedule('fh-signals-rules-daily'); select cron.unschedule('fh-roles-daily');
--           select cron.unschedule('fh-jobs-tag-daily'); select cron.unschedule('fh-jobs-ats-daily');
-- Check after a morning: select j.jobname, d.status, count(*) from cron.job_run_details d join cron.job j using (jobid)
--   where j.jobname in ('fh-signals-rules-daily', 'fh-roles-daily', 'fh-jobs-tag-daily', 'fh-jobs-ats-daily') group by 1, 2;

select cron.schedule(
  'fh-signals-rules-daily',
  '*/2 11-12 * * *',
  $$
  select net.http_post(
    url := 'https://huhlnktlxocphsejyjpm.supabase.co/functions/v1/fh-signals',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-fh-worker-key', (select decrypted_secret from vault.decrypted_secrets where name = 'fh_worker_key')),
    body := '{"task":"rules","limit":500}'::jsonb,
    timeout_milliseconds := 120000
  );
  $$
);

select cron.schedule(
  'fh-roles-daily',
  '1-59/2 11-12 * * *',
  $$
  select net.http_post(
    url := 'https://huhlnktlxocphsejyjpm.supabase.co/functions/v1/fh-roles',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-fh-worker-key', (select decrypted_secret from vault.decrypted_secrets where name = 'fh_worker_key')),
    body := '{"limit":500}'::jsonb,
    timeout_milliseconds := 120000
  );
  $$
);

select cron.schedule(
  'fh-jobs-tag-daily',
  '5-55/10 11 * * *',
  $$
  select net.http_post(
    url := 'https://huhlnktlxocphsejyjpm.supabase.co/functions/v1/fh-jobs',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-fh-worker-key', (select decrypted_secret from vault.decrypted_secrets where name = 'fh_worker_key')),
    body := '{"task":"tag","limit":300}'::jsonb,
    timeout_milliseconds := 120000
  );
  $$
);

select cron.schedule(
  'fh-jobs-ats-daily',
  '10-58/4 7 * * *',
  $$
  select net.http_post(
    url := 'https://huhlnktlxocphsejyjpm.supabase.co/functions/v1/fh-jobs',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-fh-worker-key', (select decrypted_secret from vault.decrypted_secrets where name = 'fh_worker_key')),
    body := '{"task":"ats","limit":20}'::jsonb,
    timeout_milliseconds := 150000
  );
  $$
);
