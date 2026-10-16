begin;
create table public.employee_request_updates (
    id uuid primary key default gen_random_uuid(),
    assignment_id uuid not null references public.service_request_assignments(id) on delete restrict,
    employee_id uuid not null references public.employees(id) on delete restrict,
    request_id uuid not null,
    request_source text not null check (request_source in ('public', 'nv_admin')),
    request_code text,
    previous_status text not null,
    proposed_status text not null check (proposed_status in ('In Progress', 'Completed')),
    employee_note text not null check (length(btrim(employee_note)) between 1 and 2000),
    review_status text not null default 'Pending' check (review_status in ('Pending', 'Approved', 'Rejected', 'Superseded')),
    submitted_at timestamptz not null default now(),
    reviewed_at timestamptz,
    reviewed_by uuid references auth.users(id) on delete restrict,
    review_note text check (length(review_note) <= 2000)
);
create unique index employee_update_pending on public.employee_request_updates(request_source, request_id) where review_status = 'Pending';
create index employee_updates_own on public.employee_request_updates(employee_id, submitted_at desc);
create index employee_updates_assignment on public.employee_request_updates(assignment_id);
create index employee_updates_request on public.employee_request_updates(request_source, request_id, submitted_at desc);
create index employee_updates_reviewer on public.employee_request_updates(reviewed_by);
alter table public.employee_request_updates enable row level security;
revoke all on public.employee_request_updates from public, anon, authenticated, service_role;
grant select on public.employee_request_updates to authenticated, service_role;
create policy employee_update_read on public.employee_request_updates for select to authenticated
    using (employee_id = (select personnel_private.own_employee_id()) or (select personnel_private.is_admin()));

