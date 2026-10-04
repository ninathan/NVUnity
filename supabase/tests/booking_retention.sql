-- Optional. Run in a TEST database after the booking migration; all changes roll back.
begin;
update public.data_retention_policies set retention_years = 3 where module = 'facility_reservations';
create temporary table booking_retention_fixture (
    id integer primary key, status text, reservation_date date, reservation_time text,
    reservation_end_time text, facility_name text, total_price numeric,
    downpayment_amount numeric, payment_status text, payment_method text,
    proof_of_payment_uri text, closed_at timestamptz, retention_expires_at timestamptz,
    retention_hold boolean default false, archived_at timestamptz,
    retention_cancelled_at timestamptz, retention_financial_settled_at timestamptz
);
create trigger booking_lifecycle before insert or update on booking_retention_fixture
for each row execute function public.track_booking_retention();
do $$
declare r booking_retention_fixture%rowtype;
begin
    assert public.booking_retention_end('2024-02-29', '09:00 PM') = '2024-02-29 13:00:00+00'::timestamptz, 'Use Philippine time';
    assert public.booking_retention_end('2024-02-30', '09:00 PM') is null, 'Reject impossible dates';
    assert public.booking_retention_end('2024-02-29', null) is null, 'Missing ends are unknown';
    insert into booking_retention_fixture (id, status, reservation_date, reservation_time, reservation_end_time)
        values (1, 'Pending', '2024-02-29', '08:00 PM', '09:00 PM');
    select * into r from booking_retention_fixture where id = 1;
    assert r.retention_expires_at is null, 'Pending bookings cannot expire';
    update booking_retention_fixture set status = 'Confirmed' where id = 1 returning * into r;
    assert r.retention_expires_at is null, 'No archiving before financial review';
    update booking_retention_fixture set retention_financial_settled_at = '2024-02-28 00:00:00+00'
        where id = 1 returning * into r;
    assert r.closed_at = '2024-02-29 13:00:00+00'::timestamptz, 'Use later booking end';
    assert r.retention_expires_at = '2027-02-28 13:00:00+00'::timestamptz, 'Three calendar years';
    update booking_retention_fixture set retention_financial_settled_at = '2024-03-10 00:00:00+00'
        where id = 1 returning * into r;
    assert r.closed_at = '2024-03-10 00:00:00+00'::timestamptz, 'Use later review time';
    update booking_retention_fixture set retention_hold = true where id = 1 returning * into r;
    assert r.retention_hold and r.closed_at = '2024-03-10 00:00:00+00'::timestamptz, 'Holds must not reset closure';
    update booking_retention_fixture set downpayment_amount = 100 where id = 1 returning * into r;
    assert r.retention_financial_settled_at is null and r.retention_expires_at is null, 'Payment edits require another review';
    update booking_retention_fixture set status = 'Cancelled' where id = 1 returning * into r;
    assert r.retention_cancelled_at is not null and r.retention_expires_at is null, 'Cancellation must await refund review';
    update booking_retention_fixture set retention_financial_settled_at = now() where id = 1 returning * into r;
    assert r.retention_expires_at is not null, 'Reviewed cancellation becomes scheduled';
    update booking_retention_fixture set archived_at = now() where id = 1;
    update booking_retention_fixture set status = 'Pending' where id = 1 returning * into r;
    assert r.archived_at is null and r.retention_expires_at is null and r.retention_cancelled_at is null, 'Reopening clears archive and dates';
    update booking_retention_fixture set status = 'Confirmed', reservation_end_time = null where id = 1;
    update booking_retention_fixture set retention_financial_settled_at = now() where id = 1 returning * into r;
    assert r.retention_expires_at is null, 'Do not guess missing end times';
end;
$$;
rollback;
