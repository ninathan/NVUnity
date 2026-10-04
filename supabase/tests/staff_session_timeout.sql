-- Optional staging-only test. Requires an existing active staff login session.
-- All changes roll back. Run as postgres after the session timeout migration.
begin;
do $$
declare sid uuid; uid uuid; result jsonb;
begin
    select s.id, s.user_id into sid, uid from auth.sessions s
    join public.admin_users a on a.auth_user_id = s.user_id
    where a.status = 'Active' and a.role in ('Admin', 'Security') limit 1;
    if sid is null then raise exception 'Sign in with a staging staff account before running this test'; end if;
    perform set_config('request.jwt.claims', jsonb_build_object('sub', uid, 'session_id', sid, 'role', 'authenticated')::text, true);
    update public.staff_security_settings set session_timeout_minutes = 15 where id;
    insert into public.staff_session_activity(session_id, last_activity_at, expired)
    values (sid, now() - interval '10 minutes', false)
    on conflict (session_id) do update set last_activity_at = excluded.last_activity_at, expired = false;
    result := public.check_staff_session(false);
    assert (result->>'valid')::boolean, 'A recent session must be valid';
    assert (select last_activity_at < now() - interval '9 minutes' from public.staff_session_activity where session_id = sid), 'Polling must not extend inactivity';
    result := public.check_staff_session(true);
    assert (result->>'expires_at')::timestamptz > now() + interval '14 minutes', 'User activity extends deadline';
    update public.staff_session_activity set last_activity_at = now() - interval '16 minutes' where session_id = sid;
    result := public.check_staff_session(true);
    assert not (result->>'valid')::boolean, 'Activity cannot revive an expired session';
    update public.staff_security_settings set session_timeout_minutes = 60 where id;
    result := public.check_staff_session(true);
    assert not (result->>'valid')::boolean, 'A policy increase cannot revive a marked-expired session';
    begin
        update public.staff_security_settings set session_timeout_minutes = 14 where id;
        raise exception 'Expected invalid timeout rejection';
    exception when check_violation then null;
    end;
end;
$$;
rollback;
