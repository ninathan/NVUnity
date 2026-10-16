begin;
alter table public.incident_responder_assignments add column work_status text not null default 'Assigned'
    check (work_status in ('Assigned','Accepted','In Progress','Awaiting verification','Completed'));

create table public.employee_incident_updates (
    id uuid primary key default gen_random_uuid(),
    assignment_id uuid not null references public.incident_responder_assignments(id) on delete restrict,
    employee_id uuid not null references public.employees(id) on delete restrict,
    request_id uuid not null references public.incident_reports(id) on delete restrict,
    request_source text not null default 'incident' check (request_source='incident'),
    request_code text,
    previous_status text not null,
    proposed_status text not null check (proposed_status in ('Accepted','In Progress','Progress update','Completed')),
    employee_note text not null check (length(btrim(employee_note)) between 1 and 2000),
    review_status text not null check (review_status in ('Recorded','Pending','Approved','Rejected','Superseded')),
    submitted_at timestamptz not null default now(),
    reviewed_at timestamptz,
    reviewed_by uuid references auth.users(id) on delete restrict,
    review_note text check (length(review_note)<=2000)
);
create unique index incident_update_pending on public.employee_incident_updates(request_id) where review_status='Pending';
create index incident_updates_employee on public.employee_incident_updates(employee_id,submitted_at desc);
create index incident_updates_request on public.employee_incident_updates(request_id,submitted_at desc);
create index incident_updates_assignment on public.employee_incident_updates(assignment_id);
create index incident_updates_reviewer on public.employee_incident_updates(reviewed_by);
alter table public.employee_incident_updates enable row level security;
revoke all on public.employee_incident_updates from public, anon, authenticated, service_role;
grant select on public.employee_incident_updates to authenticated, service_role;
create policy incident_updates_read on public.employee_incident_updates for select to authenticated
    using ((select personnel_private.is_admin()) or employee_id=(select personnel_private.own_employee_id()));

create function public.record_incident_work(p_incident_id uuid,p_action text,p_note text) returns uuid
language plpgsql security definer set search_path='' as $$
declare eid uuid:=personnel_private.own_employee_id(); a public.incident_responder_assignments%rowtype;
    incident jsonb; employee_name text; result_id uuid;
begin
    if eid is null then raise exception 'Active employee access required' using errcode='42501'; end if;
    if p_action is null or p_action not in ('Accepted','In Progress','Progress update','Completed')
        or p_note is null or length(btrim(p_note)) not between 1 and 2000 then raise exception 'Choose a work action and add a remark (1-2000 characters)'; end if;
    select to_jsonb(i) into incident from public.incident_reports i where id=p_incident_id for update;
    select * into a from public.incident_responder_assignments where incident_id=p_incident_id and employee_id=eid and ended_at is null for update;
    if incident is null or a.id is null then raise exception 'Incident not assigned to you' using errcode='42501'; end if;
    select full_name into employee_name from public.employees where id=eid and employment_status='Active' for share;
    if employee_name is null or not exists(select 1 from public.employee_specialization_links l join public.employee_specializations s on s.id=l.specialization_id
        where l.employee_id=eid and lower(btrim(s.name))='incident responder') then raise exception 'Active responder access required' using errcode='42501'; end if;
    if incident->>'archived_at' is not null or lower(incident->>'status') in ('completed','cancelled','canceled') then raise exception 'Incident is closed or archived'; end if;
    if exists(select 1 from public.employee_incident_updates where assignment_id=a.id and review_status='Pending') then raise exception 'Wait for the pending admin review' using errcode='40001'; end if;
    if (p_action='Accepted' and a.work_status<>'Assigned') or (p_action='In Progress' and a.work_status<>'Accepted')
        or (p_action in ('Progress update','Completed') and a.work_status<>'In Progress') then raise exception 'Accept the assignment and start work before submitting progress or completion' using errcode='40001'; end if;
    insert into public.employee_incident_updates(assignment_id,employee_id,request_id,request_code,previous_status,proposed_status,employee_note,review_status)
    values(a.id,eid,p_incident_id,incident->>'incident_code',incident->>'status',p_action,btrim(p_note),case when p_action='Completed' then 'Pending' else 'Recorded' end) returning id into result_id;
    update public.incident_responder_assignments set work_status=case when p_action='Completed' then 'Awaiting verification' when p_action='Progress update' then 'In Progress' else p_action end where id=a.id;
    insert into public.audit_logs(actor_id,actor_name,actor_role,action,entity_type,entity_id,details)
    values(auth.uid(),employee_name,'Employee','incident.work_progress','incident_reports',p_incident_id::text,jsonb_build_object('update_id',result_id,'work_status',p_action));
    return result_id;
