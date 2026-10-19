begin;

alter table public.plate_logs
    add column if not exists movement_type text;

alter table public.plate_logs
    drop constraint if exists plate_logs_movement_type_check;

alter table public.plate_logs
    add constraint plate_logs_movement_type_check
    check (movement_type in ('entry', 'exit'));

create index if not exists plate_logs_plate_detected_at_idx
    on public.plate_logs (upper(regexp_replace(plate_number, '[[:space:]-]+', '', 'g')), detected_at desc, id desc);

with ordered_logs as (
    select
        id,
        case when row_number() over (
            partition by upper(regexp_replace(plate_number, '[[:space:]-]+', '', 'g'))
            order by detected_at, id
        ) % 2 = 1 then 'entry' else 'exit' end as inferred_movement
    from public.plate_logs
    where movement_type is null
)
update public.plate_logs as logs
set movement_type = ordered_logs.inferred_movement
from ordered_logs
where logs.id = ordered_logs.id;

create or replace function public.record_vehicle_detection(
    p_plate_number text,
    p_plate_type text default null,
    p_confidence numeric default null,
    p_detected_at timestamptz default now(),
    p_camera_name text default null,
    p_image_url text default null,
    p_status text default null
)
returns public.plate_logs
language plpgsql
security definer
set search_path = ''
as $$
declare
    normalized_plate text;
    previous_movement text;
    inserted_log public.plate_logs;
begin
    if p_plate_number is null or btrim(p_plate_number) = '' then
        raise exception 'Plate number is required' using errcode = '22023';
    end if;

    normalized_plate := upper(regexp_replace(btrim(p_plate_number), '[[:space:]-]+', '', 'g'));
    if normalized_plate = '' then
        raise exception 'Plate number is required' using errcode = '22023';
    end if;

    perform pg_advisory_xact_lock(hashtextextended(normalized_plate, 0));

    select logs.movement_type
    into previous_movement
    from public.plate_logs as logs
    where upper(regexp_replace(logs.plate_number, '[[:space:]-]+', '', 'g')) = normalized_plate
      and logs.detected_at <= coalesce(p_detected_at, now())
    order by logs.detected_at desc, logs.id desc
    limit 1;

    insert into public.plate_logs (
        plate_number,
        plate_type,
        confidence,
        detected_at,
        camera_name,
        image_url,
        status,
        movement_type
    )
    values (
        normalized_plate,
        p_plate_type,
        p_confidence,
        coalesce(p_detected_at, now()),
        p_camera_name,
        p_image_url,
        p_status,
        case when previous_movement = 'entry' then 'exit' else 'entry' end
    )
    returning * into inserted_log;

    return inserted_log;
end;
$$;

revoke all on function public.record_vehicle_detection(text, text, numeric, timestamptz, text, text, text)
    from public, anon, authenticated;
grant execute on function public.record_vehicle_detection(text, text, numeric, timestamptz, text, text, text)
    to service_role;

commit;
