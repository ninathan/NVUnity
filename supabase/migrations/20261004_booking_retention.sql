begin;

create table if not exists public.data_retention_policies (
    module text primary key,
    retention_years integer not null check (retention_years > 0),
    expiry_action text not null check (expiry_action = 'archive'),
    enabled boolean not null default false
);
insert into public.data_retention_policies (module, retention_years, expiry_action)
values ('facility_reservations', 3, 'archive') on conflict (module) do nothing;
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
-- Existing closed bookings remain unexpired until their dates are reviewed.
create or replace function public.can_read_booking_archive()
returns boolean language sql stable security definer set search_path = '' as $$
    select exists (select 1 from public.admin_users
        where auth_user_id = auth.uid() and role = 'Admin' and status = 'Active');
$$;
revoke all on function public.can_read_booking_archive() from public;
grant execute on function public.can_read_booking_archive() to anon, authenticated;

-- Booking dates/times are Philippine local time, including existing AM/PM strings.
-- Missing or malformed dates must not silently make records eligible.
create or replace function public.booking_retention_end(p_date text, p_time text)
returns timestamptz language plpgsql immutable set search_path = '' as $$
begin
    if p_date is null or p_time is null or p_date !~ '^\d{4}-\d{2}-\d{2}$'
        or btrim(p_time) = '' then return null; end if;
    return (p_date::date + p_time::time) at time zone 'Asia/Manila';
exception when invalid_datetime_format or datetime_field_overflow then return null;
end;
$$;

create or replace function public.track_booking_retention()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
    current_status text := lower(btrim(new.status::text));
    previous_status text;
    lifecycle_end timestamptz;
    policy_years integer;
    changed boolean := false;
begin
    if TG_OP = 'UPDATE' then
        previous_status := lower(btrim(old.status::text));
        changed := new.status is distinct from old.status
            or new.reservation_date is distinct from old.reservation_date
            or new.reservation_time is distinct from old.reservation_time
            or new.reservation_end_time is distinct from old.reservation_end_time
            or new.facility_name is distinct from old.facility_name
            or new.total_price is distinct from old.total_price
            or new.downpayment_amount is distinct from old.downpayment_amount
            -- Generated payment status is unavailable in BEFORE triggers; its inputs above are tracked instead.
            or (coalesce(TG_ARGV[0], '') <> 'generated' and new.payment_status is distinct from old.payment_status)
            or new.payment_method is distinct from old.payment_method
            or new.proof_of_payment_uri is distinct from old.proof_of_payment_uri;
    end if;
    if coalesce(auth.role(), '') in ('anon', 'authenticated') then
        if TG_OP = 'INSERT' then
            new.retention_hold := false;
            new.archived_at := null;
            new.retention_financial_settled_at := null;
            new.retention_cancelled_at := null;
        else
            if old.archived_at is not null and not public.can_read_booking_archive() then
                raise exception 'Archived bookings require administrator access' using errcode = '42501';
            end if;
            new.retention_hold := old.retention_hold;
            new.archived_at := old.archived_at;
            new.retention_financial_settled_at := old.retention_financial_settled_at;
            new.retention_cancelled_at := old.retention_cancelled_at;
        end if;
    end if;
    if changed then
        new.retention_financial_settled_at := null;
        new.archived_at := null;
    end if;
    if current_status in ('cancelled', 'canceled') then
        if TG_OP = 'INSERT' or previous_status is null or previous_status not in ('cancelled', 'canceled') then
            new.retention_cancelled_at := now();
        end if;
        lifecycle_end := new.retention_cancelled_at;
    else
        new.retention_cancelled_at := null;
        if current_status = 'confirmed' then
            lifecycle_end := public.booking_retention_end(new.reservation_date::text, new.reservation_end_time::text);
        end if;
    end if;
    new.closed_at := null;
    new.retention_expires_at := null;
    if current_status is null or current_status not in ('confirmed', 'cancelled', 'canceled') then
        new.retention_financial_settled_at := null;
        new.archived_at := null;
    elsif lifecycle_end is not null and new.retention_financial_settled_at is not null then
        new.closed_at := greatest(lifecycle_end, new.retention_financial_settled_at);
        select retention_years into strict policy_years from public.data_retention_policies where module = 'facility_reservations';
        new.retention_expires_at := (new.closed_at at time zone 'UTC' + make_interval(years => policy_years)) at time zone 'UTC';
    end if;
    if new.retention_financial_settled_at is null then new.archived_at := null; end if;
    return new;
