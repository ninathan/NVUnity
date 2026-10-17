begin;

-- A narrow resident projection; do not grant access to the employee directory.
create or replace function public.get_resident_report_details(p_source text, p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare report jsonb; assignment jsonb; personnel jsonb; target_id uuid := p_id; linked boolean := false;
begin
    if auth.uid() is null then raise exception 'Sign in to view this report' using errcode='42501'; end if;
    if p_source = 'request' then
        select to_jsonb(r) into report from public.service_requests r where r.id=p_id and r.created_by=auth.uid();
    elsif p_source = 'incident' then
        select to_jsonb(r) into report from public.incident_reports r where r.id=p_id and r.created_by=auth.uid();
    else
        raise exception 'Unsupported report type' using errcode='22023';
    end if;
    if report is null then raise exception 'Report not found or unavailable' using errcode='42501'; end if;

    if p_source = 'incident' then
        select l.primary_incident_id into target_id from public.incident_report_links l
            where l.incident_id=p_id and l.unlinked_at is null;
        linked := target_id is not null;
        target_id := coalesce(target_id,p_id);
        select to_jsonb(a) into assignment from public.incident_responder_assignments a
            where a.incident_id=target_id
              and (a.ended_at is null or report->>'status' in ('Completed','Cancelled'))
            order by (a.ended_at is null) desc,a.assigned_at desc,a.id desc limit 1;
    else
        select to_jsonb(a) into assignment from public.service_request_assignments a
            where a.service_request_id=p_id
              and (a.ended_at is null or report->>'status' in ('Completed','Cancelled'))
            order by (a.ended_at is null) desc,a.assigned_at desc,a.id desc limit 1;
    end if;
    if assignment is not null then
        select jsonb_build_object('name',e.full_name,'type',e.employee_type,'company',e.company_name,
            'phone',e.work_phone,'email',e.work_email,
            'assigned_at',assignment->>'assigned_at','ended_at',assignment->>'ended_at',
            'work_status',assignment->>'work_status') into personnel
        from public.employees e where e.id=(assignment->>'employee_id')::uuid;
    end if;
    return jsonb_build_object(
        'id',p_id,'source',p_source,'code',coalesce(report->>'request_code',report->>'incident_code'),
        'category',coalesce(report->>'category',report->>'incident_type'),
        'description',report->>'description','location',report->>'location','priority',report->>'priority',
        'status',report->>'status','created_at',report->>'created_at','occurred_at',report->>'occurred_at',
        'closed_at',report->>'closed_at','cancellation_reason',report->>'cancellation_reason',
        'photos',coalesce(report->'photos','[]'::jsonb),'linked',linked,'personnel',personnel);
end $$;
revoke all on function public.get_resident_report_details(text,uuid) from public,anon;
grant execute on function public.get_resident_report_details(text,uuid) to authenticated;

commit;
