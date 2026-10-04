begin;

-- Requires the shared retention tables installed with the earlier modules.
insert into public.data_retention_policies (module, retention_years, expiry_action)
values ('occupancy_events', 5, 'archive') on conflict (module) do nothing;

alter table public.occupancy_events
    add column if not exists retention_expires_at timestamptz,
    add column if not exists retention_hold boolean not null default false,
    add column if not exists archived_at timestamptz;
create index if not exists occupancy_events_retention_due on public.occupancy_events (retention_expires_at, id)
    where not retention_hold and archived_at is null and retention_expires_at is not null;
create index if not exists occupancy_events_current_page on public.occupancy_events (occurred_at desc, id desc)
    where archived_at is null;
create index if not exists occupancy_events_archive_page on public.occupancy_events (occurred_at desc, id desc)
    where archived_at is not null;

create or replace function public.can_read_sensor_event_archive()
returns boolean language sql stable security definer set search_path = '' as $$
    select exists (select 1 from public.admin_users
        where auth_user_id = auth.uid() and role = 'Admin' and status = 'Active');
$$;
revoke all on function public.can_read_sensor_event_archive() from public;
grant execute on function public.can_read_sensor_event_archive() to anon, authenticated;

create or replace function public.track_sensor_event_retention()
returns trigger language plpgsql security definer set search_path = '' as $$
declare years integer;
begin
    if coalesce(auth.role(), '') in ('anon', 'authenticated') then
        if TG_OP = 'INSERT' then
            new.retention_hold := false;
            new.archived_at := null;
        else
            if old.archived_at is not null and not public.can_read_sensor_event_archive() then
                raise exception 'Archived events require admin access' using errcode = '42501';
            end if;
            new.retention_hold := old.retention_hold;
            new.archived_at := old.archived_at;
        end if;
    end if;
    if TG_OP = 'UPDATE' and new.occurred_at is distinct from old.occurred_at then
        new.archived_at := null;
    end if;
    years := 5;
    new.retention_expires_at := ((new.occurred_at::timestamptz at time zone 'UTC') + make_interval(years => years)) at time zone 'UTC';
    return new;
end;
$$;
drop trigger if exists sensor_event_retention_lifecycle on public.occupancy_events;
create trigger sensor_event_retention_lifecycle before insert or update on public.occupancy_events
for each row execute function public.track_sensor_event_retention();

-- Event time is the actual lifecycle anchor, so historical events can be dated.
-- No records are archived by this migration; null event times stay unexpired.
update public.occupancy_events set retention_expires_at = null
where archived_at is null;

alter table public.occupancy_events enable row level security;
drop policy if exists sensor_event_archive_access on public.occupancy_events;
create policy sensor_event_archive_access on public.occupancy_events as restrictive for select to anon, authenticated
using (archived_at is null or (select public.can_read_sensor_event_archive()));

create or replace function public.preview_sensor_event_retention()
returns table (eligible bigint, missing_event_date bigint, held bigint, archived bigint)
language sql security definer set search_path = '' as $$
    select count(*) filter (where archived_at is null and not retention_hold and retention_expires_at <= now()),
        count(*) filter (where occurred_at is null and archived_at is null),
        count(*) filter (where retention_hold), count(*) filter (where archived_at is not null)
    from public.occupancy_events;
$$;

create or replace function public.archive_expired_sensor_events(p_batch_size integer default 500)
returns integer language plpgsql security definer set search_path = '' as $$
declare affected integer;
begin
    if p_batch_size is null or p_batch_size not between 1 and 5000 then raise exception 'Invalid batch size'; end if;
    perform 1 from public.data_retention_policies where module = 'occupancy_events' and retention_years = 5 and enabled and expiry_action = 'archive' for share;
    if not found then return 0; end if;
    with due as (
        select id from public.occupancy_events
        where archived_at is null and not retention_hold and retention_expires_at <= now()
        order by retention_expires_at, id limit p_batch_size for update skip locked
    ) update public.occupancy_events events set archived_at = now() from due where events.id = due.id;
    get diagnostics affected = row_count;
    insert into public.data_retention_runs (module, archived_count) values ('occupancy_events', affected);
    delete from public.data_retention_runs where module = 'occupancy_events' and ran_at < now() - interval '1 year';
    return affected;
end;
$$;

revoke all on function public.preview_sensor_event_retention() from public, anon, authenticated;
revoke all on function public.archive_expired_sensor_events(integer) from public, anon, authenticated;
grant execute on function public.preview_sensor_event_retention() to service_role;
grant execute on function public.archive_expired_sensor_events(integer) to service_role;
commit;

