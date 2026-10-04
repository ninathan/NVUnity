-- After applying the migration and reviewing public.preview_vehicle_retention().
-- Run as postgres in the Supabase SQL editor.
begin;
create extension if not exists pg_cron;
update public.data_retention_policies set enabled = true where module = 'plate_logs';
-- 18:45 UTC = 02:45 Asia/Manila the next day.
select cron.schedule('archive-vehicle-logs-daily', '45 18 * * *',
    $$select public.archive_expired_vehicle_logs(500);$$);
commit;
