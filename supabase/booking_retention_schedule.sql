-- Run after the migration and after reviewing the admin retention preview.
-- Run as the postgres role in the Supabase SQL editor.
begin;
-- Install the scheduler before referencing its cron schema.
create extension if not exists pg_cron;
update public.data_retention_policies set enabled = true where module = 'facility_reservations';
-- Named scheduling is repeatable. 18:30 UTC is 02:30 Asia/Manila the next day.
select cron.schedule('archive-bookings-daily', '30 18 * * *',
    $$select public.archive_expired_facility_reservations(500);$$);
commit;


