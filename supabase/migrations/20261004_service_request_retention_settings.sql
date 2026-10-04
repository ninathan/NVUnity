begin;
create or replace function public.track_service_request_retention()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
    is_closed boolean := lower(btrim(new.status::text)) in ('completed', 'cancelled', 'canceled');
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
        select retention_years into strict policy_years from public.data_retention_policies where module = 'service_requests';
        new.retention_expires_at := (new.closed_at at time zone 'UTC' + make_interval(years => policy_years)) at time zone 'UTC';
    end if;
    return new;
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
        where module = 'service_requests' and enabled and retention_years between 1 and 10 and expiry_action = 'archive') then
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
-- Updating a policy and recalculating dates happen in the same transaction.
create or replace function public.recalculate_service_request_retention()
returns trigger language plpgsql security definer set search_path = '' as $$
declare request_schema text;
begin
    if new.module = 'service_requests' then
        if new.retention_years not between 1 and 10 then
            raise exception 'Service request retention must be between 1 and 10 years';
        end if;
        if new.retention_years is distinct from old.retention_years then
            foreach request_schema in array array['public', 'nv_admin'] loop
                if to_regclass(format('%I.service_requests', request_schema)) is null then continue; end if;
                execute format('update %I.service_requests set closed_at = closed_at
                    where archived_at is null and closed_at is not null', request_schema);
            end loop;
        end if;
    end if;
    return new;
end;
$$;
drop trigger if exists service_request_retention_policy_dates on public.data_retention_policies;
create trigger service_request_retention_policy_dates after update on public.data_retention_policies
for each row execute function public.recalculate_service_request_retention();

create or replace function public.set_service_request_retention_years(p_years integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare saved_policy public.data_retention_policies%rowtype;
begin
    if p_years is null or p_years not between 1 and 10 then
        raise exception 'Enter a whole number from 1 to 10 years';
    end if;
    update public.data_retention_policies set retention_years = p_years
        where module = 'service_requests' returning * into saved_policy;
    if not found then raise exception 'Service request retention policy is missing'; end if;
    return to_jsonb(saved_policy);
end;
$$;
revoke all on function public.set_service_request_retention_years(integer) from public, anon, authenticated;
grant execute on function public.set_service_request_retention_years(integer) to service_role;
commit;