create function public.submit_employee_request_update(p_request_id uuid, p_source text, p_status text, p_note text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare eid uuid := personnel_private.own_employee_id(); a public.service_request_assignments%rowtype;
    current_status text; archived timestamptz; result_id uuid; employee_name text; reference text;
begin
    if eid is null then raise exception 'Active employee access required' using errcode = '42501'; end if;
    if p_source is null or p_source not in ('public', 'nv_admin') or to_regclass(format('%I.service_requests', p_source)) is null then
        raise exception 'Invalid request source'; end if;
    if p_status is null or p_status not in ('In Progress', 'Completed') or p_note is null or length(btrim(p_note)) not between 1 and 2000 then
        raise exception 'Choose a valid status and provide a work update (1–2000 characters)'; end if;
    execute format('select status, archived_at, request_code from %I.service_requests where id = $1 for update', p_source)
        into current_status, archived, reference using p_request_id;
    select * into a from public.service_request_assignments where employee_id = eid and ended_at is null
        and case when p_source = 'public' then service_request_id = p_request_id else admin_service_request_id = p_request_id end for update;
    if a.id is null or current_status is null then raise exception 'Request not assigned to you' using errcode = '42501'; end if;
    select full_name into employee_name from public.employees where id = eid and employment_status = 'Active' for share;
    if employee_name is null then raise exception 'Active employee access required' using errcode = '42501'; end if;
    if archived is not null or lower(current_status) in ('completed', 'cancelled', 'canceled') then raise exception 'Request is closed or archived'; end if;
    if lower(replace(current_status, '-', ' ')) = lower(p_status) then raise exception 'This is already the verified status'; end if;
    insert into public.employee_request_updates(assignment_id, employee_id, request_id, request_source, request_code, previous_status, proposed_status, employee_note)
    values (a.id, eid, p_request_id, p_source, reference, current_status, p_status, btrim(p_note)) returning id into result_id;
    insert into public.audit_logs(actor_id, actor_name, actor_role, action, entity_type, entity_id, details)
    values (auth.uid(), employee_name, 'Employee', 'service_request.update_submitted', 'service_requests', p_request_id::text,
        jsonb_build_object('update_id', result_id, 'source', p_source, 'proposed_status', p_status));
    return result_id;
end $$;
revoke all on function public.submit_employee_request_update(uuid, text, text, text) from public;
grant execute on function public.submit_employee_request_update(uuid, text, text, text) to authenticated;

-- Assignment replacement/closure invalidates unverified updates from its former assignee.
create function personnel_private.supersede_employee_updates() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
    if old.ended_at is null and new.ended_at is not null then
        update public.employee_request_updates set review_status = 'Superseded', reviewed_at = now(),
            review_note = 'Assignment ended before verification.' where assignment_id = new.id and review_status = 'Pending';
    end if;
    return new;
end $$;
revoke all on function personnel_private.supersede_employee_updates() from public;
create trigger supersede_employee_updates after update of ended_at on public.service_request_assignments
    for each row execute function personnel_private.supersede_employee_updates();

create function public.review_employee_request_update(p_update_id uuid, p_approve boolean, p_note text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare actor_id uuid := auth.uid(); actor jsonb; actor_name text; u public.employee_request_updates%rowtype;
    a public.service_request_assignments%rowtype; current_status text; archived timestamptz; next_status text;
begin
    if auth.role() = 'service_role' then
        actor := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
        actor := convert_from(decode(actor->>'x-audit-actor', 'base64'), 'UTF8')::jsonb;
        actor_id := (actor->>'id')::uuid;
    end if;
    select full_name into actor_name from public.admin_users where auth_user_id = actor_id and role = 'Admin' and status = 'Active';
    if actor_name is null then raise exception 'Active Admin access required' using errcode = '42501'; end if;
    if p_approve is null or length(coalesce(p_note, '')) > 2000 then raise exception 'Invalid review'; end if;
    if not p_approve and nullif(btrim(p_note), '') is null then raise exception 'Explain why this update was rejected'; end if;
    select * into u from public.employee_request_updates where id = p_update_id;
    if u.id is null then raise exception 'Update not found' using errcode = 'P0002'; end if;
    -- Same lock order as submission and assignment operations: request, assignment, update.
    execute format('select status, archived_at from %I.service_requests where id = $1 for update', u.request_source)
        into current_status, archived using u.request_id;
    select * into a from public.service_request_assignments where id = u.assignment_id for update;
    select * into u from public.employee_request_updates where id = p_update_id for update;
    if u.review_status <> 'Pending' then raise exception 'This update is no longer pending. Refresh the list.' using errcode = '40001'; end if;
    if p_approve then
        if a.ended_at is not null or a.employee_id <> u.employee_id or current_status is distinct from u.previous_status
            or archived is not null or lower(current_status) in ('completed', 'cancelled', 'canceled') then
            raise exception 'Request or assignment changed. Reject this update and ask for a new submission.' using errcode = '40001';
        end if;
        perform 1 from public.employees where id = u.employee_id and employment_status = 'Active' for share;
        if not found then raise exception 'Employee is no longer active. Reject this update.' using errcode = '40001'; end if;
    end if;
    update public.employee_request_updates set review_status = case when p_approve then 'Approved' else 'Rejected' end,
        reviewed_at = now(), reviewed_by = actor_id, review_note = nullif(btrim(p_note), '') where id = u.id;
    if p_approve then
        next_status := case when u.request_source = 'nv_admin' and u.proposed_status = 'In Progress' then 'In-Progress' else u.proposed_status end;
        execute format('update %I.service_requests set status = $1 where id = $2', u.request_source) using next_status, u.request_id;
    else next_status := current_status; end if;
    insert into public.audit_logs(actor_id, actor_name, actor_role, action, entity_type, entity_id, details)
    values (actor_id, actor_name, 'Admin', case when p_approve then 'service_request.update_approved' else 'service_request.update_rejected' end,
        'service_requests', u.request_id::text, jsonb_build_object('update_id', u.id, 'source', u.request_source, 'status', next_status, 'review_note', p_note));
    return jsonb_build_object('request_id', u.request_id, 'source', u.request_source, 'status', next_status, 'approved', p_approve);
end $$;
revoke all on function public.review_employee_request_update(uuid, boolean, text) from public;
grant execute on function public.review_employee_request_update(uuid, boolean, text) to authenticated, service_role;

-- Preserve only employee-visible request fields when verified work completes.
-- A later edit/reopening cannot change the employee's historical task details.
alter table public.service_request_assignments add column completed_request jsonb;
create function personnel_private.capture_completed_employee_task() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r jsonb; s text; rid uuid;
begin
    if old.ended_at is null and new.ended_at is not null and lower(new.end_reason) = 'request completed' then
        s := case when new.service_request_id is not null then 'public' else 'nv_admin' end;
        rid := coalesce(new.service_request_id, new.admin_service_request_id);
        execute format('select to_jsonb(r) from %I.service_requests r where id = $1', s) into r using rid;
        if lower(r->>'status') = 'completed' then
            new.completed_request := jsonb_build_object('request_code', r->>'request_code',
                'category', coalesce(r->>'category', r->>'request_type'), 'description', r->>'description',
                'location', coalesce(r->>'location', r->>'unit_number'), 'priority', r->>'priority', 'status', 'Completed');
        end if;
    end if;
    return new;
end $$;
revoke all on function personnel_private.capture_completed_employee_task() from public;
create trigger capture_completed_employee_task before update of ended_at on public.service_request_assignments
    for each row execute function personnel_private.capture_completed_employee_task();

-- Recover pre-migration completions only when the request is still Completed.
do $$ declare s text; col text; begin
    foreach s in array array['public', 'nv_admin'] loop
        if to_regclass(format('%I.service_requests', s)) is null then continue; end if;
        col := case when s = 'public' then 'service_request_id' else 'admin_service_request_id' end;
        execute format('update public.service_request_assignments a set completed_request = jsonb_build_object(
            ''request_code'', to_jsonb(r)->>''request_code'', ''category'', coalesce(to_jsonb(r)->>''category'', to_jsonb(r)->>''request_type''),
            ''description'', to_jsonb(r)->>''description'', ''location'', coalesce(to_jsonb(r)->>''location'', to_jsonb(r)->>''unit_number''),
            ''priority'', to_jsonb(r)->>''priority'', ''status'', ''Completed'') from %I.service_requests r
            where a.%I = r.id and a.ended_at is not null and lower(a.end_reason) = ''request completed''
                and lower(r.status::text) = ''completed'' and a.completed_request is null', s, col);
    end loop;
end $$;

create or replace function public.get_employee_requests(p_request_id uuid default null, p_source text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare eid uuid := personnel_private.own_employee_id(); a record; r jsonb; result jsonb := '[]'::jsonb;
    rid uuid; s text; pending_status text;
begin
    if eid is null then raise exception 'Active employee access required' using errcode = '42501'; end if;
    if p_source is not null and p_source not in ('public', 'nv_admin') then raise exception 'Invalid request source'; end if;
    for a in select distinct on (x.service_request_id, x.admin_service_request_id) x.*
        from public.service_request_assignments x where x.employee_id = eid and (x.ended_at is null or x.completed_request is not null)
        order by x.service_request_id, x.admin_service_request_id, x.assigned_at desc, x.id loop
        s := case when a.service_request_id is not null then 'public' else 'nv_admin' end;
        rid := coalesce(a.service_request_id, a.admin_service_request_id);
        if p_request_id is not null and rid <> p_request_id then continue; end if;
        if p_source is not null and s <> p_source then continue; end if;
        if a.ended_at is not null then r := a.completed_request;
        else
            execute format('select jsonb_build_object(''request_code'', request_code, ''category'', coalesce(to_jsonb(r)->>''category'', to_jsonb(r)->>''request_type''),
                ''description'', to_jsonb(r)->>''description'', ''location'', coalesce(to_jsonb(r)->>''location'', to_jsonb(r)->>''unit_number''),
                ''priority'', to_jsonb(r)->>''priority'', ''status'', status) from %I.service_requests r where id = $1 and archived_at is null', s) into r using rid;
        end if;
        if r is null then continue; end if;
        select proposed_status into pending_status from public.employee_request_updates where assignment_id = a.id and review_status = 'Pending';
        result := result || jsonb_build_array(r || jsonb_build_object('id', rid, 'source', s,
            'assignment_id', a.id, 'assigned_at', a.assigned_at, 'scheduled_start', a.scheduled_start,
            'scheduled_end', a.scheduled_end, 'completed_at', case when a.completed_request is not null then a.ended_at end,
            'pending_status', pending_status));
    end loop;
    return result;
end $$;
commit;
