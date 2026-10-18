begin;

create or replace function public.reset_vehicle_verification() returns trigger
language plpgsql set search_path='' as $$
begin
    if row(new.plate_number,new.full_name,new.unit_number,new.resident_type,new.resident_user_id,new.or_document_path,new.cr_document_path)
        is distinct from row(old.plate_number,old.full_name,old.unit_number,old.resident_type,old.resident_user_id,old.or_document_path,old.cr_document_path) then
        new.verification_status:=case when new.resident_type='Visitor' and new.resident_user_id is null then 'Approved' else 'Pending' end;
        new.reviewed_by:=null; new.reviewed_at:=null; new.review_note:=null;
    end if;
    new.updated_at:=clock_timestamp();
    return new;
end $$;

-- Approved represents eligibility for matching for visitors, not an Admin review.
-- Existing standalone visitor records follow the same no-verification rule.
update public.vehicle_plate_registry set verification_status='Approved',reviewed_by=null,reviewed_at=null,review_note=null
where resident_type='Visitor' and resident_user_id is null and verification_status<>'Approved';

create function public.register_staff_vehicle(p_type text,p_plate text,p_name text,p_unit text,p_notes text default null,
    p_resident_id uuid default null,p_or_path text default null,p_cr_path text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=auth.uid(); actor jsonb; actor_name text; actor_role text; result_id uuid;
    plate text:=regexp_replace(upper(p_plate),'[[:space:]-]','','g'); doc text; kind text;
begin
    if auth.role()='service_role' then
        actor:=coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
        actor:=convert_from(decode(actor->>'x-audit-actor','base64'),'UTF8')::jsonb; actor_id:=(actor->>'id')::uuid;
    end if;
    select full_name,role into actor_name,actor_role from public.admin_users
        where auth_user_id=actor_id and role in ('Admin','Security') and status='Active';
    if actor_name is null then raise exception 'Active Admin or Security access required' using errcode='42501'; end if;
    if p_type is null or p_type not in ('Resident','Visitor') or plate is null or plate !~ '^[A-Z0-9]{4,10}$'
        or p_name is null or length(btrim(p_name)) not between 2 and 150 or length(coalesce(p_unit,''))>100 or length(coalesce(p_notes,''))>2000 then
        raise exception 'Invalid vehicle details' using errcode='22023'; end if;
    if p_type='Resident' then
        if p_resident_id is null or not exists(select 1 from public.admin_users where auth_user_id=p_resident_id and role='Resident' and status='Active') then
            raise exception 'Select an active resident account' using errcode='22023'; end if;
        if nullif(btrim(p_unit),'') is null or p_or_path is null or p_cr_path is null then raise exception 'Resident address, OR and CR are required' using errcode='22023'; end if;
        foreach kind in array array['or','cr'] loop
            doc:=case when kind='or' then p_or_path else p_cr_path end;
            if split_part(doc,'/',1)<>p_resident_id::text or doc !~ ('^[^/]+/[a-zA-Z0-9-]+/'||kind||'\.(jpg|png)$') then
                raise exception 'Invalid resident document path' using errcode='42501'; end if;
            if not exists(select 1 from storage.objects where bucket_id='vehicle-registration-documents' and name=doc
                and metadata->>'mimetype' in ('image/jpeg','image/png') and (metadata->>'size')::bigint between 1 and 5242880) then
                raise exception 'Upload valid OR and CR photos (up to 5 MB)' using errcode='22023'; end if;
        end loop;
    elsif p_resident_id is not null or p_or_path is not null or p_cr_path is not null then
        raise exception 'Visitor registrations cannot replace resident accounts or documents' using errcode='22023';
    end if;
    -- The duplicate guard rejects existing plates instead of silently overwriting ownership.
    insert into public.vehicle_plate_registry(full_name,resident_type,unit_number,plate_number,notes,resident_user_id,
        or_document_path,cr_document_path,verification_status)
    values(btrim(p_name),p_type,nullif(btrim(p_unit),''),plate,nullif(btrim(p_notes),''),p_resident_id,p_or_path,p_cr_path,
        case when p_type='Visitor' then 'Approved' else 'Pending' end) returning id into result_id;
    insert into public.audit_logs(actor_id,actor_name,actor_role,action,entity_type,entity_id,details)
    values(actor_id,actor_name,actor_role,'vehicle.staff_registered','vehicle_plate_registry',result_id::text,
        jsonb_build_object('plate_number',plate,'resident_type',p_type,'resident_user_id',p_resident_id));
    return result_id;
end $$;
revoke all on function public.register_staff_vehicle(text,text,text,text,text,uuid,text,text) from public,anon;
grant execute on function public.register_staff_vehicle(text,text,text,text,text,uuid,text,text) to service_role;

commit;
