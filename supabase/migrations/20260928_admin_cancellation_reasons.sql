begin;

alter table public.facility_reservations add column if not exists cancellation_reason text;
alter table public.service_requests add column if not exists cancellation_reason text;
alter table public.incident_reports add column if not exists cancellation_reason text;

do $$ begin
    if to_regclass('nv_admin.service_requests') is not null then
        execute 'alter table nv_admin.service_requests add column if not exists cancellation_reason text';
    end if;
end $$;

-- A reviewed resident request uses the administrator's note when supplied,
-- otherwise the resident's original reason remains visible on the record.
create or replace function public.set_reviewed_cancellation_reason()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
    if new.status = 'Approved' and old.status is distinct from 'Approved' then
        case new.target_type
            when 'booking' then update public.facility_reservations set cancellation_reason = coalesce(nullif(btrim(new.review_note), ''), new.reason) where id = new.target_id;
            when 'request' then update public.service_requests set cancellation_reason = coalesce(nullif(btrim(new.review_note), ''), new.reason) where id = new.target_id;
            when 'incident' then update public.incident_reports set cancellation_reason = coalesce(nullif(btrim(new.review_note), ''), new.reason) where id = new.target_id;
        end case;
    end if;
    return new;
end;
$$;

drop trigger if exists cancellation_review_reason on public.cancellation_requests;
create trigger cancellation_review_reason after update of status on public.cancellation_requests
for each row execute function public.set_reviewed_cancellation_reason();

commit;
