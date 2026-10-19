begin;

-- Extend existing database permission checks without replacing their business logic.
-- This includes session timeout, employee/incident assignment, retention and vehicle RPCs.
do $$
declare f record; original text; revised text; p record; expr text; checked text;
begin
    for f in select proc.oid from pg_proc proc join pg_namespace n on n.oid=proc.pronamespace
        where n.nspname in ('public','personnel_private') and proc.prokind='f'
          and proc.prosrc like '%public.admin_users%'
    loop
        original := pg_get_functiondef(f.oid);
        revised := regexp_replace(original, '\mrole\s*=\s*''Admin''', 'role in (''Admin'', ''Super Admin'')', 'g');
        revised := regexp_replace(revised, '\mrole\s+in\s*\(''Admin'',\s*''Security''\)', 'role in (''Admin'', ''Super Admin'', ''Security'')', 'g');
        if revised <> original then execute revised; end if;
    end loop;
    -- Preserve existing policies and their other conditions; only add Admin inheritance.
    for p in select * from pg_policies where schemaname in ('public','nv_admin','storage')
        and (coalesce(qual,'') || coalesce(with_check,'')) like '%admin_users%'
    loop
        expr := replace(p.qual, '= ''Admin''::text', '= ANY (ARRAY[''Admin''::text, ''Super Admin''::text])');
        checked := replace(p.with_check, '= ''Admin''::text', '= ANY (ARRAY[''Admin''::text, ''Super Admin''::text])');
        expr := replace(expr, 'ARRAY[''Admin''::text, ''Security''::text]', 'ARRAY[''Admin''::text, ''Super Admin''::text, ''Security''::text]');
        checked := replace(checked, 'ARRAY[''Admin''::text, ''Security''::text]', 'ARRAY[''Admin''::text, ''Super Admin''::text, ''Security''::text]');
        if expr is distinct from p.qual or checked is distinct from p.with_check then
            execute format('alter policy %I on %I.%I%s%s', p.policyname,p.schemaname,p.tablename,
                case when expr is not null then ' using ('||expr||')' else '' end,
                case when checked is not null then ' with check ('||checked||')' else '' end);
        end if;
    end loop;
end;
$$;

create or replace function public.is_super_admin() returns boolean
language sql stable security definer set search_path = '' as $$
    select exists(select 1 from public.admin_users
        where auth_user_id=(select auth.uid()) and role='Super Admin' and status='Active');
$$;
revoke all on function public.is_super_admin() from public, anon;
grant execute on function public.is_super_admin() to authenticated, service_role;

-- A staff browser cannot fetch raw anonymous rows, even through an older permissive
-- policy. Staff use the server API's redacted projection; residents retain their own rows.
alter table public.incident_reports enable row level security;
drop policy if exists anonymous_report_identity_boundary on public.incident_reports;
create policy anonymous_report_identity_boundary on public.incident_reports
as restrictive for select to authenticated using (
    not coalesce(is_anonymous,false) or created_by=(select auth.uid()) or (select public.is_super_admin())
);
revoke select on public.incident_reports from anon;

create or replace function public.guard_incident_identity() returns trigger
language plpgsql set search_path = '' as $$
begin
    if coalesce(auth.role(),'') in ('anon','authenticated') then
        if TG_OP='INSERT' and new.created_by is distinct from auth.uid() then
            raise exception 'Report ownership must match your account' using errcode='42501';
        elsif TG_OP='UPDATE' and (new.created_by is distinct from old.created_by or new.is_anonymous is distinct from old.is_anonymous) then
            raise exception 'Reporter identity and anonymity cannot be changed' using errcode='42501';
        end if;
    end if;
    return new;
end;
$$;
revoke all on function public.guard_incident_identity() from public, anon, authenticated;
drop trigger if exists guard_incident_identity on public.incident_reports;
create trigger guard_incident_identity before insert or update on public.incident_reports
for each row execute function public.guard_incident_identity();

