begin;
alter table public.service_request_assignments add column work_status text not null default 'Assigned'
    check (work_status in ('Assigned', 'Accepted', 'In Progress', 'Awaiting verification', 'Completed'));
alter table public.employee_request_updates drop constraint employee_request_updates_proposed_status_check;
alter table public.employee_request_updates add constraint employee_request_updates_proposed_status_check
    check (proposed_status in ('Accepted', 'In Progress', 'Progress update', 'Completed'));
alter table public.employee_request_updates drop constraint employee_request_updates_review_status_check;
alter table public.employee_request_updates add constraint employee_request_updates_review_status_check
    check (review_status in ('Recorded', 'Pending', 'Approved', 'Rejected', 'Superseded'));
alter table public.employee_request_updates add column evidence_paths text[] not null default '{}'
    check (cardinality(evidence_paths) <= 3);

update public.service_request_assignments a set work_status = case
    when a.completed_request is not null then 'Completed'
    when exists (select 1 from public.employee_request_updates u where u.assignment_id = a.id and u.review_status = 'Pending' and u.proposed_status = 'Completed') then 'Awaiting verification'
    when exists (select 1 from public.employee_request_updates u where u.assignment_id = a.id and u.proposed_status = 'In Progress' and u.review_status in ('Pending', 'Approved')) then 'In Progress'
    else 'Assigned' end;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('employee-work-evidence', 'employee-work-evidence', false, 5242880, array['image/jpeg','image/png','image/webp']);
create policy employee_work_evidence_read on storage.objects for select to authenticated using (
    bucket_id = 'employee-work-evidence' and ((select personnel_private.is_admin()) or
        ((storage.foldername(name))[1] = (select auth.uid())::text and exists (
            select 1 from public.service_request_assignments a where a.id::text = (storage.foldername(name))[2]
                and a.employee_id = (select personnel_private.own_employee_id())))));
create policy employee_work_evidence_insert on storage.objects for insert to authenticated with check (
    bucket_id = 'employee-work-evidence' and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (select 1 from public.service_request_assignments a where a.id::text = (storage.foldername(name))[2]
        and a.employee_id = (select personnel_private.own_employee_id()) and a.ended_at is null));

create policy employee_work_evidence_read_boundary on storage.objects as restrictive for select to authenticated using (
    bucket_id <> 'employee-work-evidence' or ((select personnel_private.is_admin()) or
        ((storage.foldername(name))[1] = (select auth.uid())::text and exists (
            select 1 from public.service_request_assignments a where a.id::text = (storage.foldername(name))[2]
                and a.employee_id = (select personnel_private.own_employee_id())))));
