begin;
create table public.incident_report_links (
    id uuid primary key default gen_random_uuid(),
    incident_id uuid not null references public.incident_reports(id) on delete restrict,
    primary_incident_id uuid not null references public.incident_reports(id) on delete restrict,
    linked_by uuid not null references auth.users(id), linked_at timestamptz not null default now(),
    reason text not null check(length(btrim(reason)) between 1 and 2000),
    unlinked_at timestamptz, unlinked_by uuid references auth.users(id), unlink_reason text,
    check(incident_id<>primary_incident_id)
);
create unique index incident_one_primary on public.incident_report_links(incident_id) where unlinked_at is null;
create index incident_link_group on public.incident_report_links(primary_incident_id) where unlinked_at is null;
create index incident_link_history on public.incident_report_links(incident_id,linked_at desc);
create table public.incident_duplicate_dismissals (
    first_id uuid not null references public.incident_reports(id), second_id uuid not null references public.incident_reports(id),
    reviewed_by uuid not null references auth.users(id), reviewed_at timestamptz not null default now(),
    reason text not null check(length(btrim(reason)) between 1 and 2000),
    primary key(first_id,second_id), check(first_id<second_id)
);
alter table public.incident_report_links enable row level security;
alter table public.incident_duplicate_dismissals enable row level security;
revoke all on public.incident_report_links,public.incident_duplicate_dismissals from public,anon,authenticated,service_role;
grant select on public.incident_report_links,public.incident_duplicate_dismissals to authenticated,service_role;
create policy incident_link_admin_read on public.incident_report_links for select to authenticated using((select personnel_private.is_admin()));
create policy incident_duplicate_admin_read on public.incident_duplicate_dismissals for select to authenticated using((select personnel_private.is_admin()));

