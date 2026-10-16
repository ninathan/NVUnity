begin;
-- Security can dispatch and verify incident responders; employee administration stays Admin-only.


create or replace function public.assign_incident_responder(p_incident_id uuid, p_employee_id uuid, p_expected_assignment_id uuid, p_note text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor_id uuid := auth.uid(); actor_name text; actor_role text; actor jsonb; incident_status text; archived timestamptz;
    previous public.incident_responder_assignments%rowtype; person public.employees%rowtype; result_id uuid;
begin
    if auth.role() = 'service_role' then
        actor := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
        actor := convert_from(decode(actor->>'x-audit-actor', 'base64'), 'UTF8')::jsonb;
        actor_id := (actor->>'id')::uuid;
    end if;
    select full_name, role into actor_name, actor_role from public.admin_users where auth_user_id=actor_id and role in ('Admin','Security') and status='Active';
    if actor_name is null then raise exception 'Active Admin or Security access required' using errcode='42501'; end if;
    if length(p_note) > 2000 then raise exception 'Note must be at most 2000 characters'; end if;
    select status, archived_at into incident_status, archived from public.incident_reports where id=p_incident_id for update;
    if not found then raise exception 'Incident report not found' using errcode='P0002'; end if;
    if archived is not null or lower(incident_status) in ('completed','cancelled','canceled') then raise exception 'Cannot change the responder for a closed or archived incident'; end if;
    select * into previous from public.incident_responder_assignments where incident_id=p_incident_id and ended_at is null for update;
    if previous.id is distinct from p_expected_assignment_id then raise exception 'Assignment changed. Refresh before saving.' using errcode='40001'; end if;
    if p_employee_id is not null then
        select * into person from public.employees where id=p_employee_id for update;
        if person.id is null or person.employment_status <> 'Active' then raise exception 'Select an active incident responder'; end if;
        if not exists(select 1 from public.employee_specialization_links l join public.employee_specializations s on s.id=l.specialization_id
            where l.employee_id=p_employee_id and lower(btrim(s.name))='incident responder') then raise exception 'Employee is not an incident responder'; end if;
    end if;
    if previous.employee_id is not distinct from p_employee_id then return previous.id; end if;
    if previous.id is not null then
        if nullif(btrim(p_note),'') is null then raise exception 'Add a reason for reassignment or removal'; end if;
        update public.incident_responder_assignments set ended_at=now(), ended_by=actor_id, end_reason=btrim(p_note) where id=previous.id;
    end if;
    if p_employee_id is not null then
        insert into public.incident_responder_assignments(incident_id,employee_id,assigned_by,assignment_note)
        values(p_incident_id,p_employee_id,actor_id,nullif(btrim(p_note),'')) returning id into result_id;
    end if;
    if previous.id is not null or result_id is not null then
        insert into public.audit_logs(actor_id,actor_name,actor_role,action,entity_type,entity_id,details)
        values(actor_id,actor_name,actor_role,'incident.responder_changed','incident_reports',p_incident_id::text,
            jsonb_build_object('previous_assignment_id',previous.id,'assignment_id',result_id,'employee_id',p_employee_id,'note',p_note));
    end if;
    return result_id;
end $$;

create or replace function public.review_incident_work(p_update_id uuid,p_approve boolean,p_note text default null,p_incident_id uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=auth.uid(); actor jsonb; actor_name text; actor_role text; u public.employee_incident_updates%rowtype;
    a public.incident_responder_assignments%rowtype; incident_status text; archived timestamptz;
begin
    if auth.role()='service_role' then
        actor:=coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
        actor:=convert_from(decode(actor->>'x-audit-actor','base64'),'UTF8')::jsonb; actor_id:=(actor->>'id')::uuid;
    end if;
    select full_name, role into actor_name, actor_role from public.admin_users where auth_user_id=actor_id and role in ('Admin','Security') and status='Active';
    if actor_name is null then raise exception 'Active Admin or Security access required' using errcode='42501'; end if;
    if p_approve is null or length(coalesce(p_note,''))>2000 then raise exception 'Invalid review'; end if;
    if not p_approve and nullif(btrim(p_note),'') is null then raise exception 'Explain why this update was rejected'; end if;
    select * into u from public.employee_incident_updates where id=p_update_id;
    if u.id is null then raise exception 'Update not found' using errcode='P0002'; end if;
    if p_approve and u.request_id is distinct from p_incident_id then raise exception 'Update does not belong to this incident' using errcode='42501'; end if;
    select status,archived_at into incident_status,archived from public.incident_reports where id=u.request_id for update;
    select * into a from public.incident_responder_assignments where id=u.assignment_id for update;
    select * into u from public.employee_incident_updates where id=p_update_id for update;
    -- A retry of a successfully verified resolution can continue PDF delivery.
    if p_approve and u.review_status='Approved' and incident_status='Completed' and a.closed_incident is not null and archived is null then
        return jsonb_build_object('request_id',u.request_id,'source','incident','status','Completed','approved',true);
    end if;
    if u.review_status<>'Pending' then raise exception 'This update is no longer pending. Refresh the list.' using errcode='40001'; end if;
    if p_approve then
        if a.ended_at is not null or a.employee_id<>u.employee_id or archived is not null or lower(incident_status) in ('completed','cancelled','canceled')
            or incident_status is distinct from u.previous_status then raise exception 'Incident or assignment changed. Reject this update and request a new submission.' using errcode='40001'; end if;
        perform 1 from public.employees where id=u.employee_id and employment_status='Active' for share;
        if not found then raise exception 'Responder is no longer active. Reject this update.' using errcode='40001'; end if;
    end if;
    update public.employee_incident_updates set review_status=case when p_approve then 'Approved' else 'Rejected' end,
        reviewed_at=now(),reviewed_by=actor_id,review_note=nullif(btrim(p_note),'') where id=u.id;
    update public.incident_responder_assignments set work_status=case when p_approve then 'Completed' else 'In Progress' end where id=a.id and ended_at is null;
    if p_approve then update public.incident_reports set status='Completed' where id=u.request_id; incident_status:='Completed'; end if;
    insert into public.audit_logs(actor_id,actor_name,actor_role,action,entity_type,entity_id,details)
    values(actor_id,actor_name,actor_role,case when p_approve then 'incident.update_approved' else 'incident.update_rejected' end,'incident_reports',u.request_id::text,jsonb_build_object('update_id',u.id,'note',p_note));
    return jsonb_build_object('request_id',u.request_id,'source','incident','status',incident_status,'approved',p_approve);
end $$;

create or replace function personnel_private.guard_linked_incident_status() returns trigger language plpgsql security definer set search_path='' as $$
declare parent_status text; actor_id uuid:=auth.uid(); actor jsonb;
begin
    if new.status::text='Completed' and old.status::text is distinct from 'Completed'
        and exists(select 1 from public.incident_report_links where unlinked_at is null and (incident_id=new.id or primary_incident_id=new.id)) then
        if auth.role()='service_role' then
            actor:=coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
            actor:=convert_from(decode(actor->>'x-audit-actor','base64'),'UTF8')::jsonb; actor_id:=(actor->>'id')::uuid;
        end if;
        if not exists(select 1 from public.admin_users where auth_user_id=actor_id and role in ('Admin','Security') and status='Active') then
            raise exception 'Admin or Security verification is required to complete linked incidents' using errcode='42501'; end if;
    end if;
    select i.status::text into parent_status from public.incident_report_links l join public.incident_reports i on i.id=l.primary_incident_id
        where l.incident_id=new.id and l.unlinked_at is null;
    if parent_status is not null and new.status::text is distinct from parent_status then
        raise exception 'Update the primary incident status, or unlink this report first' using errcode='40001'; end if;
    return new;
end $$;

commit;
