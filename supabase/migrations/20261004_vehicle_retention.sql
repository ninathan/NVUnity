begin;

-- Requires the shared retention tables installed with the earlier modules.
insert into public.data_retention_policies (module, retention_years, expiry_action)
values ('plate_logs', 5, 'archive') on conflict (module) do nothing;

alter table public.plate_logs
    add column if not exists retention_expires_at timestamptz,
    add column if not exists retention_hold boolean not null default false,
    add column if not exists archived_at timestamptz;
create index if not exists plate_logs_retention_due on public.plate_logs (retention_expires_at, id)
    where not retention_hold and archived_at is null and retention_expires_at is not null;

create or replace function public.can_read_vehicle_archive()
returns boolean language sql stable security definer set search_path = '' as $$
    select exists (select 1 from public.admin_users
        where auth_user_id = auth.uid() and role = 'Admin' and status = 'Active');
$$;
revoke all on function public.can_read_vehicle_archive() from public;
grant execute on function public.can_read_vehicle_archive() to anon, authenticated;

create or replace function public.track_vehicle_retention()
returns trigger language plpgsql security definer set search_path = '' as $$
declare years integer;
begin
    if coalesce(auth.role(), '') in ('anon', 'authenticated') then
        if TG_OP = 'INSERT' then
            new.retention_hold := false;
            new.archived_at := null;
        else
            if old.archived_at is not null and not public.can_read_vehicle_archive() then
                raise exception 'Archived logs require admin access' using errcode = '42501';
            end if;
            new.retention_hold := old.retention_hold;
            new.archived_at := old.archived_at;
        end if;
    end if;
    if TG_OP = 'UPDATE' and new.detected_at is distinct from old.detected_at then
        new.archived_at := null;
    end if;
    select retention_years into strict years from public.data_retention_policies where module = 'plate_logs';
    new.retention_expires_at := ((new.detected_at::timestamptz at time zone 'UTC') + make_interval(years => years)) at time zone 'UTC';
    return new;
end;
$$;
drop trigger if exists vehicle_retention_lifecycle on public.plate_logs;
create trigger vehicle_retention_lifecycle before insert or update on public.plate_logs
for each row execute function public.track_vehicle_retention();

-- Detection time is the actual lifecycle anchor, so historical logs can be dated.
-- No records are archived by this migration; null detection times stay unexpired.
update public.plate_logs set retention_expires_at = null
where archived_at is null;

alter table public.plate_logs enable row level security;
drop policy if exists vehicle_archive_access on public.plate_logs;
create policy vehicle_archive_access on public.plate_logs as restrictive for select to anon, authenticated
using (archived_at is null or (select public.can_read_vehicle_archive()));

create or replace function public.preview_vehicle_retention()
returns table (eligible bigint, missing_detection_date bigint, held bigint, archived bigint)
language sql security definer set search_path = '' as $$
    select count(*) filter (where archived_at is null and not retention_hold and retention_expires_at <= now()),
        count(*) filter (where detected_at is null and archived_at is null),
        count(*) filter (where retention_hold), count(*) filter (where archived_at is not null)
    from public.plate_logs;
$$;

create or replace function public.archive_expired_vehicle_logs(p_batch_size integer default 500)
returns integer language plpgsql security definer set search_path = '' as $$
declare affected integer;
begin
    if p_batch_size is null or p_batch_size not between 1 and 5000 then raise exception 'Invalid batch size'; end if;
    perform 1 from public.data_retention_policies where module = 'plate_logs' and enabled and expiry_action = 'archive' for share;
    if not found then return 0; end if;
    with due as (
        select id from public.plate_logs
        where archived_at is null and not retention_hold and retention_expires_at <= now()
        order by retention_expires_at, id limit p_batch_size for update skip locked
    ) update public.plate_logs logs set archived_at = now() from due where logs.id = due.id;
    get diagnostics affected = row_count;
    insert into public.data_retention_runs (module, archived_count) values ('plate_logs', affected);
    delete from public.data_retention_runs where module = 'plate_logs' and ran_at < now() - interval '1 year';
    return affected;
end;
$$;

create or replace function public.recalculate_vehicle_retention()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
    if new.module = 'plate_logs' and new.retention_years is distinct from old.retention_years then
        if new.retention_years not between 1 and 10 then raise exception 'Enter 1 to 10 whole years'; end if;
        update public.plate_logs set retention_expires_at = null where archived_at is null;
    end if;
    return new;
end;
$$;
drop trigger if exists vehicle_retention_policy_dates on public.data_retention_policies;
create trigger vehicle_retention_policy_dates after update on public.data_retention_policies
for each row execute function public.recalculate_vehicle_retention();

create or replace function public.set_vehicle_retention_years(p_years integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare policy public.data_retention_policies%rowtype;
begin
    if p_years is null or p_years not between 1 and 10 then raise exception 'Enter 1 to 10 whole years'; end if;
    update public.data_retention_policies set retention_years = p_years where module = 'plate_logs' returning * into policy;
    if not found then raise exception 'Vehicle retention policy missing'; end if;
    return to_jsonb(policy);
end;
$$;
revoke all on function public.preview_vehicle_retention() from public, anon, authenticated;
revoke all on function public.archive_expired_vehicle_logs(integer) from public, anon, authenticated;
revoke all on function public.set_vehicle_retention_years(integer) from public, anon, authenticated;
grant execute on function public.preview_vehicle_retention() to service_role;
grant execute on function public.archive_expired_vehicle_logs(integer) to service_role;
grant execute on function public.set_vehicle_retention_years(integer) to service_role;
commit;
