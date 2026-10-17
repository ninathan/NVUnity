begin;

create function public.remove_registered_vehicle(p_id uuid,p_expected_updated_at timestamptz)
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
    select * into vehicle from public.vehicle_plate_registry where id=p_id for update;
    if vehicle.id is null then raise exception 'Registration no longer exists' using errcode='P0002'; end if;
    if vehicle.verification_status<>'Approved' or vehicle.updated_at is distinct from p_expected_updated_at then
        raise exception 'Registration changed. Refresh before removing.' using errcode='40001'; end if;
    insert into public.audit_logs(actor_id,actor_name,actor_role,action,entity_type,entity_id,details)
    values(actor_id,actor_name,'Admin','vehicle.registration_removed','vehicle_plate_registry',p_id::text,
        jsonb_build_object('registration',to_jsonb(vehicle)));
    delete from public.vehicle_plate_registry where id=p_id;
    -- Keep camera detections, private documents and the audited registration snapshot.
    return p_id;
end $$;
revoke all on function public.remove_registered_vehicle(uuid,timestamptz) from public,anon;
grant execute on function public.remove_registered_vehicle(uuid,timestamptz) to authenticated,service_role;

commit;
