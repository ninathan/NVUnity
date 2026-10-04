-- Run in a test database AFTER the migration. Rolls back all fixtures.
begin;
update public.data_retention_policies set retention_years = 3 where module = 'incident_reports';
create temporary table retention_fixture (
    id integer primary key, status text, closed_at timestamptz,
    retention_expires_at timestamptz, retention_hold boolean default false,
    archived_at timestamptz, description text
);
create trigger retention_fixture_lifecycle before insert or update on retention_fixture
for each row execute function public.track_incident_report_retention();

do $$
declare r retention_fixture%rowtype; original_close timestamptz;
begin
    insert into retention_fixture (id, status) values (1, 'Pending');
    select * into r from retention_fixture where id = 1;
    assert r.closed_at is null and r.retention_expires_at is null, 'Active requests must not expire';
    update retention_fixture set status = 'Completed' where id = 1 returning * into r;
    assert r.closed_at is not null, 'Completion must start the clock';
    original_close := r.closed_at;
    update retention_fixture set description = 'edited' where id = 1 returning * into r;
    assert r.closed_at = original_close, 'Edits must not restart retention';
    update retention_fixture set closed_at = '2024-02-29 12:00:00+00' where id = 1 returning * into r;
    assert r.retention_expires_at = '2027-02-28 12:00:00+00'::timestamptz, 'Use a calendar year';
    update retention_fixture set retention_hold = true, archived_at = now() where id = 1 returning * into r;
    assert r.retention_hold, 'Holds must persist';
    update retention_fixture set status = 'In Progress' where id = 1 returning * into r;
    assert r.closed_at is null and r.retention_expires_at is null and r.archived_at is null, 'Reopening must restore current visibility';
    update retention_fixture set status = 'Cancelled' where id = 1 returning * into r;
    assert r.closed_at is not null and r.retention_expires_at is not null, 'Final cancellation starts retention';
    update retention_fixture set status = 'Approved' where id = 1 returning * into r;
    assert r.retention_expires_at is null, 'Approval alone is not completion';
    update retention_fixture set status = 'Completed' where id = 1;
    update retention_fixture set closed_at = null where id = 1;
    update retention_fixture set description = 'legacy edit' where id = 1 returning * into r;
    assert r.retention_expires_at is null, 'Unknown historic dates must remain unexpired';
    perform public.set_incident_report_retention_years(4);
    update retention_fixture set closed_at = '2024-02-29 12:00:00+00' where id = 1 returning * into r;
    assert r.retention_expires_at = '2028-02-29 12:00:00+00'::timestamptz, 'Saved duration must control expiry';
    update retention_fixture set status = 'Received' where id = 1;
    update retention_fixture set status = 'Resolved' where id = 1 returning * into r;
    assert r.closed_at is not null, 'Resolved status must start retention too';
end;
$$;
rollback;