create policy employee_work_evidence_insert_boundary on storage.objects as restrictive for insert to authenticated with check (
    bucket_id <> 'employee-work-evidence' or (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (select 1 from public.service_request_assignments a where a.id::text = (storage.foldername(name))[2]
        and a.employee_id = (select personnel_private.own_employee_id()) and a.ended_at is null));

create policy employee_work_evidence_no_edit on storage.objects as restrictive for update to authenticated using (bucket_id <> 'employee-work-evidence') with check (bucket_id <> 'employee-work-evidence');
create policy employee_work_evidence_no_delete on storage.objects as restrictive for delete to authenticated using (bucket_id <> 'employee-work-evidence');

create function public.record_employee_work(p_request_id uuid, p_source text, p_action text, p_note text, p_evidence text[] default '{}')
returns uuid language plpgsql security definer set search_path = '' as $$
declare eid uuid := personnel_private.own_employee_id(); a public.service_request_assignments%rowtype;
    current_status text; archived timestamptz; reference text; employee_name text; result_id uuid; photo text;
begin
    if eid is null then raise exception 'Active employee access required' using errcode = '42501'; end if;
    if p_source is null or p_source not in ('public','nv_admin') or to_regclass(format('%I.service_requests',p_source)) is null then raise exception 'Invalid request source'; end if;
    if p_action is null or p_action not in ('Accepted','In Progress','Progress update','Completed') then raise exception 'Invalid work action'; end if;
    if p_note is null or length(btrim(p_note)) not between 1 and 2000 then raise exception 'Add a remark (1–2000 characters)'; end if;
    if p_evidence is null or cardinality(p_evidence) > 3 then raise exception 'Attach at most three photos'; end if;
    execute format('select status,archived_at,request_code from %I.service_requests where id=$1 for update',p_source)
        into current_status,archived,reference using p_request_id;
    select * into a from public.service_request_assignments where employee_id=eid and ended_at is null
        and case when p_source='public' then service_request_id=p_request_id else admin_service_request_id=p_request_id end for update;
    if a.id is null or current_status is null then raise exception 'Request not assigned to you' using errcode='42501'; end if;
    select full_name into employee_name from public.employees where id=eid and employment_status='Active' for share;
    if employee_name is null then raise exception 'Active employee access required' using errcode='42501'; end if;
    if archived is not null or lower(current_status) in ('completed','cancelled','canceled') then raise exception 'Request is closed or archived'; end if;
    if exists(select 1 from public.employee_request_updates where assignment_id=a.id and review_status='Pending') then
        raise exception 'Wait for the pending admin review before adding another update' using errcode='40001'; end if;
    if (p_action='Accepted' and a.work_status<>'Assigned') or (p_action='In Progress' and a.work_status<>'Accepted')
        or (p_action in ('Progress update','Completed') and a.work_status<>'In Progress') then
        raise exception 'Work progress changed. Accept the assignment, then start work before submitting progress or completion.' using errcode='40001'; end if;
    foreach photo in array p_evidence loop
        if photo is null or split_part(photo,'/',1) <> auth.uid()::text or split_part(photo,'/',2) <> a.id::text
            or not exists(select 1 from storage.objects where bucket_id='employee-work-evidence' and name=photo) then
            raise exception 'Photo is not an uploaded file for this assignment' using errcode='42501'; end if;
    end loop;
    if p_action='Completed' then
        result_id := public.submit_employee_request_update(p_request_id,p_source,'Completed',p_note);
        update public.employee_request_updates set evidence_paths=p_evidence where id=result_id;
        update public.service_request_assignments set work_status='Awaiting verification' where id=a.id;
    else
        insert into public.employee_request_updates(assignment_id,employee_id,request_id,request_source,request_code,
            previous_status,proposed_status,employee_note,review_status,evidence_paths)
        values(a.id,eid,p_request_id,p_source,reference,current_status,p_action,btrim(p_note),'Recorded',p_evidence) returning id into result_id;
        update public.service_request_assignments set work_status=case when p_action='Progress update' then 'In Progress' else p_action end where id=a.id;
        insert into public.audit_logs(actor_id,actor_name,actor_role,action,entity_type,entity_id,details)
        values(auth.uid(),employee_name,'Employee','service_request.work_progress','service_requests',p_request_id::text,
            jsonb_build_object('source',p_source,'update_id',result_id,'work_status',p_action));
    end if;
    return result_id;
end $$;
revoke all on function public.record_employee_work(uuid,text,text,text,text[]) from public;
grant execute on function public.record_employee_work(uuid,text,text,text,text[]) to authenticated;
-- New clients must use the transition checks above; old direct submissions cannot skip them.
revoke execute on function public.submit_employee_request_update(uuid,text,text,text) from authenticated;

create function personnel_private.sync_reviewed_work() returns trigger language plpgsql security definer set search_path='' as $$
begin
    if old.review_status='Pending' and new.review_status in ('Approved','Rejected') then
        update public.service_request_assignments set work_status=case
            when new.review_status='Approved' and new.proposed_status='Completed' then 'Completed' else 'In Progress' end
        where id=new.assignment_id and ended_at is null;
    end if;
    return new;
end $$;
revoke all on function personnel_private.sync_reviewed_work() from public;
create trigger sync_reviewed_work after update of review_status on public.employee_request_updates
    for each row execute function personnel_private.sync_reviewed_work();

create function public.get_employee_work(p_request_id uuid,p_source text) returns jsonb
language sql stable security definer set search_path='' as $$
    select jsonb_build_object('assignment_id',a.id,'work_status',case when a.completed_request is not null then 'Completed' else a.work_status end)
    from public.service_request_assignments a where a.employee_id=personnel_private.own_employee_id()
        and (a.ended_at is null or a.completed_request is not null)
        and case when p_source='public' then a.service_request_id=p_request_id when p_source='nv_admin' then a.admin_service_request_id=p_request_id else false end
    order by a.assigned_at desc,a.id limit 1;
$$;
revoke all on function public.get_employee_work(uuid,text) from public;
grant execute on function public.get_employee_work(uuid,text) to authenticated;
create or replace function public.get_employee_requests(p_request_id uuid default null, p_source text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare eid uuid := personnel_private.own_employee_id(); a record; r jsonb; result jsonb := '[]'::jsonb;
    rid uuid; s text; pending_status text;
begin
    if eid is null then raise exception 'Active employee access required' using errcode = '42501'; end if;
    if p_source is not null and p_source not in ('public', 'nv_admin') then raise exception 'Invalid request source'; end if;
    for a in select distinct on (x.service_request_id, x.admin_service_request_id) x.*
        from public.service_request_assignments x where x.employee_id = eid and (x.ended_at is null or x.completed_request is not null)
        order by x.service_request_id, x.admin_service_request_id, x.assigned_at desc, x.id loop
        s := case when a.service_request_id is not null then 'public' else 'nv_admin' end;
        rid := coalesce(a.service_request_id, a.admin_service_request_id);
        if p_request_id is not null and rid <> p_request_id then continue; end if;
        if p_source is not null and s <> p_source then continue; end if;
        if a.ended_at is not null then r := a.completed_request;
        else
            execute format('select jsonb_build_object(''request_code'', request_code, ''category'', coalesce(to_jsonb(r)->>''category'', to_jsonb(r)->>''request_type''),
                ''description'', to_jsonb(r)->>''description'', ''location'', coalesce(to_jsonb(r)->>''location'', to_jsonb(r)->>''unit_number''),
                ''priority'', to_jsonb(r)->>''priority'', ''status'', status) from %I.service_requests r where id = $1 and archived_at is null', s) into r using rid;
        end if;
        if r is null then continue; end if;
        select proposed_status into pending_status from public.employee_request_updates where assignment_id = a.id and review_status = 'Pending';
        result := result || jsonb_build_array(r || jsonb_build_object('id', rid, 'source', s,
            'assignment_id', a.id, 'assigned_at', a.assigned_at, 'scheduled_start', a.scheduled_start,
            'scheduled_end', a.scheduled_end, 'completed_at', case when a.completed_request is not null then a.ended_at end,
            'work_status', case when a.completed_request is not null then 'Completed' else a.work_status end, 'pending_status', pending_status));
    end loop;
    return result;
end $$;
commit;
