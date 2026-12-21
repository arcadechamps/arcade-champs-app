-- 0003_finalize_schedule.sql · owner: Hamza · spec FR-105
-- Every 5 minutes, ask the mobile-finalize Edge Function to finish sessions whose time is over (abandoned or
-- never submitted, or waiting for the score reader). The normal path finishes a session right after submit;
-- this job is the safety net. The job is named mobile_* (guard rule); scheduling with the same name again
-- replaces it, so re-running is safe. mobile-finalize needs no key: it only does work that is already due.
select cron.schedule(
  'mobile_finalize',
  '*/5 * * * *',
  $$select net.http_post(
      url := 'https://vppcnlzbpovswfjbdmpm.supabase.co/functions/v1/mobile-finalize',
      body := '{}'::jsonb,
      headers := '{"content-type": "application/json"}'::jsonb,
      timeout_milliseconds := 60000
    )$$
);
