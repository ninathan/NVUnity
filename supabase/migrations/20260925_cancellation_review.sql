begin;

-- The mobile app already writes to public.cancellation_requests.
-- Preserve its existing columns, policies and submission workflow.
alter table public.cancellation_requests
    add column if not exists review_note text;

-- Abort rather than silently discard any existing duplicate pending requests.
create unique index if not exists cancellation_one_pending_per_resident
    on public.cancellation_requests (requested_by, target_type, target_id)
    where status = 'Pending';
create index if not exists cancellation_review_queue
    on public.cancellation_requests (target_type, status, requested_at desc, id desc);

create or replace function public.review_cancellation_request(
    p_request_id uuid,
    p_decision text,
    p_note text,
    p_reviewer uuid
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
    cancellation public.cancellation_requests%rowtype;
    staff public.admin_users%rowtype;
    target_table text;
    previous_status text;
    clean_note text := btrim(coalesce(p_note, ''));
begin
    select * into staff from public.admin_users
        where auth_user_id = p_reviewer and role = 'Admin' and status = 'Active';
    if not found then
        raise exception 'Only active administrators can review cancellations.' using errcode = '42501';
    end if;
    if p_decision is null or p_decision not in ('Approved', 'Rejected') then
        raise exception 'Invalid cancellation decision.';
    end if;
    if length(clean_note) > 500 or (p_decision = 'Rejected' and clean_note = '') then
        raise exception 'Provide a rejection reason of up to 500 characters.';
    end if;

    -- Serialize competing decisions; both updates commit or both roll back.
    select * into cancellation from public.cancellation_requests
        where id = p_request_id for update;
    if not found then
        raise exception 'Cancellation request not found.' using errcode = 'P0002';
    end if;
    if cancellation.status is distinct from 'Pending' then
        raise exception 'This cancellation request has already been reviewed. Refresh the list.';
    end if;

    target_table := case cancellation.target_type
        when 'booking' then 'facility_reservations'
        when 'incident' then 'incident_reports'
        when 'request' then 'service_requests'
        else null end;
    if target_table is null then
        raise exception 'Unsupported cancellation target.';
    end if;

    if p_decision = 'Approved' then
        execute format('select status::text from public.%I where id = $1 for update', target_table)
            into previous_status using cancellation.target_id;
        if previous_status is null then
            raise exception 'The original record is missing or has no status. Reject this request instead.';
        end if;
        if lower(btrim(previous_status)) in ('completed', 'complete', 'done', 'resolved', 'cancelled', 'canceled') then
            raise exception 'The original record is already completed or cancelled. Reject this request instead.';
        end if;
        execute format('update public.%I set status = ''Cancelled'' where id = $1', target_table)
            using cancellation.target_id;
    end if;

    -- Literal assignments also support an existing enum status column.
    if p_decision = 'Approved' then
        update public.cancellation_requests set status = 'Approved', reviewed_by = p_reviewer,
            reviewed_at = now(), review_note = nullif(clean_note, '')
            where id = p_request_id returning * into cancellation;
    else
        update public.cancellation_requests set status = 'Rejected', reviewed_by = p_reviewer,
            reviewed_at = now(), review_note = clean_note
            where id = p_request_id returning * into cancellation;
    end if;

    insert into public.audit_logs (actor_id, actor_name, actor_role, action, entity_type, entity_id, outcome, details)
    values (p_reviewer, staff.full_name, staff.role, 'cancellation_request.' || lower(p_decision),
        'cancellation_requests', cancellation.id::text, 'success', jsonb_build_object(
            'reference', cancellation.target_code, 'target_type', cancellation.target_type,
            'target_id', cancellation.target_id, 'review_note', clean_note,
            'before', jsonb_build_object('status', 'Pending', 'target_status', previous_status),
            'after', jsonb_build_object('status', p_decision,
                'target_status', case when p_decision = 'Approved' then 'Cancelled' else previous_status end)));

    return to_jsonb(cancellation);
end;
$$;

-- The server verifies the session and passes its verified administrator ID.
-- Mobile clients must never invoke the review function directly.
revoke all on function public.review_cancellation_request(uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.review_cancellation_request(uuid, text, text, uuid) to service_role;

commit;
