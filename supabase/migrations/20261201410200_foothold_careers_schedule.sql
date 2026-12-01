-- Foothold: the careers task runs every day (user, 2026-11-30: "Adjust, then go live", after the 30-company dry run;
-- and "没有自动跑的，全部改成自动吧"). Needs 20261201410000_foothold_careers_pages.sql first (fh_claim_careers).
--   fh-jobs-careers-daily  03:00 to 06:58 UTC, every 2 minutes  reads the own site of companies with no board found by
--                                                              guessing (10 a call, 120 calls, so at most 1,200
--                                                              companies a day); 4,781 were due on 2026-11-30, so the
--                                                              first pass takes about four days, then each company
--                                                              again after 30 days. It ends before board discovery
--                                                              (07:10) and the morning's signals and labels (11:00),
--                                                              which read the roles it wrote.
-- A call usually ends within about 90 seconds (no company starts after 60 s; its site has 30 s, then its board read); when two
-- calls overlap, fh_claim_careers (for update skip locked) gives them different companies. Once nothing is due, each call
-- claims nothing and writes nothing, not even a run row. Every call carries the worker key read from the Vault at run
-- time, like 20261201300000_foothold_worker_schedules.sql.
-- The search task is not scheduled: it needs the Functions secret BRAVE_API_KEY, which the user sets.
--
-- Rollback: select cron.unschedule('fh-jobs-careers-daily');
-- Check after a morning: select d.status, count(*) from cron.job_run_details d join cron.job j using (jobid)
--   where j.jobname = 'fh-jobs-careers-daily' group by 1;

select cron.schedule(
  'fh-jobs-careers-daily',
  '*/2 3-6 * * *',
  $$
  select net.http_post(
    url := 'https://huhlnktlxocphsejyjpm.supabase.co/functions/v1/fh-jobs',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-fh-worker-key', (select decrypted_secret from vault.decrypted_secrets where name = 'fh_worker_key')),
    body := '{"task":"careers","limit":10}'::jsonb,
    timeout_milliseconds := 150000
  );
  $$
);
