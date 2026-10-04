-- Run after the migration and after reviewing the admin retention preview.
-- Run as the postgres role in the Supabase SQL editor.
begin;
-- Install the scheduler before referencing its cron schema.
create extension if not exists pg_cron;
update public.data_retention_policies set enabled = true where module = 'service_requests';
-- Named scheduling is repeatable. 18:00 UTC is 02:00 Asia/Manila the next day.
select cron.schedule('archive-service-requests-daily', '0 18 * * *',
    $$select public.archive_expired_service_requests(500);$$);
commit;
