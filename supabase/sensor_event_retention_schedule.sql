-- After applying the migration and reviewing public.preview_sensor_event_retention().
-- Run as postgres in the Supabase SQL editor.
begin;
create extension if not exists pg_cron;
update public.data_retention_policies set enabled = true where module = 'occupancy_events';
-- 19:00 UTC = 03:00 Asia/Manila the next day.
select cron.schedule('archive-sensor-events-daily', '0 19 * * *',
    $$select public.archive_expired_sensor_events(500);$$);
commit;

