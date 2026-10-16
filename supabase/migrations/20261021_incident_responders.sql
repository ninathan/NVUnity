begin;

-- Reuse employee accounts and the existing specialization model.
insert into public.employee_specializations(name) values ('Incident Responder') on conflict do nothing;

create table public.incident_responder_assignments (
    id uuid primary key default gen_random_uuid(),
    incident_id uuid not null references public.incident_reports(id) on delete restrict,
    employee_id uuid not null references public.employees(id) on delete restrict,
    assigned_by uuid not null references auth.users(id) on delete restrict,
    assigned_at timestamptz not null default now(),
    assignment_note text check (length(assignment_note) <= 2000),
    ended_at timestamptz,
    ended_by uuid references auth.users(id) on delete restrict,
    end_reason text check (length(end_reason) <= 2000)
);
create unique index incident_one_current_responder on public.incident_responder_assignments(incident_id) where ended_at is null;
create index incident_responder_history on public.incident_responder_assignments(incident_id, assigned_at desc);
create index incident_responder_employee on public.incident_responder_assignments(employee_id) where ended_at is null;
alter table public.incident_responder_assignments enable row level security;
revoke all on public.incident_responder_assignments from public, anon, authenticated, service_role;
grant select on public.incident_responder_assignments to authenticated, service_role;
create policy incident_assignment_admin_read on public.incident_responder_assignments for select to authenticated
    using ((select personnel_private.is_admin()));

create function public.assign_incident_responder(p_incident_id uuid, p_employee_id uuid, p_expected_assignment_id uuid, p_note text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor_id uuid := auth.uid(); actor_name text; actor jsonb; incident_status text; archived timestamptz;
    previous public.incident_responder_assignments%rowtype; person public.employees%rowtype; result_id uuid;
begin
    if auth.role() = 'service_role' then
        actor := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
        actor := convert_from(decode(actor->>'x-audit-actor', 'base64'), 'UTF8')::jsonb;
        actor_id := (actor->>'id')::uuid;
    end if;
    select full_name into actor_name from public.admin_users where auth_user_id=actor_id and role='Admin' and status='Active';
    if actor_name is null then raise exception 'Active Admin access required' using errcode='42501'; end if;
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
        values(actor_id,actor_name,'Admin','incident.responder_changed','incident_reports',p_incident_id::text,
            jsonb_build_object('previous_assignment_id',previous.id,'assignment_id',result_id,'employee_id',p_employee_id,'note',p_note));
    end if;
    return result_id;
end $$;
revoke all on function public.assign_incident_responder(uuid,uuid,uuid,text) from public;
grant execute on function public.assign_incident_responder(uuid,uuid,uuid,text) to authenticated, service_role;

create function personnel_private.close_incident_assignments() returns trigger language plpgsql security definer set search_path='' as $$
begin
    if lower(new.status::text) in ('completed','cancelled','canceled') or new.archived_at is not null then
        update public.incident_responder_assignments set ended_at=now(),
            end_reason=case when new.archived_at is not null then 'Incident archived' else 'Incident ' || new.status::text end
        where incident_id=new.id and ended_at is null;
    end if;
    return new;
end $$;
revoke all on function personnel_private.close_incident_assignments() from public;
create trigger close_incident_responder after update of status, archived_at on public.incident_reports
    for each row execute function personnel_private.close_incident_assignments();

create or replace view public.employee_availability with (security_invoker = true) as
select e.id as employee_id,
    (select count(*) from public.service_request_assignments a where a.employee_id = e.id and a.ended_at is null) + (select count(*) from public.incident_responder_assignments a where a.employee_id = e.id and a.ended_at is null) as active_assignments,
    case
        when e.employment_status <> 'Active' then 'Unavailable'
        when exists (select 1 from public.employee_unavailable_periods u where u.employee_id = e.id
            and now() >= u.starts_at and now() < u.ends_at) then 'Unavailable'
        when e.availability_override is not null then e.availability_override
        when not exists (select 1 from public.employee_working_hours h where h.employee_id = e.id
            and h.iso_weekday = extract(isodow from now() at time zone e.timezone)
            and (now() at time zone e.timezone)::time >= h.start_time
            and (now() at time zone e.timezone)::time < h.end_time) then 'Off Duty'
        when exists (select 1 from public.service_request_assignments a where a.employee_id = e.id and a.ended_at is null
            and (a.scheduled_start is null or (now() >= a.scheduled_start and now() < a.scheduled_end))) then 'Busy'
        when exists (select 1 from public.incident_responder_assignments a where a.employee_id = e.id and a.ended_at is null) then 'Busy'
        else 'Available'
    end as availability
from public.employees e;

commit;
