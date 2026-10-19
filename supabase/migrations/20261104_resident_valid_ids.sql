begin;

-- ID images use Storage's existing object records; no application table is needed.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('resident-valid-ids','resident-valid-ids',false,5242880,array['image/jpeg','image/png'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,
    allowed_mime_types=excluded.allowed_mime_types;

create or replace function public.owns_resident_id_document(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
    select auth.uid() is not null
        and split_part(p_name,'/',1)=auth.uid()::text
        and p_name ~ '^[0-9a-f-]{36}/(national-id|passport|drivers-license|umid|postal-id|other)--(front|back)--[a-z0-9-]+\.(jpg|png)$'
        and exists(select 1 from public.admin_users where auth_user_id=(select auth.uid())
            and role='Resident' and status='Active');
$$;
revoke all on function public.owns_resident_id_document(text) from public;
grant execute on function public.owns_resident_id_document(text) to anon,authenticated,service_role;

drop policy if exists resident_id_read on storage.objects;
create policy resident_id_read on storage.objects for select to authenticated
using(bucket_id='resident-valid-ids' and public.owns_resident_id_document(name));
drop policy if exists resident_id_upload on storage.objects;
create policy resident_id_upload on storage.objects for insert to authenticated
with check(bucket_id='resident-valid-ids' and public.owns_resident_id_document(name));
drop policy if exists resident_id_remove on storage.objects;
create policy resident_id_remove on storage.objects for delete to authenticated
using(bucket_id='resident-valid-ids' and public.owns_resident_id_document(name));

-- Restrictive policies override any existing broad Storage grants on this bucket.
drop policy if exists resident_id_boundary on storage.objects;
create policy resident_id_boundary on storage.objects as restrictive for all to anon,authenticated
using(bucket_id<>'resident-valid-ids' or public.owns_resident_id_document(name))
with check(bucket_id<>'resident-valid-ids' or public.owns_resident_id_document(name));
drop policy if exists resident_id_immutable on storage.objects;
create policy resident_id_immutable on storage.objects as restrictive for update to anon,authenticated
using(bucket_id<>'resident-valid-ids') with check(bucket_id<>'resident-valid-ids');

notify pgrst, 'reload schema';
commit;