create function public.manage_incident_link(p_incident_id uuid,p_primary_id uuid,p_action text,p_reason text,p_expected_primary_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=auth.uid(); actor jsonb; actor_name text; child public.incident_reports%rowtype; parent public.incident_reports%rowtype;
    previous public.incident_report_links%rowtype; link_id uuid;
begin
    if auth.role()='service_role' then
        actor:=coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
        actor:=convert_from(decode(actor->>'x-audit-actor','base64'),'UTF8')::jsonb; actor_id:=(actor->>'id')::uuid;
    end if;
    select full_name into actor_name from public.admin_users where auth_user_id=actor_id and role='Admin' and status='Active';
    if actor_name is null then raise exception 'Active Admin access required' using errcode='42501'; end if;
    if p_action is null or p_action not in ('link','unlink','separate') or p_reason is null or length(btrim(p_reason)) not between 1 and 2000
        or p_incident_id is null or p_primary_id is null or p_incident_id=p_primary_id then raise exception 'Select two different incidents and give a reason'; end if;
    -- Serialize graph edits; all status/assignment work still locks report rows.
    perform pg_advisory_xact_lock(20261026,1);
    select * into parent from public.incident_reports where id=p_primary_id for update;
    select * into child from public.incident_reports where id=p_incident_id for update;
    if parent.id is null or child.id is null then raise exception 'Incident not found' using errcode='P0002'; end if;
    if child.archived_at is not null or parent.archived_at is not null or lower(child.status::text) in ('completed','cancelled','canceled')
        or lower(parent.status::text) in ('completed','cancelled','canceled') then raise exception 'Link changes require two open, unarchived incidents'; end if;
    select * into previous from public.incident_report_links where incident_id=p_incident_id and unlinked_at is null;
    if previous.primary_incident_id is distinct from p_expected_primary_id then raise exception 'Incident link changed. Refresh before saving.' using errcode='40001'; end if;
    if p_action='separate' then
        if previous.id is not null then raise exception 'Unlink this report before marking it as separate'; end if;
        insert into public.incident_duplicate_dismissals(first_id,second_id,reviewed_by,reason)
        values(least(p_incident_id,p_primary_id),greatest(p_incident_id,p_primary_id),actor_id,btrim(p_reason))
        on conflict(first_id,second_id) do update set reviewed_by=excluded.reviewed_by,reviewed_at=now(),reason=excluded.reason;
    elsif p_action='unlink' then
        if previous.id is null or previous.primary_incident_id<>p_primary_id then raise exception 'This link no longer exists' using errcode='40001'; end if;
        update public.incident_report_links set unlinked_at=now(),unlinked_by=actor_id,unlink_reason=btrim(p_reason) where id=previous.id;
        update public.incident_reports set status='Received' where id=p_incident_id;
    else
        if previous.id is not null then raise exception 'Unlink the report before choosing another primary incident'; end if;
        if exists(select 1 from public.incident_report_links where unlinked_at is null and (incident_id=p_primary_id or primary_incident_id=p_incident_id)) then
            raise exception 'Choose an independent primary incident. Linked groups cannot be nested.'; end if;
        if exists(select 1 from public.employee_incident_updates where request_id=p_primary_id and review_status='Pending') then
            raise exception 'Review the primary incident pending completion before adding another report'; end if;
        insert into public.incident_report_links(incident_id,primary_incident_id,linked_by,reason)
        values(p_incident_id,p_primary_id,actor_id,btrim(p_reason)) returning id into link_id;
        -- Keep the history but retire the duplicate work; its pending review is superseded by the existing trigger.
        update public.incident_responder_assignments set ended_at=now(),ended_by=actor_id,end_reason='Linked to primary incident: '||p_primary_id::text
        where incident_id=p_incident_id and ended_at is null;
        update public.incident_reports set status=parent.status where id=p_incident_id;
        delete from public.incident_duplicate_dismissals where first_id=least(p_incident_id,p_primary_id) and second_id=greatest(p_incident_id,p_primary_id);
    end if;
    insert into public.audit_logs(actor_id,actor_name,actor_role,action,entity_type,entity_id,details)
    values(actor_id,actor_name,'Admin','incident.link_'||p_action,'incident_reports',p_incident_id::text,
        jsonb_build_object('primary_incident_id',p_primary_id,'reason',p_reason,'link_id',coalesce(link_id,previous.id)));
    return jsonb_build_object('incident_id',p_incident_id,'primary_incident_id',case when p_action='link' then p_primary_id end);
end $$;
revoke all on function public.manage_incident_link(uuid,uuid,text,text,uuid) from public;
grant execute on function public.manage_incident_link(uuid,uuid,text,text,uuid) to authenticated,service_role;

create function personnel_private.guard_linked_incident_assignment() returns trigger language plpgsql security definer set search_path='' as $$
begin
    perform 1 from public.incident_reports where id=new.incident_id for update;
    if new.ended_at is null and exists(select 1 from public.incident_report_links where incident_id=new.incident_id and unlinked_at is null) then
        raise exception 'Assign the responder on the primary incident instead' using errcode='40001'; end if;
    return new;
end $$;
revoke all on function personnel_private.guard_linked_incident_assignment() from public;
create trigger guard_linked_incident_assignment before insert or update on public.incident_responder_assignments
    for each row execute function personnel_private.guard_linked_incident_assignment();

create function personnel_private.guard_linked_incident_status() returns trigger language plpgsql security definer set search_path='' as $$
declare parent_status text; actor_id uuid:=auth.uid(); actor jsonb;
begin
    if new.status::text='Completed' and old.status::text is distinct from 'Completed'
        and exists(select 1 from public.incident_report_links where unlinked_at is null and (incident_id=new.id or primary_incident_id=new.id)) then
        if auth.role()='service_role' then
            actor:=coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
            actor:=convert_from(decode(actor->>'x-audit-actor','base64'),'UTF8')::jsonb; actor_id:=(actor->>'id')::uuid;
        end if;
        if not exists(select 1 from public.admin_users where auth_user_id=actor_id and role='Admin' and status='Active') then
            raise exception 'Admin verification is required to complete linked incidents' using errcode='42501'; end if;
    end if;
    select i.status::text into parent_status from public.incident_report_links l join public.incident_reports i on i.id=l.primary_incident_id
        where l.incident_id=new.id and l.unlinked_at is null;
    if parent_status is not null and new.status::text is distinct from parent_status then
        raise exception 'Update the primary incident status, or unlink this report first' using errcode='40001'; end if;
    return new;
end $$;
revoke all on function personnel_private.guard_linked_incident_status() from public;
create trigger guard_linked_incident_status before update of status on public.incident_reports
    for each row execute function personnel_private.guard_linked_incident_status();

create function personnel_private.sync_linked_incident_status() returns trigger language plpgsql security definer set search_path='' as $$
begin
    if new.status is distinct from old.status then
        update public.incident_reports i set status=new.status from public.incident_report_links l
        where l.primary_incident_id=new.id and l.incident_id=i.id and l.unlinked_at is null and i.status is distinct from new.status;
    end if;
    return new;
end $$;
revoke all on function personnel_private.sync_linked_incident_status() from public;
create trigger sync_linked_incident_status after update of status on public.incident_reports
    for each row execute function personnel_private.sync_linked_incident_status();

create function personnel_private.incident_related_reports(p_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
    select coalesce(jsonb_agg(personnel_private.incident_employee_projection(to_jsonb(i)) || jsonb_build_object('id',i.id) order by l.linked_at),'[]'::jsonb)
    from public.incident_report_links l join public.incident_reports i on i.id=l.incident_id
    where l.primary_incident_id=p_id and l.unlinked_at is null;
$$;
revoke all on function personnel_private.incident_related_reports(uuid) from public;

create or replace function personnel_private.capture_closed_employee_incident() returns trigger
language plpgsql security definer set search_path='' as $$
declare incident jsonb;
begin
    if old.ended_at is null and new.ended_at is not null and new.end_reason in ('Incident Completed','Incident Cancelled','Incident Canceled') then
        select to_jsonb(i) into incident from public.incident_reports i where id=new.incident_id;
        if lower(incident->>'status') in ('completed','cancelled','canceled') then
            new.closed_incident:=personnel_private.incident_employee_projection(incident) || jsonb_build_object('related_reports',personnel_private.incident_related_reports(new.incident_id));
        end if;
    end if;
    return new;
end $$;

create or replace function public.get_employee_incidents(p_incident_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare eid uuid := personnel_private.own_employee_id(); result jsonb;
begin
    if eid is null then raise exception 'Active employee access required' using errcode='42501'; end if;
    select coalesce(jsonb_agg(task order by assigned_at desc),'[]'::jsonb) into result from (
        select distinct on (a.incident_id) a.assigned_at,
            (case when a.ended_at is null then personnel_private.incident_employee_projection(to_jsonb(i)) || jsonb_build_object('related_reports',personnel_private.incident_related_reports(i.id)) else a.closed_incident end)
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
