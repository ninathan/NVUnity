begin;

create table if not exists public.data_retention_policies (
    module text primary key,
    retention_years integer not null check (retention_years > 0),
    expiry_action text not null check (expiry_action = 'archive'),
    enabled boolean not null default false
);
insert into public.data_retention_policies (module, retention_years, expiry_action)
values ('incident_reports', 3, 'archive') on conflict (module) do nothing;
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
-- Existing closed incidents remain unexpired until their dates are reviewed.
create or replace function public.can_read_incident_report_archive()
returns boolean language sql stable security definer set search_path = '' as $$
    select exists (select 1 from public.admin_users
        where auth_user_id = auth.uid() and role = 'Admin' and status = 'Active');
$$;
revoke all on function public.can_read_incident_report_archive() from public;
grant execute on function public.can_read_incident_report_archive() to anon, authenticated;

create or replace function public.track_incident_report_retention()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
    is_closed boolean := lower(btrim(new.status::text)) in ('completed', 'resolved', 'cancelled', 'canceled');
    was_closed boolean := false;
    policy_years integer;
begin
    -- Mobile clients may change lifecycle status, but cannot override retention.
    if coalesce(auth.role(), '') in ('anon', 'authenticated') then
        if TG_OP = 'INSERT' then
            new.closed_at := null;
            new.retention_hold := false;
            new.archived_at := null;
        else
            if old.archived_at is not null and not public.can_read_incident_report_archive() then
                raise exception 'Archived incidents require administrator access' using errcode = '42501';
            end if;
            new.closed_at := old.closed_at;
            new.retention_hold := old.retention_hold;
            new.archived_at := old.archived_at;
        end if;
    end if;
    if TG_OP = 'UPDATE' then
        was_closed := lower(btrim(old.status::text)) in ('completed', 'resolved', 'cancelled', 'canceled');
    end if;
    if not coalesce(is_closed, false) then
        new.closed_at := null;
        new.retention_expires_at := null;
        new.archived_at := null;
    else
        if TG_OP = 'INSERT' or not coalesce(was_closed, false) then
            new.closed_at := now();
        end if;
        select retention_years into strict policy_years from public.data_retention_policies where module = 'incident_reports';
        new.retention_expires_at := (new.closed_at at time zone 'UTC' + make_interval(years => policy_years)) at time zone 'UTC';
    end if;
    return new;
end;
$$;

do $$
declare
    request_schema text;
