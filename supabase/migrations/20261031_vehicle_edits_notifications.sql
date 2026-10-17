begin;

create or replace function public.edit_resident_vehicle(p_id uuid,p_expected_updated_at timestamptz,p_plate text,p_full_name text,p_unit text,p_or_path text,p_cr_path text)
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
    select * into existing from public.vehicle_plate_registry where id=p_id and resident_user_id=owner_id for update;
    if existing.id is null then raise exception 'Vehicle not found for your account' using errcode='42501'; end if;
    if existing.updated_at is distinct from p_expected_updated_at then raise exception 'Registration changed. Close this form and reopen it before saving.' using errcode='40001'; end if;
    perform pg_advisory_xact_lock(hashtextextended('vehicle-plate:'||plate,0));
    if exists(select 1 from public.vehicle_plate_registry where id<>p_id and regexp_replace(upper(plate_number),'[[:space:]-]','','g')=plate) then
        raise exception 'This plate is already registered. Contact the office for corrections.' using errcode='23505'; end if;
    -- Saving identical data leaves an approved registration approved. Rejected
    -- submissions can be resubmitted after reviewing the Admin feedback.
    if row(existing.plate_number,existing.full_name,existing.unit_number,existing.or_document_path,existing.cr_document_path)
        is not distinct from row(plate,btrim(p_full_name),btrim(p_unit),p_or_path,p_cr_path) and existing.verification_status<>'Rejected' then return p_id; end if;
    update public.vehicle_plate_registry set plate_number=plate,full_name=btrim(p_full_name),unit_number=btrim(p_unit),
        or_document_path=p_or_path,cr_document_path=p_cr_path,verification_status='Pending',reviewed_by=null,reviewed_at=null,review_note=null
        where id=p_id;
    insert into public.audit_logs(actor_id,actor_name,actor_role,action,entity_type,entity_id,details)
    values(owner_id,btrim(p_full_name),'Resident','vehicle.registration_edited','vehicle_plate_registry',p_id::text,
        jsonb_build_object('previous_plate',existing.plate_number,'plate_number',plate,'previous_status',existing.verification_status));
    return p_id;
end $$;

revoke all on function public.edit_resident_vehicle(uuid,timestamptz,text,text,text,text,text) from public,anon;
grant execute on function public.edit_resident_vehicle(uuid,timestamptz,text,text,text,text,text) to authenticated;

-- This is an in-app notification, committed atomically with the approval.
create function public.notify_vehicle_approved() returns trigger
language plpgsql security definer set search_path='' as $$
begin
    if new.verification_status='Approved' and old.verification_status is distinct from 'Approved' and new.resident_user_id is not null then
        insert into public.notifications(recipient_user_id,user_id,title,body,category,source_type,source_id,status)
        values(new.resident_user_id,new.resident_user_id,'Vehicle registration approved',
            'Your vehicle plate '||new.plate_number||' has been approved. It can now match your registered owner details in vehicle monitoring.',
            'approved','vehicle',new.id,'Approved');
    end if;
    return new;
end $$;
revoke all on function public.notify_vehicle_approved() from public,anon,authenticated;
create trigger resident_vehicle_approved_notification after update of verification_status on public.vehicle_plate_registry
    for each row execute function public.notify_vehicle_approved();

commit;