-- Cancellation records can otherwise reveal the same reporter through requested_by.
create or replace function public.can_read_incident_identity(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
    select exists(select 1 from public.incident_reports where id=p_id and
        (not coalesce(is_anonymous,false) or created_by=(select auth.uid()) or public.is_super_admin()));
$$;
revoke all on function public.can_read_incident_identity(uuid) from public, anon;
grant execute on function public.can_read_incident_identity(uuid) to authenticated, service_role;
alter table public.cancellation_requests enable row level security;
drop policy if exists cancellation_identity_boundary on public.cancellation_requests;
create policy cancellation_identity_boundary on public.cancellation_requests
as restrictive for select to authenticated using (
    target_type <> 'incident' or public.can_read_incident_identity(target_id)
);
revoke select on public.cancellation_requests from anon;

-- The review RPC also returns a cancellation row; redact its owner for ordinary staff.
do $$
declare f record; definition text;
begin
    for f in select proc.oid from pg_proc proc join pg_namespace n on n.oid=proc.pronamespace
        where n.nspname='public' and proc.proname='review_cancellation_request'
    loop
        definition := pg_get_functiondef(f.oid);
        definition := replace(definition, 'return to_jsonb(cancellation);',
            'return case when cancellation.target_type = ''incident'' and not public.can_read_incident_identity(cancellation.target_id)
                then to_jsonb(cancellation) - ''requested_by'' else to_jsonb(cancellation) end;');
        execute definition;
    end loop;
end;
$$;

-- Delivery logs contain recipient addresses and are accessed only by server APIs.
revoke select on public.notification_logs from public, anon, authenticated;
alter table public.notifications enable row level security;
drop policy if exists notification_recipient_boundary on public.notifications;
create policy notification_recipient_boundary on public.notifications
as restrictive for select to authenticated using (
    recipient_user_id=(select auth.uid()) or user_id=(select auth.uid())
    or (recipient_user_id is null and user_id is null)
);

-- Protect role elevation and the reserved account even if a legacy policy permits writes.
create or replace function public.guard_reserved_staff_account() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
    if coalesce(auth.role(),'') in ('anon','authenticated') then
        if TG_OP='INSERT' and new.role <> 'Resident' then
            raise exception 'Staff accounts require server provisioning' using errcode='42501';
        elsif TG_OP='UPDATE' and (new.role is distinct from old.role or new.status is distinct from old.status
            or new.auth_user_id is distinct from old.auth_user_id) then
            raise exception 'Account permissions require server management' using errcode='42501';
        end if;
    end if;
    if (TG_OP <> 'INSERT' and old.role='Super Admin') or (TG_OP <> 'DELETE' and new.role='Super Admin') then
        if coalesce(auth.role(),'') in ('anon','authenticated','service_role')
            and current_setting('nvunity.super_admin_provisioning',true) is distinct from 'on' then
            raise exception 'Super Admin accounts require restricted provisioning' using errcode='42501';
        end if;
    end if;
    if TG_OP='DELETE' then return old; end if;
    return new;
end;
$$;
revoke all on function public.guard_reserved_staff_account() from public, anon, authenticated;
drop trigger if exists guard_reserved_staff_account on public.admin_users;
create trigger guard_reserved_staff_account before insert or update or delete on public.admin_users
for each row execute function public.guard_reserved_staff_account();

-- Invoked only by the local provisioning script with the server secret, never a web route.
create or replace function public.provision_super_admin(p_user_id uuid, p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare account_email text; profile_id uuid;
begin
    if auth.role() is distinct from 'service_role' then raise exception 'Restricted provisioning only' using errcode='42501'; end if;
    select email into account_email from auth.users where id=p_user_id;
    if account_email is null or account_email !~* '^[^@[:space:]]+@nvunity\.ph$' or p_name is null or length(btrim(p_name)) not between 2 and 150 then
        raise exception 'A valid NVUnity Auth account and name are required';
    end if;
    if exists(select 1 from public.admin_users where auth_user_id=p_user_id and role not in ('Admin','Super Admin')) then
        raise exception 'Only a new account or an existing Admin can be provisioned';
    end if;
    perform set_config('nvunity.super_admin_provisioning','on',true);
    insert into public.admin_users(auth_user_id,full_name,unit,email,phone,role,status)
        values(p_user_id,btrim(p_name),'Administration',account_email,'','Super Admin','Active')
    on conflict(auth_user_id) do update set role='Super Admin',status='Active',full_name=excluded.full_name
    returning id into profile_id;
    perform set_config('nvunity.super_admin_provisioning','off',true);
    return profile_id;
end;
$$;
revoke all on function public.provision_super_admin(uuid,text) from public, anon, authenticated;
grant execute on function public.provision_super_admin(uuid,text) to service_role;

notify pgrst, 'reload schema';
commit;
