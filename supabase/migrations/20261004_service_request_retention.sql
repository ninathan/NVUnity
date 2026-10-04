begin;

create table if not exists public.data_retention_policies (
    module text primary key,
    retention_years integer not null check (retention_years > 0),
    expiry_action text not null check (expiry_action = 'archive'),
    enabled boolean not null default false
);
insert into public.data_retention_policies (module, retention_years, expiry_action)
values ('service_requests', 1, 'archive') on conflict (module) do nothing;
alter table public.data_retention_policies enable row level security;
revoke all on public.data_retention_policies from public, anon, authenticated;
grant select, update on public.data_retention_policies to service_role;

create table if not exists public.data_retention_runs (
    id bigint generated always as identity primary key,
    module text not null,
    ran_at timestamptz not null default now(),
    archived_count integer not null
);
alter table public.data_retention_runs enable row level security;
revoke all on public.data_retention_runs from public, anon, authenticated;
grant select on public.data_retention_runs to service_role;

-- No historical closure dates are inferred from created_at or updated_at.
-- Existing closed requests remain unexpired until their dates are reviewed.
create or replace function public.can_read_service_request_archive()
returns boolean language sql stable security definer set search_path = '' as $$
    select exists (select 1 from public.admin_users
        where auth_user_id = auth.uid() and role = 'Admin' and status = 'Active');
$$;
revoke all on function public.can_read_service_request_archive() from public;
grant execute on function public.can_read_service_request_archive() to anon, authenticated;

create or replace function public.track_service_request_retention()
returns trigger language plpgsql set search_path = '' as $$
declare
    is_closed boolean := lower(btrim(new.status::text)) in ('completed', 'cancelled', 'canceled');
    was_closed boolean := false;
begin
    -- Mobile clients may change lifecycle status, but cannot override retention.
    if coalesce(auth.role(), '') in ('anon', 'authenticated') then
        if TG_OP = 'INSERT' then
            new.closed_at := null;
            new.retention_hold := false;
            new.archived_at := null;
        else
            if old.archived_at is not null and not public.can_read_service_request_archive() then
                raise exception 'Archived requests require administrator access' using errcode = '42501';
            end if;
            new.closed_at := old.closed_at;
            new.retention_hold := old.retention_hold;
            new.archived_at := old.archived_at;
        end if;
    end if;
    if TG_OP = 'UPDATE' then
        was_closed := lower(btrim(old.status::text)) in ('completed', 'cancelled', 'canceled');
    end if;
    if not coalesce(is_closed, false) then
        new.closed_at := null;
        new.retention_expires_at := null;
        new.archived_at := null;
    else
        if TG_OP = 'INSERT' or not coalesce(was_closed, false) then
            new.closed_at := now();
        end if;
        -- Use a calendar year in UTC, including leap-year handling.
        new.retention_expires_at := (new.closed_at at time zone 'UTC' + interval '1 year') at time zone 'UTC';
    end if;
    return new;
end;
$$;

do $$
declare
    request_schema text;
begin
    foreach request_schema in array array['public', 'nv_admin'] loop
        if to_regclass(format('%I.service_requests', request_schema)) is null then
            if request_schema = 'public' then
                raise exception 'public.service_requests must exist before installing retention';
            end if;
            continue;
        end if;
        execute format('alter table %I.service_requests
            add column if not exists closed_at timestamptz,
            add column if not exists retention_expires_at timestamptz,
            add column if not exists archived_at timestamptz,
            add column if not exists retention_hold boolean not null default false', request_schema);
        execute format('create index if not exists service_requests_retention_due
            on %I.service_requests (retention_expires_at, id)
            where retention_hold = false and retention_expires_at is not null', request_schema);
        execute format('drop trigger if exists service_request_retention_lifecycle on %I.service_requests', request_schema);
        execute format('create trigger service_request_retention_lifecycle
            before insert or update on %I.service_requests
            for each row execute function public.track_service_request_retention()', request_schema);
        execute format('alter table %I.service_requests enable row level security', request_schema);
        execute format('drop policy if exists service_request_archive_access on %I.service_requests', request_schema);
        -- Restrictive policy combines with, rather than replaces, existing access rules.
        execute format('create policy service_request_archive_access on %I.service_requests
            as restrictive for select to anon, authenticated
            using (archived_at is null or (select public.can_read_service_request_archive()))', request_schema);
    end loop;
end;
$$;

create or replace function public.preview_service_request_retention()
returns table (source text, eligible bigint, missing_closure_date bigint, held bigint, archived bigint)
language plpgsql security definer set search_path = '' as $$
declare request_schema text;
begin
    foreach request_schema in array array['public', 'nv_admin'] loop
        if to_regclass(format('%I.service_requests', request_schema)) is null then continue; end if;
        return query execute format('select %L::text,
            count(*) filter (where archived_at is null and not retention_hold and retention_expires_at <= now()
                and lower(btrim(status::text)) in (''completed'', ''cancelled'', ''canceled'')),
            count(*) filter (where closed_at is null and lower(btrim(status::text)) in (''completed'', ''cancelled'', ''canceled'')),
            count(*) filter (where retention_hold),
            count(*) filter (where archived_at is not null)
            from %I.service_requests', request_schema, request_schema);
    end loop;
end;
$$;

create or replace function public.archive_expired_service_requests(p_batch_size integer default 500)
returns integer language plpgsql security definer set search_path = '' as $$
declare
    request_schema text;
    affected integer;
    total integer := 0;
begin
    if p_batch_size is null or p_batch_size < 1 or p_batch_size > 5000 then
        raise exception 'Batch size must be between 1 and 5000';
    end if;
    if not exists (select 1 from public.data_retention_policies
        where module = 'service_requests' and enabled and retention_years = 1 and expiry_action = 'archive') then
        return 0;
    end if;
    foreach request_schema in array array['public', 'nv_admin'] loop
        if to_regclass(format('%I.service_requests', request_schema)) is null then continue; end if;
        execute format('with due as (
            select id from %I.service_requests
            where archived_at is null and not retention_hold and retention_expires_at <= now()
                and lower(btrim(status::text)) in (''completed'', ''cancelled'', ''canceled'')
            order by retention_expires_at, id limit $1 for update skip locked
        ) update %I.service_requests r set archived_at = now()
          from due where r.id = due.id', request_schema, request_schema) using p_batch_size;
        get diagnostics affected = row_count;
        total := total + affected;
    end loop;
    insert into public.data_retention_runs (module, archived_count) values ('service_requests', total);
    -- Operational history contains counts only, and is retained for one year.
    delete from public.data_retention_runs where module = 'service_requests' and ran_at < now() - interval '1 year';
    return total;
end;
$$;

revoke all on function public.preview_service_request_retention() from public, anon, authenticated;
revoke all on function public.archive_expired_service_requests(integer) from public, anon, authenticated;
grant execute on function public.preview_service_request_retention() to service_role;
grant execute on function public.archive_expired_service_requests(integer) to service_role;

commit;
