begin;

create or replace function personnel_private.own_employee_id() returns uuid
language sql stable security definer set search_path = '' as $$
    select e.id from public.employees e where e.auth_user_id = (select auth.uid()) and e.employment_status = 'Active'
        and not exists (select 1 from public.admin_users s where s.auth_user_id = e.auth_user_id and s.role in ('Admin', 'Security'));
$$;

create function personnel_private.is_employee_account() returns boolean
language sql stable security definer set search_path = '' as $$
    select exists (select 1 from public.employees where auth_user_id = (select auth.uid()));
$$;
revoke all on function personnel_private.is_employee_account() from public;
grant execute on function personnel_private.is_employee_account() to authenticated;

-- Restrictive policies also constrain pre-existing permissive request policies.
do $$ declare s text; col text; begin
    foreach s in array array['public', 'nv_admin'] loop
        if to_regclass(format('%I.service_requests', s)) is null then continue; end if;
        col := case when s = 'public' then 'service_request_id' else 'admin_service_request_id' end;
        execute format('create policy employee_request_read_boundary on %I.service_requests as restrictive for select to authenticated
            using (not (select personnel_private.is_employee_account()) or (archived_at is null and exists
                (select 1 from public.service_request_assignments a where a.%I = service_requests.id
                    and a.ended_at is null and a.employee_id = (select personnel_private.own_employee_id()))))', s, col);
        execute format('create policy employee_request_insert_boundary on %I.service_requests as restrictive for insert to authenticated
            with check (not (select personnel_private.is_employee_account()))', s);
        execute format('create policy employee_request_update_boundary on %I.service_requests as restrictive for update to authenticated
            using (not (select personnel_private.is_employee_account())) with check (not (select personnel_private.is_employee_account()))', s);
        execute format('create policy employee_request_delete_boundary on %I.service_requests as restrictive for delete to authenticated
            using (not (select personnel_private.is_employee_account()))', s);
    end loop;
end $$;

create function public.get_employee_portal_profile() returns jsonb
language sql stable security definer set search_path = '' as $$
    select jsonb_build_object('id', e.id, 'employee_number', e.employee_number, 'full_name', e.full_name,
        'employee_type', e.employee_type, 'work_email', e.work_email, 'work_phone', e.work_phone,
        'specializations', coalesce((select jsonb_agg(s.name order by s.name) from public.employee_specialization_links l
            join public.employee_specializations s on s.id = l.specialization_id where l.employee_id = e.id), '[]'::jsonb),
        'working_hours', coalesce((select jsonb_agg(jsonb_build_object('iso_weekday', h.iso_weekday,
            'start_time', h.start_time, 'end_time', h.end_time) order by h.iso_weekday)
            from public.employee_working_hours h where h.employee_id = e.id), '[]'::jsonb))
    from public.employees e where e.id = personnel_private.own_employee_id();
$$;

-- Use the caller's verified Auth identity; never accept an employee ID.
-- Explicit projection avoids leaking resident contact fields or internal notes.
create function public.get_employee_requests(p_request_id uuid default null, p_source text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_employee_id uuid := personnel_private.own_employee_id(); a record; r jsonb; result jsonb := '[]'::jsonb;
    request_id uuid; source text;
begin
    if v_employee_id is null then raise exception 'Active employee access required' using errcode = '42501'; end if;
    if p_source is not null and p_source not in ('public', 'nv_admin') then raise exception 'Invalid request source'; end if;
    for a in select * from public.service_request_assignments x where x.employee_id = v_employee_id
        and x.ended_at is null order by x.assigned_at desc loop
        source := case when a.service_request_id is not null then 'public' else 'nv_admin' end;
        request_id := coalesce(a.service_request_id, a.admin_service_request_id);
        if p_request_id is not null and request_id <> p_request_id then continue; end if;
        if p_source is not null and source <> p_source then continue; end if;
        execute format('select to_jsonb(r) from %I.service_requests r where id = $1 and archived_at is null', source) into r using request_id;
        if r is null then continue; end if;
        result := result || jsonb_build_array(jsonb_build_object('id', request_id, 'source', source,
            'request_code', r->>'request_code', 'category', coalesce(r->>'category', r->>'request_type'),
            'description', r->>'description', 'location', coalesce(r->>'location', r->>'unit_number'),
            'status', r->>'status', 'priority', r->>'priority', 'assigned_at', a.assigned_at,
            'scheduled_start', a.scheduled_start, 'scheduled_end', a.scheduled_end));
    end loop;
    return result;
end $$;
revoke all on function public.get_employee_portal_profile() from public;
revoke all on function public.get_employee_requests(uuid, text) from public;
grant execute on function public.get_employee_portal_profile(), public.get_employee_requests(uuid, text) to authenticated;
commit;
