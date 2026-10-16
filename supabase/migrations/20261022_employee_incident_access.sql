begin;

-- Incident details are exposed only through the scoped projection below.
alter table public.incident_reports enable row level security;
create policy employee_incident_boundary on public.incident_reports as restrictive for all to authenticated
    using (not (select personnel_private.is_employee_account()))
    with check (not (select personnel_private.is_employee_account()));

alter table public.incident_responder_assignments add column closed_incident jsonb;
create function personnel_private.incident_employee_projection(r jsonb) returns jsonb
language sql immutable set search_path='' as $$
    select jsonb_build_object('incident_code',r->>'incident_code','incident_type',r->>'incident_type',
        'description',r->>'description','location',r->>'location','occurred_at',r->>'occurred_at','status',r->>'status');
$$;
revoke all on function personnel_private.incident_employee_projection(jsonb) from public;

create function personnel_private.capture_closed_employee_incident() returns trigger
language plpgsql security definer set search_path='' as $$
declare incident jsonb;
begin
    if old.ended_at is null and new.ended_at is not null and new.end_reason in ('Incident Completed','Incident Cancelled','Incident Canceled') then
        select to_jsonb(i) into incident from public.incident_reports i where id=new.incident_id;
        if lower(incident->>'status') in ('completed','cancelled','canceled') then
            new.closed_incident := personnel_private.incident_employee_projection(incident);
        end if;
    end if;
    return new;
end $$;
revoke all on function personnel_private.capture_closed_employee_incident() from public;
create trigger capture_closed_employee_incident before update of ended_at on public.incident_responder_assignments
    for each row execute function personnel_private.capture_closed_employee_incident();

-- Recover previously closed assignments when the incident still has that status.
update public.incident_responder_assignments a set closed_incident=personnel_private.incident_employee_projection(to_jsonb(i))
from public.incident_reports i where a.incident_id=i.id and a.ended_at is not null
    and a.end_reason='Incident ' || i.status::text and lower(i.status::text) in ('completed','cancelled','canceled');

create function public.get_employee_incidents(p_incident_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare eid uuid := personnel_private.own_employee_id(); result jsonb;
begin
    if eid is null then raise exception 'Active employee access required' using errcode='42501'; end if;
    select coalesce(jsonb_agg(task order by assigned_at desc),'[]'::jsonb) into result from (
        select distinct on (a.incident_id) a.assigned_at,
            (case when a.ended_at is null then personnel_private.incident_employee_projection(to_jsonb(i)) else a.closed_incident end)
            || jsonb_build_object('id',a.incident_id,'assignment_id',a.id,'assigned_at',a.assigned_at,
                'assignment_note',a.assignment_note,'closed_at',a.ended_at) as task
        from public.incident_responder_assignments a join public.incident_reports i on i.id=a.incident_id
        where a.employee_id=eid and (p_incident_id is null or a.incident_id=p_incident_id)
            and ((a.ended_at is null and i.archived_at is null) or a.closed_incident is not null)
        order by a.incident_id,a.assigned_at desc,a.id desc
    ) tasks;
    return result;
end $$;
revoke all on function public.get_employee_incidents(uuid) from public;
grant execute on function public.get_employee_incidents(uuid) to authenticated;
commit;