begin
    foreach request_schema in array array['public'] loop
        if to_regclass(format('%I.incident_reports', request_schema)) is null then
            if request_schema = 'public' then
                raise exception 'public.incident_reports must exist before installing retention';
            end if;
            continue;
        end if;
        execute format('alter table %I.incident_reports
            add column if not exists closed_at timestamptz,
            add column if not exists retention_expires_at timestamptz,
            add column if not exists archived_at timestamptz,
            add column if not exists retention_hold boolean not null default false', request_schema);
        execute format('create index if not exists incident_reports_retention_due
            on %I.incident_reports (retention_expires_at, id)
            where retention_hold = false and retention_expires_at is not null', request_schema);
        execute format('drop trigger if exists incident_report_retention_lifecycle on %I.incident_reports', request_schema);
        execute format('create trigger incident_report_retention_lifecycle
            before insert or update on %I.incident_reports
            for each row execute function public.track_incident_report_retention()', request_schema);
        execute format('alter table %I.incident_reports enable row level security', request_schema);
        execute format('drop policy if exists incident_report_archive_access on %I.incident_reports', request_schema);
        -- Restrictive policy combines with, rather than replaces, existing access rules.
        execute format('create policy incident_report_archive_access on %I.incident_reports
            as restrictive for select to anon, authenticated
            using (archived_at is null or (select public.can_read_incident_report_archive()))', request_schema);
    end loop;
end;
$$;

create or replace function public.preview_incident_report_retention()
returns table (source text, eligible bigint, missing_closure_date bigint, held bigint, archived bigint)
language plpgsql security definer set search_path = '' as $$
declare request_schema text;
begin
    foreach request_schema in array array['public'] loop
        if to_regclass(format('%I.incident_reports', request_schema)) is null then continue; end if;
        return query execute format('select %L::text,
            count(*) filter (where archived_at is null and not retention_hold and retention_expires_at <= now()
                and lower(btrim(status::text)) in (''completed'', ''resolved'', ''cancelled'', ''canceled'')),
            count(*) filter (where closed_at is null and lower(btrim(status::text)) in (''completed'', ''resolved'', ''cancelled'', ''canceled'')),
            count(*) filter (where retention_hold),
            count(*) filter (where archived_at is not null)
            from %I.incident_reports', request_schema, request_schema);
    end loop;
end;
$$;

create or replace function public.archive_expired_incident_reports(p_batch_size integer default 500)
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
        where module = 'incident_reports' and enabled and retention_years between 1 and 10 and expiry_action = 'archive') then
        return 0;
    end if;
    foreach request_schema in array array['public'] loop
        if to_regclass(format('%I.incident_reports', request_schema)) is null then continue; end if;
        execute format('with due as (
            select id from %I.incident_reports
            where archived_at is null and not retention_hold and retention_expires_at <= now()
                and lower(btrim(status::text)) in (''completed'', ''resolved'', ''cancelled'', ''canceled'')
            order by retention_expires_at, id limit $1 for update skip locked
        ) update %I.incident_reports r set archived_at = now()
          from due where r.id = due.id', request_schema, request_schema) using p_batch_size;
        get diagnostics affected = row_count;
        total := total + affected;
    end loop;
    insert into public.data_retention_runs (module, archived_count) values ('incident_reports', total);
    -- Operational history contains counts only, and is retained for one year.
    delete from public.data_retention_runs where module = 'incident_reports' and ran_at < now() - interval '1 year';
    return total;
end;
$$;

revoke all on function public.preview_incident_report_retention() from public, anon, authenticated;
revoke all on function public.archive_expired_incident_reports(integer) from public, anon, authenticated;
grant execute on function public.preview_incident_report_retention() to service_role;
grant execute on function public.archive_expired_incident_reports(integer) to service_role;

-- Updating a policy and recalculating dates happen in the same transaction.
create or replace function public.recalculate_incident_report_retention()
returns trigger language plpgsql security definer set search_path = '' as $$
declare request_schema text;
begin
    if new.module = 'incident_reports' then
        if new.retention_years not between 1 and 10 then
            raise exception 'Incident report retention must be between 1 and 10 years';
        end if;
        if new.retention_years is distinct from old.retention_years then
            foreach request_schema in array array['public'] loop
                if to_regclass(format('%I.incident_reports', request_schema)) is null then continue; end if;
                execute format('update %I.incident_reports set closed_at = closed_at
                    where archived_at is null and closed_at is not null', request_schema);
            end loop;
        end if;
    end if;
    return new;
end;
$$;
drop trigger if exists incident_report_retention_policy_dates on public.data_retention_policies;
create trigger incident_report_retention_policy_dates after update on public.data_retention_policies
for each row execute function public.recalculate_incident_report_retention();

create or replace function public.set_incident_report_retention_years(p_years integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare saved_policy public.data_retention_policies%rowtype;
begin
    if p_years is null or p_years not between 1 and 10 then
        raise exception 'Enter a whole number from 1 to 10 years';
    end if;
    update public.data_retention_policies set retention_years = p_years
        where module = 'incident_reports' returning * into saved_policy;
    if not found then raise exception 'Incident report retention policy is missing'; end if;
    return to_jsonb(saved_policy);
end;
$$;
revoke all on function public.set_incident_report_retention_years(integer) from public, anon, authenticated;
grant execute on function public.set_incident_report_retention_years(integer) to service_role;
commit;


