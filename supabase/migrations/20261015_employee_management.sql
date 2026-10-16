begin;

-- One transaction for the profile and all child records. Caller must be an active Admin.
create function public.save_employee(p_employee jsonb, p_id uuid default null, p_expected_updated_at timestamptz default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
    v_employee_id uuid := coalesce(p_id, gen_random_uuid());
    actor_id uuid := auth.uid();
    actor_name text;
    actor jsonb;
    old_employee public.employees%rowtype;
    spec text;
    spec_id uuid;
begin
    if auth.role() = 'service_role' then
        actor := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
        actor := convert_from(decode(actor->>'x-audit-actor', 'base64'), 'UTF8')::jsonb;
        actor_id := (actor->>'id')::uuid;
    end if;
    select full_name into actor_name from public.admin_users
        where auth_user_id = actor_id and status = 'Active' and role = 'Admin';
    if actor_name is null then raise exception 'Active Admin access required' using errcode = '42501'; end if;
    if jsonb_typeof(p_employee) is distinct from 'object'
        or jsonb_typeof(p_employee->'specializations') is distinct from 'array'
        or jsonb_typeof(p_employee->'working_hours') is distinct from 'array'
        or jsonb_typeof(p_employee->'unavailable_periods') is distinct from 'array' then
        raise exception 'Invalid employee details';
    end if;
    if jsonb_array_length(p_employee->'specializations') not between 1 and 20
        or jsonb_array_length(p_employee->'working_hours') > 7
        or jsonb_array_length(p_employee->'unavailable_periods') > 100 then raise exception 'Invalid employee details'; end if;
    if p_id is not null then
        select * into old_employee from public.employees where id = p_id for update;
        if not found then raise exception 'Employee not found' using errcode = 'P0002'; end if;
        if p_expected_updated_at is null or old_employee.updated_at <> p_expected_updated_at then
            raise exception 'This employee was updated by another administrator. Reload before saving.' using errcode = '40001';
        end if;
        -- Account identity is immutable through the employee form.
        if old_employee.auth_user_id is distinct from nullif(p_employee->>'auth_user_id', '')::uuid then
            raise exception 'The linked Auth account cannot be changed here';
        end if;
    end if;
    insert into public.employees(id, auth_user_id, full_name, employee_type, employment_status,
        work_phone, work_email, alternative_work_phone, company_name, company_contact, description, availability_override)
    values (v_employee_id, nullif(p_employee->>'auth_user_id', '')::uuid, p_employee->>'full_name',
        p_employee->>'employee_type', p_employee->>'employment_status', p_employee->>'work_phone',
        p_employee->>'work_email', p_employee->>'alternative_work_phone', p_employee->>'company_name',
        p_employee->>'company_contact', p_employee->>'description', p_employee->>'availability_override')
    on conflict (id) do update set full_name = excluded.full_name, employee_type = excluded.employee_type,
        employment_status = excluded.employment_status, work_phone = excluded.work_phone, work_email = excluded.work_email,
        alternative_work_phone = excluded.alternative_work_phone, company_name = excluded.company_name,
        company_contact = excluded.company_contact, description = excluded.description,
        availability_override = excluded.availability_override;
    insert into public.employee_admin_notes(employee_id, notes) values (v_employee_id, coalesce(p_employee->>'notes', ''))
        on conflict on constraint employee_admin_notes_pkey do update set notes = excluded.notes;
    delete from public.employee_specialization_links l where l.employee_id = v_employee_id;
    for spec in select btrim(value) from jsonb_array_elements_text(p_employee->'specializations') loop
        insert into public.employee_specializations(name) values (spec) on conflict do nothing;
        select id into strict spec_id from public.employee_specializations where lower(btrim(name)) = lower(spec);
        insert into public.employee_specialization_links values (v_employee_id, spec_id) on conflict do nothing;
    end loop;
    delete from public.employee_working_hours h where h.employee_id = v_employee_id;
    insert into public.employee_working_hours(employee_id, iso_weekday, start_time, end_time)
        select v_employee_id, x.iso_weekday, x.start_time, x.end_time
        from jsonb_to_recordset(p_employee->'working_hours') x(iso_weekday smallint, start_time time, end_time time);
    -- Match assignment lock ordering: profile row is locked before leave is replaced.
    if exists (select 1 from jsonb_to_recordset(p_employee->'unavailable_periods') x(starts_at timestamptz, ends_at timestamptz)
        join public.service_request_assignments a on a.employee_id = v_employee_id and a.ended_at is null
        and a.scheduled_start < x.ends_at and a.scheduled_end > x.starts_at) then
        raise exception 'Leave overlaps an active scheduled assignment. Reassign that request first.';
    end if;
    delete from public.employee_unavailable_periods u where u.employee_id = v_employee_id;
    insert into public.employee_unavailable_periods(employee_id, starts_at, ends_at)
        select v_employee_id, x.starts_at, x.ends_at
        from jsonb_to_recordset(p_employee->'unavailable_periods') x(starts_at timestamptz, ends_at timestamptz);
    insert into public.audit_logs(actor_id, actor_name, actor_role, action, entity_type, entity_id, details)
        values (actor_id, actor_name, 'Admin', case when p_id is null then 'employee.created' else 'employee.updated' end,
            'employees', v_employee_id::text, jsonb_build_object('employment_status', p_employee->>'employment_status',
                'previous_status', old_employee.employment_status, 'employee_type', p_employee->>'employee_type'));
    return v_employee_id;
end $$;
revoke all on function public.save_employee(jsonb, uuid, timestamptz) from public;
grant execute on function public.save_employee(jsonb, uuid, timestamptz) to authenticated, service_role;
commit;
