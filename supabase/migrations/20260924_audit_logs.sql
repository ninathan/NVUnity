begin;

create table public.audit_logs (
    id uuid primary key default gen_random_uuid(),
    occurred_at timestamptz not null default now(),
    actor_id uuid,
    actor_name text not null,
    actor_role text not null,
    action text not null,
    entity_type text not null,
    entity_id text not null,
    outcome text not null default 'success' check (outcome in ('success', 'rejected')),
    details jsonb not null default '{}'::jsonb
);
create index audit_logs_time_idx on public.audit_logs (occurred_at desc, id desc);
create index audit_logs_action_time_idx on public.audit_logs (action, occurred_at desc, id desc);
alter table public.audit_logs enable row level security;
-- Access is through the server API, which verifies active Admin membership.
revoke all on public.audit_logs from public, anon, authenticated;
revoke all on public.audit_logs from service_role;
grant select, insert on public.audit_logs to service_role;

create function public.reject_audit_log_changes() returns trigger
language plpgsql set search_path = '' as $$
begin
    raise exception 'Audit logs cannot be edited or deleted';
end;
$$;
create trigger audit_logs_immutable before update or delete or truncate on public.audit_logs
for each statement execute function public.reject_audit_log_changes();

create function public.capture_administrative_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
    before_row jsonb := '{}'::jsonb;
    after_row jsonb := '{}'::jsonb;
    source_row jsonb;
    old_values jsonb;
    new_values jsonb;
    event_action text;
    tracked_fields text[];
    actor jsonb := '{}'::jsonb;
    actor_uid uuid := auth.uid();
    request_headers jsonb;
begin
    if TG_OP <> 'INSERT' then before_row := to_jsonb(old); end if;
    if TG_OP <> 'DELETE' then after_row := to_jsonb(new); end if;
    source_row := case when TG_OP = 'DELETE' then before_row else after_row end;

    if TG_TABLE_NAME = 'admin_users' then
        tracked_fields := array['full_name', 'role', 'status', 'unit'];
        event_action := case
            when TG_OP = 'INSERT' then 'account.created'
            when TG_OP = 'DELETE' then 'account.deleted'
            when before_row->'role' is distinct from after_row->'role' then 'account.role_changed'
            else 'account.updated' end;
    elsif TG_TABLE_NAME = 'facility_reservations' then
        tracked_fields := array['status'];
        event_action := case when after_row->>'status' = 'Confirmed'
            then 'reservation.approved' else 'reservation.status_changed' end;
    else
        tracked_fields := array['status', 'incident_type', 'location', 'occurred_at'];
        event_action := 'incident.updated';
    end if;

    select coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
        into old_values from jsonb_each(before_row) where key = any(tracked_fields);
    select coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
        into new_values from jsonb_each(after_row) where key = any(tracked_fields);
    if TG_OP = 'UPDATE' and old_values = new_values then return new; end if;

    -- Only our trusted service client may supply an actor snapshot.
    -- Browser requests use the verified JWT subject, never caller-supplied headers.
    if auth.role() = 'service_role' then
        request_headers := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
        actor := coalesce(convert_from(decode(nullif(request_headers->>'x-audit-actor', ''), 'base64'), 'UTF8')::jsonb, '{}'::jsonb);
        actor_uid := nullif(actor->>'id', '')::uuid;
    elsif actor_uid is not null then
        select jsonb_build_object('name', full_name, 'role', role) into actor
        from public.admin_users where auth_user_id = actor_uid;
    end if;

    insert into public.audit_logs(actor_id, actor_name, actor_role, action, entity_type, entity_id, details)
    values (actor_uid, coalesce(actor->>'name', 'System / database'),
        coalesce(actor->>'role', 'System'), event_action, TG_TABLE_NAME, source_row->>'id',
        jsonb_build_object('before', old_values, 'after', new_values,
            'reference', coalesce(source_row->>'reservation_code', source_row->>'incident_code', source_row->>'full_name')));

    if TG_OP = 'DELETE' then return old; end if;
    return new;
end;
$$;
revoke all on function public.capture_administrative_audit() from public, anon, authenticated;
revoke all on function public.reject_audit_log_changes() from public, anon, authenticated;

create trigger admin_users_audit after insert or update or delete on public.admin_users
for each row execute function public.capture_administrative_audit();
create trigger reservation_status_audit after update of status on public.facility_reservations
for each row execute function public.capture_administrative_audit();
create trigger incident_update_audit after update on public.incident_reports
for each row execute function public.capture_administrative_audit();

commit;
