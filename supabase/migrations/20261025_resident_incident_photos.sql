begin;

-- Include only photo references, not arbitrary metadata or reporter identity.
create or replace function personnel_private.incident_employee_projection(r jsonb) returns jsonb
language sql immutable set search_path='' as $$
    select jsonb_build_object('incident_code',r->>'incident_code','incident_type',r->>'incident_type',
        'description',r->>'description','location',r->>'location','occurred_at',r->>'occurred_at','status',r->>'status',
        'photos',coalesce((select jsonb_agg(photo order by position) from (
            select position,case when jsonb_typeof(value)='string' then value #>> '{}'
                when jsonb_typeof(value)='object' then coalesce(value->>'url',value->>'path',value->>'name',value->>'filePath',value->>'filename') end as photo
            from jsonb_array_elements(case when jsonb_typeof(r->'photos')='array' then r->'photos' else '[]'::jsonb end)
                with ordinality as attachments(value,position)
        ) references_only where nullif(btrim(photo),'') is not null),'[]'::jsonb));
$$;

-- Existing closed records can recover the current attachments only while the
-- incident is still in its recorded closed status. Never replace other fields.
update public.incident_responder_assignments a
set closed_incident=a.closed_incident || jsonb_build_object('photos',personnel_private.incident_employee_projection(to_jsonb(i))->'photos')
from public.incident_reports i where a.incident_id=i.id and a.closed_incident is not null
    and not (a.closed_incident ? 'photos') and a.closed_incident->>'status'=i.status::text
    and lower(i.status::text) in ('completed','cancelled','canceled');

commit;
