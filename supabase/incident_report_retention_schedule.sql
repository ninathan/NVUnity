-- Run after the migration and after reviewing the admin retention preview.
-- Run as the postgres role in the Supabase SQL editor.
begin;
-- Install the scheduler before referencing its cron schema.
create extension if not exists pg_cron;
update public.data_retention_policies set enabled = true where module = 'incident_reports';
-- Named scheduling is repeatable. 18:15 UTC is 02:15 Asia/Manila the next day.
select cron.schedule('archive-incident-reports-daily', '15 18 * * *',
    $$select public.archive_expired_incident_reports(500);$$);
commit;

