begin;

-- Safe to run after either the original review-only deployment or the full Phase 5 migration.
-- Preserve only employee-visible request fields when verified work completes.
-- A later edit/reopening cannot change the employee's historical task details.
alter table public.service_request_assignments add column if not exists completed_request jsonb;
create or replace function personnel_private.capture_completed_employee_task() returns trigger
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
drop trigger if exists capture_completed_employee_task on public.service_request_assignments;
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
