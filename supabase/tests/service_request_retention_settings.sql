-- Run after BOTH retention migrations in a test database. All changes roll back.
begin;
do $$
declare policy jsonb;
begin
    policy := public.set_service_request_retention_years(2);
    assert (policy->>'retention_years')::integer = 2, 'Duration must persist';
    begin
        perform public.set_service_request_retention_years(0);
        raise exception 'Invalid duration was accepted' using errcode = 'XX000';
    exception when raise_exception then null;
    end;
end;
$$;
create temporary table retention_settings_fixture (
    status text, closed_at timestamptz, retention_expires_at timestamptz,
    retention_hold boolean default false, archived_at timestamptz
);
create trigger settings_lifecycle before insert or update on retention_settings_fixture
for each row execute function public.track_service_request_retention();
insert into retention_settings_fixture (status) values ('Completed');
update retention_settings_fixture set closed_at = '2024-02-29 12:00:00+00';
do $$
begin
    assert (select retention_expires_at = '2026-02-28 12:00:00+00'::timestamptz
        from retention_settings_fixture), 'Lifecycle must use the saved duration';
end;
$$;
rollback;
