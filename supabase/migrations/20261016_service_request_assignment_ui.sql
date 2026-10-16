begin;

-- Check the version seen in the assignment editor while holding the same request
-- lock used by assign_service_request, preventing stale admin overwrites.
create function public.assign_service_request_checked(
    p_request_id uuid, p_employee_id uuid, p_source text,
    p_expected_assignment_id uuid, p_reason text default null,
    p_scheduled_start timestamptz default null, p_scheduled_end timestamptz default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare current_id uuid; found_request uuid; result_id uuid;
begin
    if not personnel_private.is_admin() and coalesce(auth.role(), '') <> 'service_role' then
        raise exception 'Active Admin access required' using errcode = '42501';
    end if;
    if p_source is null or p_source not in ('public', 'nv_admin') then raise exception 'Invalid request source'; end if;
    if to_regclass(format('%I.service_requests', p_source)) is null then raise exception 'Request source is unavailable'; end if;
    execute format('select id from %I.service_requests where id = $1 for update', p_source)
        into found_request using p_request_id;
    if found_request is null then raise exception 'Service request not found' using errcode = 'P0002'; end if;
    select id into current_id from public.service_request_assignments where ended_at is null
        and case when p_source = 'public' then service_request_id = p_request_id else admin_service_request_id = p_request_id end;
    if current_id is distinct from p_expected_assignment_id then
        raise exception 'Assignment changed. Reload the details before saving.' using errcode = '40001';
    end if;
    -- The original RPC rechecks service-role audit actors and all eligibility rules.
    result_id := public.assign_service_request(p_request_id, p_employee_id, p_source, p_reason, p_scheduled_start, p_scheduled_end);
    return result_id;
end $$;
revoke all on function public.assign_service_request_checked(uuid, uuid, text, uuid, text, timestamptz, timestamptz) from public;
grant execute on function public.assign_service_request_checked(uuid, uuid, text, uuid, text, timestamptz, timestamptz) to authenticated, service_role;

-- Employee inbox only. Resident notifications are deferred to the mobile phase.
-- The trigger and assignment commit together; no-op assignments insert no row.
create function personnel_private.notify_assigned_employee() returns trigger
language plpgsql security definer set search_path = '' as $$
declare recipient uuid; reference text; request_schema text; request_id uuid;
begin
    select auth_user_id into recipient from public.employees where id = new.employee_id;
    if recipient is null then return new; end if;
    request_schema := case when new.service_request_id is not null then 'public' else 'nv_admin' end;
    request_id := coalesce(new.service_request_id, new.admin_service_request_id);
    execute format('select request_code from %I.service_requests where id = $1', request_schema) into reference using request_id;
    insert into public.notifications(recipient_user_id, user_id, title, body, category, source_type, source_id, status, is_read)
    values (recipient, recipient, 'Service request assigned to you',
        'You have been assigned service request ' || coalesce(reference, request_id::text) || '.' ||
        case when new.scheduled_start is null then '' else ' Scheduled for ' ||
            to_char(new.scheduled_start at time zone 'Asia/Manila', 'YYYY-MM-DD HH24:MI') || ' to ' ||
            to_char(new.scheduled_end at time zone 'Asia/Manila', 'YYYY-MM-DD HH24:MI') || ' (Asia/Manila).' end,
        'employee_assignment', 'service_request_assignment', new.id, 'Assigned', false);
    return new;
end $$;
revoke all on function personnel_private.notify_assigned_employee() from public;
create trigger assigned_employee_notification after insert on public.service_request_assignments
    for each row execute function personnel_private.notify_assigned_employee();
commit;