end $$;
revoke all on function public.record_incident_work(uuid,text,text) from public;
grant execute on function public.record_incident_work(uuid,text,text) to authenticated;

create function personnel_private.supersede_incident_updates() returns trigger
language plpgsql security definer set search_path='' as $$
begin
    if old.ended_at is null and new.ended_at is not null then
        update public.employee_incident_updates set review_status='Superseded',reviewed_at=now(),review_note='Assignment ended before verification.'
        where assignment_id=new.id and review_status='Pending';
    end if;
    return new;
end $$;
revoke all on function personnel_private.supersede_incident_updates() from public;
create trigger supersede_incident_updates after update of ended_at on public.incident_responder_assignments
    for each row execute function personnel_private.supersede_incident_updates();

create function public.review_incident_work(p_update_id uuid,p_approve boolean,p_note text default null,p_incident_id uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=auth.uid(); actor jsonb; actor_name text; u public.employee_incident_updates%rowtype;
    a public.incident_responder_assignments%rowtype; incident_status text; archived timestamptz;
begin
    if auth.role()='service_role' then
        actor:=coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
        actor:=convert_from(decode(actor->>'x-audit-actor','base64'),'UTF8')::jsonb; actor_id:=(actor->>'id')::uuid;
    end if;
    select full_name into actor_name from public.admin_users where auth_user_id=actor_id and role='Admin' and status='Active';
    if actor_name is null then raise exception 'Active Admin access required' using errcode='42501'; end if;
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
    values(actor_id,actor_name,'Admin',case when p_approve then 'incident.update_approved' else 'incident.update_rejected' end,'incident_reports',u.request_id::text,jsonb_build_object('update_id',u.id,'note',p_note));
    return jsonb_build_object('request_id',u.request_id,'source','incident','status',incident_status,'approved',p_approve);
end $$;
revoke all on function public.review_incident_work(uuid,boolean,text,uuid) from public;
grant execute on function public.review_incident_work(uuid,boolean,text,uuid) to service_role;

-- A pending responder completion must be explicitly verified, including when
-- staff use the pre-existing resolution endpoint rather than the review UI.
create function personnel_private.require_incident_verification() returns trigger
language plpgsql security definer set search_path='' as $$
begin
    if new.status::text='Completed' and old.status::text is distinct from 'Completed'
        and exists(select 1 from public.employee_incident_updates where request_id=new.id and review_status='Pending') then
        raise exception 'Verify the pending responder update before resolving this incident' using errcode='40001';
    end if;
    return new;
end $$;
revoke all on function personnel_private.require_incident_verification() from public;
create trigger require_incident_verification before update of status on public.incident_reports
    for each row execute function personnel_private.require_incident_verification();

create or replace function public.get_employee_incidents(p_incident_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare eid uuid := personnel_private.own_employee_id(); result jsonb;
begin
    if eid is null then raise exception 'Active employee access required' using errcode='42501'; end if;
    select coalesce(jsonb_agg(task order by assigned_at desc),'[]'::jsonb) into result from (
        select distinct on (a.incident_id) a.assigned_at,
            (case when a.ended_at is null then personnel_private.incident_employee_projection(to_jsonb(i)) else a.closed_incident end)
            || jsonb_build_object('id',a.incident_id,'assignment_id',a.id,'assigned_at',a.assigned_at,
                'assignment_note',a.assignment_note,'closed_at',a.ended_at, 'work_status',case when a.closed_incident->>'status'='Completed' then 'Completed' else a.work_status end) as task
        from public.incident_responder_assignments a join public.incident_reports i on i.id=a.incident_id
        where a.employee_id=eid and (p_incident_id is null or a.incident_id=p_incident_id)
            and ((a.ended_at is null and i.archived_at is null) or a.closed_incident is not null)
        order by a.incident_id,a.assigned_at desc,a.id desc
    ) tasks;
    return result;
end $$;

commit;