end;
$$;

do $$
declare
    request_schema text;
begin
    foreach request_schema in array array['public'] loop
        if to_regclass(format('%I.facility_reservations', request_schema)) is null then
            if request_schema = 'public' then
                raise exception 'public.facility_reservations must exist before installing retention';
            end if;
            continue;
        end if;
        execute format('alter table %I.facility_reservations
            add column if not exists closed_at timestamptz,
            add column if not exists retention_expires_at timestamptz,
            add column if not exists archived_at timestamptz,
            add column if not exists retention_cancelled_at timestamptz,
            add column if not exists retention_financial_settled_at timestamptz,
            add column if not exists retention_hold boolean not null default false', request_schema);
        execute format('create index if not exists facility_reservations_retention_due
            on %I.facility_reservations (retention_expires_at, id)
            where retention_hold = false and retention_expires_at is not null', request_schema);
        execute format('drop trigger if exists booking_retention_lifecycle on %I.facility_reservations', request_schema);
        execute format('create trigger booking_retention_lifecycle
            before insert or update on %I.facility_reservations
            for each row execute function public.track_booking_retention(%L)', request_schema,
            case when exists (select 1 from pg_catalog.pg_attribute
                where attrelid = to_regclass(format('%I.facility_reservations', request_schema))
                    and attname = 'payment_status' and attgenerated <> '') then 'generated' else 'stored' end);
        execute format('alter table %I.facility_reservations enable row level security', request_schema);
        execute format('drop policy if exists booking_archive_access on %I.facility_reservations', request_schema);
        -- Restrictive policy combines with, rather than replaces, existing access rules.
        execute format('create policy booking_archive_access on %I.facility_reservations
            as restrictive for select to anon, authenticated
            using (archived_at is null or (select public.can_read_booking_archive()))', request_schema);
    end loop;
end;
$$;

create or replace function public.preview_booking_retention()
returns table (source text, eligible bigint, missing_closure_date bigint, held bigint, archived bigint)
language plpgsql security definer set search_path = '' as $$
declare request_schema text;
begin
    foreach request_schema in array array['public'] loop
        if to_regclass(format('%I.facility_reservations', request_schema)) is null then continue; end if;
        return query execute format('select %L::text,
            count(*) filter (where archived_at is null and not retention_hold and retention_expires_at <= now()
                and retention_financial_settled_at is not null and closed_at <= now()
                and lower(btrim(status::text)) in (''confirmed'', ''cancelled'', ''canceled'')),
            count(*) filter (where closed_at is null and lower(btrim(status::text)) in (''confirmed'', ''cancelled'', ''canceled'')),
            count(*) filter (where retention_hold),
            count(*) filter (where archived_at is not null)
            from %I.facility_reservations', request_schema, request_schema);
    end loop;
end;
$$;

create or replace function public.archive_expired_facility_reservations(p_batch_size integer default 500)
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
        where module = 'facility_reservations' and enabled and retention_years between 1 and 10 and expiry_action = 'archive') then
        return 0;
    end if;
    foreach request_schema in array array['public'] loop
        if to_regclass(format('%I.facility_reservations', request_schema)) is null then continue; end if;
        execute format('with due as (
            select id from %I.facility_reservations
            where archived_at is null and not retention_hold and retention_expires_at <= now()
                and retention_financial_settled_at is not null and closed_at <= now()
                and lower(btrim(status::text)) in (''confirmed'', ''cancelled'', ''canceled'')
            order by retention_expires_at, id limit $1 for update skip locked
        ) update %I.facility_reservations r set archived_at = now()
          from due where r.id = due.id', request_schema, request_schema) using p_batch_size;
        get diagnostics affected = row_count;
        total := total + affected;
    end loop;
    insert into public.data_retention_runs (module, archived_count) values ('facility_reservations', total);
    -- Operational history contains counts only, and is retained for one year.
    delete from public.data_retention_runs where module = 'facility_reservations' and ran_at < now() - interval '1 year';
    return total;
end;
$$;

revoke all on function public.preview_booking_retention() from public, anon, authenticated;
revoke all on function public.archive_expired_facility_reservations(integer) from public, anon, authenticated;
grant execute on function public.preview_booking_retention() to service_role;
grant execute on function public.archive_expired_facility_reservations(integer) to service_role;

-- Updating a policy and recalculating dates happen in the same transaction.
create or replace function public.recalculate_booking_retention()
returns trigger language plpgsql security definer set search_path = '' as $$
declare request_schema text;
begin
    if new.module = 'facility_reservations' then
        if new.retention_years not between 1 and 10 then
            raise exception 'Booking retention must be between 1 and 10 years';
        end if;
        if new.retention_years is distinct from old.retention_years then
            foreach request_schema in array array['public'] loop
                if to_regclass(format('%I.facility_reservations', request_schema)) is null then continue; end if;
                execute format('update %I.facility_reservations set closed_at = closed_at
                    where archived_at is null and closed_at is not null', request_schema);
            end loop;
        end if;
    end if;
    return new;
end;
$$;
drop trigger if exists booking_retention_policy_dates on public.data_retention_policies;
create trigger booking_retention_policy_dates after update on public.data_retention_policies
for each row execute function public.recalculate_booking_retention();

create or replace function public.set_booking_retention_years(p_years integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare saved_policy public.data_retention_policies%rowtype;
begin
    if p_years is null or p_years not between 1 and 10 then
        raise exception 'Enter a whole number from 1 to 10 years';
    end if;
    update public.data_retention_policies set retention_years = p_years
        where module = 'facility_reservations' returning * into saved_policy;
    if not found then raise exception 'Booking retention policy is missing'; end if;
    return to_jsonb(saved_policy);
end;
$$;
revoke all on function public.set_booking_retention_years(integer) from public, anon, authenticated;
grant execute on function public.set_booking_retention_years(integer) to service_role;

create or replace function public.set_booking_retention_review(p_id uuid, p_field text, p_value boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare booking public.facility_reservations%rowtype;
begin
    if p_value is null or p_field is null or p_field not in ('retention_hold', 'financial_settled') then
        raise exception 'Invalid booking review';
    end if;
    select * into booking from public.facility_reservations where id = p_id for update;
    if not found then raise exception 'Booking not found'; end if;
    if p_field = 'financial_settled' then
        if booking.archived_at is not null then raise exception 'Reopen the booking before changing its financial review'; end if;
        if lower(booking.status::text) not in ('confirmed', 'cancelled', 'canceled') then
            raise exception 'Confirm or cancel the booking before completing its financial review';
        end if;
        -- Repeat saves preserve the original review time.
        update public.facility_reservations set retention_financial_settled_at =
            case when p_value then coalesce(retention_financial_settled_at, now()) else null end
            where id = p_id returning * into booking;
    else
        update public.facility_reservations set retention_hold = p_value where id = p_id returning * into booking;
    end if;
    return jsonb_build_object('id', booking.id, 'closed_at', booking.closed_at,
        'retention_expires_at', booking.retention_expires_at, 'retention_hold', booking.retention_hold,
        'archived_at', booking.archived_at, 'retention_cancelled_at', booking.retention_cancelled_at,
        'retention_financial_settled_at', booking.retention_financial_settled_at);
end;
$$;
revoke all on function public.set_booking_retention_review(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.set_booking_retention_review(uuid, text, boolean) to service_role;
commit;



