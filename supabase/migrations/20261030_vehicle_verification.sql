begin;

-- Existing rows have no verified decision, so they also start Pending.
alter table public.vehicle_plate_registry
    add column verification_status text not null default 'Pending' check (verification_status in ('Pending','Approved','Rejected')),
    add column reviewed_by uuid references auth.users(id),
    add column reviewed_at timestamptz,
    add column review_note text check (length(review_note)<=2000);
create index vehicle_registry_pending_review_idx on public.vehicle_plate_registry(created_at) where verification_status='Pending';

create function public.reset_vehicle_verification() returns trigger
language plpgsql set search_path='' as $$
begin
    if row(new.plate_number,new.full_name,new.unit_number,new.resident_type,new.resident_user_id,new.or_document_path,new.cr_document_path)
        is distinct from row(old.plate_number,old.full_name,old.unit_number,old.resident_type,old.resident_user_id,old.or_document_path,old.cr_document_path) then
        new.verification_status:='Pending'; new.reviewed_by:=null; new.reviewed_at:=null; new.review_note:=null;
    end if;
    new.updated_at:=clock_timestamp();
    return new;
end $$;
revoke all on function public.reset_vehicle_verification() from public,anon,authenticated;
create trigger reset_vehicle_verification before update on public.vehicle_plate_registry
    for each row execute function public.reset_vehicle_verification();

-- Prepared for the future website review UI. Resident registration accepts no decision fields.
create function public.review_resident_vehicle(p_id uuid,p_approve boolean,p_expected_updated_at timestamptz,p_note text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=auth.uid(); actor_name text; actor jsonb; vehicle public.vehicle_plate_registry%rowtype;
begin
    if auth.role()='service_role' then
        actor:=coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
        actor:=convert_from(decode(actor->>'x-audit-actor','base64'),'UTF8')::jsonb;
        actor_id:=(actor->>'id')::uuid;
    end if;
    select full_name into actor_name from public.admin_users where auth_user_id=actor_id and role='Admin' and status='Active';
    if actor_name is null then raise exception 'Active Admin access required' using errcode='42501'; end if;
    if p_approve is null or length(coalesce(p_note,''))>2000 or (not p_approve and nullif(btrim(p_note),'') is null) then
        raise exception 'Provide a reason when rejecting (up to 2000 characters)' using errcode='22023'; end if;
    select * into vehicle from public.vehicle_plate_registry where id=p_id for update;
    if vehicle.id is null then raise exception 'Vehicle not found' using errcode='P0002'; end if;
    if vehicle.updated_at is distinct from p_expected_updated_at or vehicle.verification_status<>'Pending' then
        raise exception 'Registration changed. Refresh before reviewing.' using errcode='40001'; end if;
    if p_approve and (vehicle.or_document_path is null or vehicle.cr_document_path is null or
        not exists(select 1 from storage.objects where bucket_id='vehicle-registration-documents' and name=vehicle.or_document_path) or
        not exists(select 1 from storage.objects where bucket_id='vehicle-registration-documents' and name=vehicle.cr_document_path)) then
        raise exception 'Both OR and CR documents are required before approval' using errcode='22023'; end if;
    update public.vehicle_plate_registry set verification_status=case when p_approve then 'Approved' else 'Rejected' end,
        reviewed_by=actor_id,reviewed_at=now(),review_note=nullif(btrim(p_note),'') where id=p_id;
    insert into public.audit_logs(actor_id,actor_name,actor_role,action,entity_type,entity_id,details)
    values(actor_id,actor_name,'Admin',case when p_approve then 'vehicle.registration_approved' else 'vehicle.registration_rejected' end,
        'vehicle_plate_registry',p_id::text,jsonb_build_object('note',nullif(btrim(p_note),''),'plate_number',vehicle.plate_number));
    return p_id;
end $$;
revoke all on function public.review_resident_vehicle(uuid,boolean,timestamptz,text) from public,anon;
grant execute on function public.review_resident_vehicle(uuid,boolean,timestamptz,text) to authenticated,service_role;

commit;
