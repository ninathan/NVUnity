begin;

alter table public.vehicle_plate_registry
    add column if not exists resident_user_id uuid references auth.users(id) on delete restrict,
    add column if not exists or_document_path text,
    add column if not exists cr_document_path text;
create index if not exists vehicle_registry_resident_idx on public.vehicle_plate_registry(resident_user_id,created_at desc);

alter table public.vehicle_plate_registry enable row level security;
revoke all on public.vehicle_plate_registry from public,anon,authenticated;
grant select on public.vehicle_plate_registry to authenticated;
grant select,insert,update,delete on public.vehicle_plate_registry to service_role;
create policy resident_vehicle_read on public.vehicle_plate_registry for select to authenticated
    using (resident_user_id=(select auth.uid()));
create policy resident_vehicle_read_guard on public.vehicle_plate_registry as restrictive for select to authenticated
    using (resident_user_id=(select auth.uid()));

-- Leave legacy entries intact; normalize comparison for all new/changed plates.
create or replace function public.guard_vehicle_plate_duplicate() returns trigger
language plpgsql security definer set search_path='' as $$
declare plate text := regexp_replace(upper(new.plate_number),'[[:space:]-]','','g');
begin
    if tg_op='UPDATE' and new.plate_number is not distinct from old.plate_number then return new; end if;
    if plate is null or plate !~ '^[A-Z0-9]{4,10}$' then raise exception 'Enter a valid plate number (4-10 letters or numbers)' using errcode='22023'; end if;
    perform pg_advisory_xact_lock(hashtextextended('vehicle-plate:'||plate,0));
    if exists(select 1 from public.vehicle_plate_registry v where v.id<>new.id
        and regexp_replace(upper(v.plate_number),'[[:space:]-]','','g')=plate) then
        raise exception 'This plate is already registered. Contact the office for corrections.' using errcode='23505';
    end if;
    new.plate_number:=plate;
    return new;
end $$;
revoke all on function public.guard_vehicle_plate_duplicate() from public,anon,authenticated;
create trigger vehicle_plate_duplicate_guard before insert or update of plate_number on public.vehicle_plate_registry
    for each row execute function public.guard_vehicle_plate_duplicate();

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('vehicle-registration-documents','vehicle-registration-documents',false,5242880,array['image/jpeg','image/png'])
on conflict(id) do update set public=false,file_size_limit=5242880,allowed_mime_types=excluded.allowed_mime_types;

create policy vehicle_document_read on storage.objects for select to authenticated
    using (bucket_id='vehicle-registration-documents' and split_part(name,'/',1)=(select auth.uid())::text);
create policy vehicle_document_read_guard on storage.objects as restrictive for select to anon,authenticated
    using (bucket_id<>'vehicle-registration-documents' or (auth.uid() is not null and split_part(name,'/',1)=(select auth.uid())::text));
create policy vehicle_document_insert on storage.objects for insert to authenticated
    with check (bucket_id='vehicle-registration-documents' and split_part(name,'/',1)=(select auth.uid())::text
        and name ~ '^[^/]+/[a-zA-Z0-9-]+/(or|cr)\.(jpg|png)$');
create policy vehicle_document_insert_guard on storage.objects as restrictive for insert to anon,authenticated
    with check (bucket_id<>'vehicle-registration-documents' or (auth.uid() is not null
        and split_part(name,'/',1)=(select auth.uid())::text and name ~ '^[^/]+/[a-zA-Z0-9-]+/(or|cr)\.(jpg|png)$'));
create policy vehicle_document_update_guard on storage.objects as restrictive for update to anon,authenticated
    using (bucket_id<>'vehicle-registration-documents') with check (bucket_id<>'vehicle-registration-documents');
create policy vehicle_document_delete_guard on storage.objects as restrictive for delete to anon,authenticated
    using (bucket_id<>'vehicle-registration-documents');

create or replace function public.register_resident_vehicle(p_plate text,p_full_name text,p_unit text,p_or_path text,p_cr_path text)
returns uuid language plpgsql security definer set search_path='' as $$
declare owner_id uuid:=auth.uid(); plate text:=regexp_replace(upper(p_plate),'[[:space:]-]','','g');
    result_id uuid; doc text; doc_kind text; existing public.vehicle_plate_registry%rowtype;
begin
    if owner_id is null then raise exception 'Please sign in' using errcode='42501'; end if;
    if exists(select 1 from public.admin_users where auth_user_id=owner_id and (status<>'Active' or role<>'Resident')) then
        raise exception 'An active resident account is required' using errcode='42501'; end if;
    if plate is null or plate !~ '^[A-Z0-9]{4,10}$' or p_full_name is null or length(btrim(p_full_name)) not between 2 and 150
        or p_unit is null or length(btrim(p_unit)) not between 1 and 100 then
        raise exception 'Enter your name, unit/address and a valid plate number' using errcode='22023'; end if;
    if p_or_path is null or p_cr_path is null or p_or_path=p_cr_path then raise exception 'Upload both OR and CR documents' using errcode='22023'; end if;
    foreach doc_kind in array array['or','cr'] loop
        doc:=case when doc_kind='or' then p_or_path else p_cr_path end;
        if split_part(doc,'/',1)<>owner_id::text or doc !~ ('^[^/]+/[a-zA-Z0-9-]+/'||doc_kind||'\.(jpg|png)$') then
            raise exception 'Invalid document ownership or path' using errcode='42501'; end if;
        if not exists(select 1 from storage.objects where bucket_id='vehicle-registration-documents' and name=doc
            and metadata->>'mimetype' in ('image/jpeg','image/png')
            and (metadata->>'size')::bigint between 1 and 5242880) then
            raise exception 'Upload a JPG or PNG document up to 5 MB before registering' using errcode='22023'; end if;
    end loop;
    perform pg_advisory_xact_lock(hashtextextended('vehicle-plate:'||plate,0));
    select * into existing from public.vehicle_plate_registry
        where regexp_replace(upper(plate_number),'[[:space:]-]','','g')=plate limit 1;
    if existing.id is not null then
        -- Retrying after a lost network response must not create another vehicle.
        if existing.resident_user_id=owner_id and existing.or_document_path=p_or_path and existing.cr_document_path=p_cr_path then return existing.id; end if;
        raise exception 'This plate is already registered. Contact the office for corrections.' using errcode='23505';
    end if;
    insert into public.vehicle_plate_registry(full_name,resident_type,unit_number,plate_number,resident_user_id,or_document_path,cr_document_path)
    values(btrim(p_full_name),'Resident',btrim(p_unit),plate,owner_id,p_or_path,p_cr_path) returning id into result_id;
    return result_id;
end $$;
revoke all on function public.register_resident_vehicle(text,text,text,text,text) from public,anon;
grant execute on function public.register_resident_vehicle(text,text,text,text,text) to authenticated;

commit;
