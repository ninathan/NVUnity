-- Optional: TEST database after the monitoring migrations and sensor-event settings migration. Rolls back all fixtures.
begin;
update public.data_retention_policies set retention_years = 5 where module = 'plate_logs';
update public.data_retention_policies set retention_years = 5 where module = 'occupancy_events';
create temporary table vehicle_retention_fixture (
    id integer primary key, detected_at timestamptz, status text,
    retention_expires_at timestamptz, retention_hold boolean default false, archived_at timestamptz
);
create trigger vehicle_test before insert or update on vehicle_retention_fixture
for each row execute function public.track_vehicle_retention();
create temporary table sensor_retention_fixture (
    id integer primary key, occurred_at timestamptz, message text,
    retention_expires_at timestamptz, retention_hold boolean default false, archived_at timestamptz
);
create trigger sensor_test before insert or update on sensor_retention_fixture
for each row execute function public.track_sensor_event_retention();
do $$
declare v vehicle_retention_fixture%rowtype; s sensor_retention_fixture%rowtype;
begin
    insert into vehicle_retention_fixture (id, detected_at) values (1, '2024-02-29 12:00:00+00') returning * into v;
    assert v.retention_expires_at = '2029-02-28 12:00:00+00'::timestamptz, 'Vehicle five-calendar-year expiry';
    update vehicle_retention_fixture set status = 'matched', retention_hold = true where id = 1 returning * into v;
    assert v.retention_expires_at = '2029-02-28 12:00:00+00'::timestamptz and v.retention_hold, 'Edits do not restart retention';
    insert into sensor_retention_fixture (id, occurred_at) values (1, '2024-02-29 12:00:00+00') returning * into s;
    assert s.retention_expires_at = '2029-02-28 12:00:00+00'::timestamptz, 'Event five-calendar-year expiry';
    update sensor_retention_fixture set message = 'changed', archived_at = now() where id = 1 returning * into s;
    assert s.retention_expires_at = '2029-02-28 12:00:00+00'::timestamptz, 'Message edits do not restart retention';
    update sensor_retention_fixture set occurred_at = '2026-10-04 00:00:00+00' where id = 1 returning * into s;
    assert s.archived_at is null and s.retention_expires_at = '2031-10-04 00:00:00+00'::timestamptz, 'Corrected event timestamp recalculates dates';
    insert into sensor_retention_fixture (id) values (2) returning * into s;
    assert s.retention_expires_at is null, 'Missing timestamps remain unexpired';
    perform public.set_sensor_event_retention_years(2);
    update sensor_retention_fixture set message = 'policy changed' where id = 1 returning * into s;
    assert s.retention_expires_at = '2028-10-04 00:00:00+00'::timestamptz, 'Event expiry uses configured duration';
    begin
        perform public.set_sensor_event_retention_years(11);
        raise exception 'Expected invalid duration rejection';
    exception when raise_exception then
        assert SQLERRM = 'Enter 1 to 10 whole years', 'Duration validation';
    end;
end;
$$;
rollback;
