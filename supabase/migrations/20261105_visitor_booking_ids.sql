begin;
-- Reuse Storage object records, grouped by facility_reservations.id.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('visitor-booking-ids','visitor-booking-ids',false,5242880,array['image/jpeg','image/png'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,
    allowed_mime_types=excluded.allowed_mime_types;

-- All access is through the staff API. A booking code must never grant ID access.
drop policy if exists visitor_booking_id_boundary on storage.objects;
create policy visitor_booking_id_boundary on storage.objects as restrictive for all to anon,authenticated
using(bucket_id<>'visitor-booking-ids') with check(bucket_id<>'visitor-booking-ids');
commit;
