begin;
alter table public.employee_incident_updates add column evidence_paths text[] not null default '{}'
    check (cardinality(evidence_paths) <= 3);

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('incident-work-evidence','incident-work-evidence',false,5242880,array['image/jpeg','image/png','image/webp']);

-- Assignment rows are Admin-only, so storage ownership checks use a narrowly
-- scoped helper without exposing incident data or other employees' assignments.
create function personnel_private.owns_incident_evidence(p_path text,p_upload boolean) returns boolean
language sql stable security definer set search_path='' as $$
    select split_part(p_path,'/',1)=auth.uid()::text and exists (
        select 1 from public.incident_responder_assignments a
        where a.id::text=split_part(p_path,'/',2) and a.employee_id=personnel_private.own_employee_id()
        and (not p_upload or (a.ended_at is null and exists (
            select 1 from public.incident_reports i where i.id=a.incident_id and i.archived_at is null
                and lower(i.status::text) not in ('completed','cancelled','canceled'))))
    );
$$;
revoke all on function personnel_private.owns_incident_evidence(text,boolean) from public;
grant execute on function personnel_private.owns_incident_evidence(text,boolean) to authenticated;
create policy incident_evidence_read on storage.objects for select to authenticated using (
    bucket_id='incident-work-evidence' and ((select personnel_private.is_admin()) or personnel_private.owns_incident_evidence(name,false)));
create policy incident_evidence_insert on storage.objects for insert to authenticated with check (
    bucket_id='incident-work-evidence' and personnel_private.owns_incident_evidence(name,true));
create policy incident_evidence_read_boundary on storage.objects as restrictive for select to authenticated using (
    bucket_id<>'incident-work-evidence' or (select personnel_private.is_admin()) or personnel_private.owns_incident_evidence(name,false));
create policy incident_evidence_insert_boundary on storage.objects as restrictive for insert to authenticated with check (
    bucket_id<>'incident-work-evidence' or personnel_private.owns_incident_evidence(name,true));
create policy incident_evidence_no_edit on storage.objects as restrictive for update to authenticated
    using(bucket_id<>'incident-work-evidence') with check(bucket_id<>'incident-work-evidence');
create policy incident_evidence_no_delete on storage.objects as restrictive for delete to authenticated
    using(bucket_id<>'incident-work-evidence');

-- Reuse the existing transactional progress workflow and locks.
alter function public.record_incident_work(uuid,text,text) set schema personnel_private;
revoke all on function personnel_private.record_incident_work(uuid,text,text) from public,authenticated,service_role;
create function public.record_incident_work(p_incident_id uuid,p_action text,p_note text,p_evidence text[] default '{}') returns uuid
language plpgsql security definer set search_path='' as $$
declare result_id uuid; assignment uuid; photo text;
begin
    if p_evidence is null or cardinality(p_evidence)>3 then raise exception 'Attach at most three photos'; end if;
    result_id:=personnel_private.record_incident_work(p_incident_id,p_action,p_note);
    select assignment_id into assignment from public.employee_incident_updates where id=result_id;
    foreach photo in array p_evidence loop
        if photo is null or split_part(photo,'/',1)<>auth.uid()::text or split_part(photo,'/',2)<>assignment::text
            or not exists(select 1 from storage.objects where bucket_id='incident-work-evidence' and name=photo) then
            raise exception 'Photo is not an uploaded file for this incident assignment' using errcode='42501';
        end if;
    end loop;
    update public.employee_incident_updates set evidence_paths=p_evidence where id=result_id;
    return result_id;
end $$;
revoke all on function public.record_incident_work(uuid,text,text,text[]) from public;
grant execute on function public.record_incident_work(uuid,text,text,text[]) to authenticated;
commit;
