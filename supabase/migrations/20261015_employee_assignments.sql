begin;

-- Do not silently create a second personnel model over an unreviewed legacy one.
do $$ begin
    if to_regclass('public.employee') is not null or to_regclass('public.assignment') is not null
        or to_regclass('public.assignments') is not null then
        raise exception 'Review and migrate existing employee/assignment tables first';
    end if;
end $$;

create schema if not exists personnel_private;
revoke all on schema personnel_private from public;
grant usage on schema personnel_private to authenticated, service_role;

create function personnel_private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
    select exists (select 1 from public.admin_users
        where auth_user_id = (select auth.uid()) and role = 'Admin' and status = 'Active');
$$;
revoke all on function personnel_private.is_admin() from public;
grant execute on function personnel_private.is_admin() to authenticated, service_role;

create table public.employees (
    id uuid primary key default gen_random_uuid(),
    employee_number bigint generated always as identity unique,
    auth_user_id uuid unique references auth.users(id) on delete restrict,
    full_name text not null check (length(btrim(full_name)) between 1 and 160),
    profile_picture_url text,
    employee_type text not null default 'In-House Employee'
        check (employee_type in ('In-House Employee', 'External Contractor')),
    employment_status text not null default 'Active' check (employment_status in ('Active', 'Inactive', 'On Leave')),
    work_phone text not null check (work_phone ~ '^[+0-9() .-]{7,30}$'),
    work_email text not null check (work_email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
    alternative_work_phone text check (alternative_work_phone ~ '^[+0-9() .-]{7,30}$'),
    company_name text,
    company_contact text,
    description text,
    availability_override text check (availability_override in ('Busy', 'Off Duty', 'Unavailable')),
    timezone text not null default 'Asia/Manila' check (timezone = 'Asia/Manila'),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    check (employee_type = 'External Contractor' or auth_user_id is not null)
);
-- Private notes are separate: employee self-read must never expose admin notes.
create table public.employee_admin_notes (
    employee_id uuid primary key references public.employees(id) on delete restrict,
    notes text not null default ''
);
create table public.employee_specializations (
    id uuid primary key default gen_random_uuid(),
    name text not null check (length(btrim(name)) between 1 and 120)
);
create unique index employee_specialization_name on public.employee_specializations (lower(btrim(name)));
insert into public.employee_specializations(name)
    select distinct btrim(category) from public.service_requests where nullif(btrim(category), '') is not null
    on conflict do nothing;
do $$ begin
    if to_regclass('nv_admin.service_requests') is not null then
        execute 'insert into public.employee_specializations(name)
            select distinct btrim(request_type) from nv_admin.service_requests
            where nullif(btrim(request_type), '''') is not null on conflict do nothing';
    end if;
end $$;
create table public.employee_specialization_links (
    employee_id uuid not null references public.employees(id) on delete restrict,
    specialization_id uuid not null references public.employee_specializations(id) on delete restrict,
    primary key (employee_id, specialization_id)
);
create index employee_specialization_reverse on public.employee_specialization_links(specialization_id, employee_id);
create table public.employee_working_hours (
    employee_id uuid not null references public.employees(id) on delete restrict,
    iso_weekday smallint not null check (iso_weekday between 1 and 7),
    start_time time not null,
    end_time time not null,
    primary key (employee_id, iso_weekday),
    check (start_time < end_time)
);
create table public.employee_unavailable_periods (
    id uuid primary key default gen_random_uuid(),
    employee_id uuid not null references public.employees(id) on delete restrict,
    starts_at timestamptz not null,
    ends_at timestamptz not null,
    check (starts_at < ends_at)
);
create index employee_unavailable_lookup on public.employee_unavailable_periods(employee_id, starts_at, ends_at);

-- Separate FK columns retain real referential integrity for both request schemas.
create table public.service_request_assignments (
    id uuid primary key default gen_random_uuid(),
    service_request_id uuid references public.service_requests(id) on delete restrict,
    admin_service_request_id uuid,
    employee_id uuid not null references public.employees(id) on delete restrict,
    assigned_at timestamptz not null default now(),
    assigned_by uuid references auth.users(id) on delete restrict,
    ended_at timestamptz,
    ended_by uuid references auth.users(id) on delete restrict,
    end_reason text,
    scheduled_start timestamptz,
    scheduled_end timestamptz,
    check (num_nonnulls(service_request_id, admin_service_request_id) = 1),
    check ((scheduled_start is null and scheduled_end is null)
        or (scheduled_start is not null and scheduled_end is not null and scheduled_start < scheduled_end)),
    check (ended_at is null or ended_at >= assigned_at)
);
do $$ begin
    if to_regclass('nv_admin.service_requests') is not null then
        alter table public.service_request_assignments add constraint assignment_admin_request_fk
            foreign key (admin_service_request_id) references nv_admin.service_requests(id) on delete restrict;
    else
        alter table public.service_request_assignments add constraint assignment_no_admin_requests
            check (admin_service_request_id is null);
    end if;
end $$;
create unique index assignment_current_public on public.service_request_assignments(service_request_id) where ended_at is null;
create unique index assignment_current_admin on public.service_request_assignments(admin_service_request_id) where ended_at is null;
create index assignment_request_history on public.service_request_assignments(service_request_id, assigned_at desc);
create index assignment_admin_request_history on public.service_request_assignments(admin_service_request_id, assigned_at desc);
create index assignment_employee on public.service_request_assignments(employee_id, ended_at);
create index assignment_actor on public.service_request_assignments(assigned_by);
create index assignment_end_actor on public.service_request_assignments(ended_by);

create function personnel_private.own_employee_id() returns uuid
language sql stable security definer set search_path = '' as $$
    select id from public.employees where auth_user_id = (select auth.uid()) and employment_status = 'Active';
$$;
revoke all on function personnel_private.own_employee_id() from public;
grant execute on function personnel_private.own_employee_id() to authenticated, service_role;

do $$ declare t text; begin
    foreach t in array array['employees', 'employee_admin_notes', 'employee_specializations',
        'employee_specialization_links', 'employee_working_hours', 'employee_unavailable_periods', 'service_request_assignments'] loop
        execute format('alter table public.%I enable row level security', t);
        execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
        execute format('grant select on public.%I to authenticated, service_role', t);
        execute format('create policy personnel_admin_read on public.%I for select to authenticated
            using ((select personnel_private.is_admin()))', t);
        if t <> 'service_request_assignments' then
            execute format('grant insert, update on public.%I to authenticated, service_role', t);
            execute format('create policy personnel_admin_insert on public.%I for insert to authenticated
                with check ((select personnel_private.is_admin()))', t);
            execute format('create policy personnel_admin_update on public.%I for update to authenticated
                using ((select personnel_private.is_admin())) with check ((select personnel_private.is_admin()))', t);
        end if;
        if t in ('employee_specialization_links', 'employee_working_hours', 'employee_unavailable_periods') then
            execute format('grant delete on public.%I to authenticated, service_role', t);
            execute format('create policy personnel_admin_delete on public.%I for delete to authenticated
                using ((select personnel_private.is_admin()))', t);
        end if;
        if t in ('employee_specialization_links', 'employee_working_hours', 'employee_unavailable_periods', 'service_request_assignments') then
            execute format('create policy employee_self_read on public.%I for select to authenticated
                using (employee_id = (select personnel_private.own_employee_id()))', t);
        end if;
    end loop;
end $$;
grant usage on sequence public.employees_employee_number_seq to authenticated, service_role;
create policy employee_self_read on public.employees for select to authenticated
    using (id = (select personnel_private.own_employee_id()));
create policy employee_specializations_read on public.employee_specializations for select to authenticated
    using ((select personnel_private.own_employee_id()) is not null);

create function personnel_private.touch_employee() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
create trigger employee_updated before update on public.employees
    for each row execute function personnel_private.touch_employee();

-- No client writes to assignment rows: a single transaction closes the old row
-- and creates its replacement. Closed rows are the permanent assignment history.
create function public.assign_service_request(
    p_request_id uuid, p_employee_id uuid, p_source text default 'public',
    p_reason text default null, p_scheduled_start timestamptz default null,
    p_scheduled_end timestamptz default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
    previous public.service_request_assignments%rowtype;
    person public.employees%rowtype;
    request_status text;
    request_archived timestamptz;
    result_id uuid;
    actor_id uuid := auth.uid();
    actor_name text;
    actor_role text;
    actor jsonb;
begin
    if auth.role() = 'service_role' then
        actor := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
        actor := convert_from(decode(actor->>'x-audit-actor', 'base64'), 'UTF8')::jsonb;
        actor_id := (actor->>'id')::uuid;
    end if;
    select full_name, role into actor_name, actor_role from public.admin_users
        where auth_user_id = actor_id and status = 'Active' and role = 'Admin';
    if actor_name is null then raise exception 'Active Admin access required' using errcode = '42501'; end if;
    if p_source not in ('public', 'nv_admin') or p_source is null then raise exception 'Invalid request source'; end if;
    if p_source = 'nv_admin' and to_regclass('nv_admin.service_requests') is null then
        raise exception 'Admin request table is unavailable';
    end if;
    if (p_scheduled_start is null) <> (p_scheduled_end is null)
        or p_scheduled_start >= p_scheduled_end then raise exception 'Invalid assignment schedule'; end if;
    execute format('select status, archived_at from %I.service_requests where id = $1 for update', p_source)
        into request_status, request_archived using p_request_id;
    if request_status is null then raise exception 'Service request not found'; end if;
    if p_employee_id is not null and (request_archived is not null
        or lower(request_status) in ('completed', 'cancelled', 'canceled')) then
        raise exception 'Cannot assign a closed or archived request';
    end if;
    select * into previous from public.service_request_assignments
        where ended_at is null and case when p_source = 'public' then service_request_id = p_request_id
            else admin_service_request_id = p_request_id end for update;
    if p_employee_id is not null then
        -- Serializes concurrent assignments to the same person.
        select * into person from public.employees where id = p_employee_id for update;
        if person.id is null or person.employment_status <> 'Active' then
            raise exception 'An active employee or contractor is required';
        end if;
        if p_scheduled_start is not null and (
            exists (select 1 from public.service_request_assignments a
                where a.employee_id = p_employee_id and a.ended_at is null
                and a.id is distinct from previous.id
                and a.scheduled_start < p_scheduled_end and a.scheduled_end > p_scheduled_start)
            or exists (select 1 from public.employee_unavailable_periods u
                where u.employee_id = p_employee_id and u.starts_at < p_scheduled_end and u.ends_at > p_scheduled_start)
        ) then raise exception 'Assignment conflicts with an existing assignment or leave period'; end if;
    end if;
    if previous.employee_id is not distinct from p_employee_id
        and previous.scheduled_start is not distinct from p_scheduled_start
        and previous.scheduled_end is not distinct from p_scheduled_end then return previous.id; end if;
    if previous.id is not null then
        update public.service_request_assignments set ended_at = now(), ended_by = actor_id,
            end_reason = nullif(btrim(p_reason), '') where id = previous.id;
    end if;
    if p_employee_id is not null then
        insert into public.service_request_assignments(service_request_id, admin_service_request_id,
            employee_id, assigned_by, scheduled_start, scheduled_end)
        values (case when p_source = 'public' then p_request_id end,
            case when p_source = 'nv_admin' then p_request_id end,
            p_employee_id, actor_id, p_scheduled_start, p_scheduled_end) returning id into result_id;
    end if;
    if previous.id is not null or result_id is not null then
        insert into public.audit_logs(actor_id, actor_name, actor_role, action, entity_type, entity_id, details)
        values (actor_id, actor_name, actor_role, 'service_request.assignment_changed', 'service_requests', p_request_id::text,
            jsonb_build_object('source', p_source, 'previous_assignment_id', previous.id,
                'assignment_id', result_id, 'employee_id', p_employee_id, 'reason', p_reason));
    end if;
    return result_id;
end $$;
revoke all on function public.assign_service_request(uuid, uuid, text, text, timestamptz, timestamptz) from public;
grant execute on function public.assign_service_request(uuid, uuid, text, text, timestamptz, timestamptz) to authenticated, service_role;

create view public.employee_availability with (security_invoker = true) as
select e.id as employee_id,
    (select count(*) from public.service_request_assignments a where a.employee_id = e.id and a.ended_at is null) as active_assignments,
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
        else 'Available'
    end as availability
from public.employees e;
revoke all on public.employee_availability from public, anon;
grant select on public.employee_availability to authenticated, service_role;

create function personnel_private.close_request_assignments() returns trigger
language plpgsql security definer set search_path = '' as $$
declare closed_count integer;
begin
    if lower(new.status::text) in ('completed', 'cancelled', 'canceled') then
        update public.service_request_assignments set ended_at = now(),
            end_reason = 'Request ' || new.status::text
        where ended_at is null and case when TG_TABLE_SCHEMA = 'public'
            then service_request_id = new.id else admin_service_request_id = new.id end;
        get diagnostics closed_count = row_count;
        if closed_count > 0 then
            insert into public.audit_logs(actor_id, actor_name, actor_role, action, entity_type, entity_id, details)
            values (null, 'System / database', 'System', 'service_request.assignments_closed', 'service_requests', new.id::text,
                jsonb_build_object('source', TG_TABLE_SCHEMA, 'status', new.status, 'count', closed_count));
        end if;
    end if;
    return new;
end $$;
revoke all on function personnel_private.close_request_assignments() from public;

-- Assigned employees can read request details, but gain no request mutation rights.
-- Existing restrictive archive policies still apply.
do $$ declare s text; col text; begin
    foreach s in array array['public', 'nv_admin'] loop
        if to_regclass(format('%I.service_requests', s)) is null then continue; end if;
        col := case when s = 'public' then 'service_request_id' else 'admin_service_request_id' end;
        execute format('alter table %I.service_requests enable row level security', s);
        execute format('grant select on %I.service_requests to authenticated', s);
        execute format('create trigger close_personnel_assignments after update of status on %I.service_requests
            for each row execute function personnel_private.close_request_assignments()', s);
        execute format('create policy assigned_employee_read on %I.service_requests for select to authenticated
            using (exists (select 1 from public.service_request_assignments a
                where a.%I = service_requests.id and a.ended_at is null
                and a.employee_id = (select personnel_private.own_employee_id())))', s, col);
    end loop;
end $$;
revoke all on function personnel_private.touch_employee() from public;
commit;
