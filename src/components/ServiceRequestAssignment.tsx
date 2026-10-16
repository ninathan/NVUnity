'use client';

import { useCallback, useEffect, useState } from 'react';
import EmployeeForm from '@/components/EmployeeForm';
import { availabilityOptions, employeeCode, scheduleLabel, type Employee } from '@/lib/employees';
import { matchesSpecialization, type RequestAssignment } from '@/lib/serviceRequestAssignment';

const control = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500';
const time = (value: string) => new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' }).format(new Date(value));
const local = (value: string | null) => value ? new Date(Date.parse(value) + 8 * 3600000).toISOString().slice(0, 16) : '';

export default function ServiceRequestAssignment({ requestId, source, category, status, archived }: {
    requestId: string; source: 'public' | 'nv_admin'; category: string; status: string; archived: boolean;
}) {
    const [employees, setEmployees] = useState<Employee[]>([]);
    const [catalog, setCatalog] = useState<string[]>([]);
    const [assignments, setAssignments] = useState<RequestAssignment[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [editing, setEditing] = useState(false);
    const [addingContractor, setAddingContractor] = useState(false);
    const [busy, setBusy] = useState(false);
    const [selectedId, setSelectedId] = useState('');
    const [expectedId, setExpectedId] = useState<string | null>(null);
    const [allSkills, setAllSkills] = useState(false);
    const [availability, setAvailability] = useState('Available');
    const [search, setSearch] = useState('');
    const [reason, setReason] = useState('');
    const [start, setStart] = useState('');
    const [end, setEnd] = useState('');
    const [removing, setRemoving] = useState(false);
    const closed = archived || ['completed', 'cancelled', 'canceled'].includes(status.toLowerCase());
    const current = assignments.find(a => !a.ended_at);
    const person = employees.find(e => e.id === current?.employee_id);
    const selected = employees.find(e => e.id === selectedId);
    const candidates = employees.filter(e => e.employment_status === 'Active'
        && (allSkills || matchesSpecialization(e.specializations, category))
        && (!availability || e.availability === availability)
        && `${e.full_name} ${e.company_name || ''} ${employeeCode(e.employee_number)}`.toLowerCase().includes(search.toLowerCase()))
        .sort((a, b) => a.active_assignments - b.active_assignments || a.full_name.localeCompare(b.full_name));

    const load = useCallback(async (signal?: AbortSignal) => {
        setLoading(true); setError('');
        try {
            const responses = await Promise.all([
                fetch(`/api/admin/service-request-assignments?request_id=${requestId}&source=${source}`, { cache: 'no-store', signal }),
                fetch('/api/admin/employees', { cache: 'no-store', signal }),
            ]);
            const data = await Promise.all(responses.map(r => r.json()));
            responses.forEach((r, i) => { if (!r.ok) throw new Error(data[i].error || 'Unable to load assignment details.'); });
            if (signal?.aborted) return;
            setAssignments(data[0].assignments); setEmployees(data[1].employees); setCatalog(data[1].specializations);
        } catch (err) { if (!signal?.aborted) setError(err instanceof Error ? err.message : 'Unable to load assignment details.'); }
        finally { if (!signal?.aborted) setLoading(false); }
    }, [requestId, source]);
    useEffect(() => { const controller = new AbortController(); void load(controller.signal); return () => controller.abort(); }, [load, status, archived]);

    function edit(remove = false) {
        setSelectedId(current?.employee_id || ''); setExpectedId(current?.id || null); setReason('');
        setStart(local(current?.scheduled_start || null)); setEnd(local(current?.scheduled_end || null));
        setRemoving(remove); setEditing(true); setError(''); setNotice('');
    }
    async function save() {
        setBusy(true); setError(''); setNotice('');
        try {
            const response = await fetch('/api/admin/service-request-assignments', { method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ request_id: requestId, source, employee_id: removing ? null : selectedId,
                    expected_assignment_id: expectedId, reason,
                    scheduled_start: !removing && start ? `${start}:00+08:00` : null,
                    scheduled_end: !removing && end ? `${end}:00+08:00` : null }) });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || 'Unable to save assignment.');
            setEditing(false);
            setNotice(removing ? 'Assignment removed. History retained.' : selected?.auth_user_id
                ? 'Assignment saved. Employee inbox notification recorded for a new or changed assignment.'
                : 'Assignment saved. This person has no login account; contact them using their work details.');
            await load();
        } catch (err) { setError(err instanceof Error ? err.message : 'Unable to save assignment.'); }
        finally { setBusy(false); }
    }

    return <section className="mt-6 rounded-xl border border-slate-200 p-4 text-slate-800" aria-label="Assigned personnel">
        <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-semibold">Assigned Personnel</h3>
            <button type="button" disabled={busy || loading} className="text-xs font-semibold text-teal-700 disabled:opacity-40" onClick={() => { setEditing(false); setAddingContractor(false); void load(); }}>Refresh</button></div>
        {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
        {loading ? <p role="status" className="mt-3 text-sm text-slate-500">Loading assigned personnel…</p> : <>
            {current && person ? <div className="mt-3 rounded-lg bg-slate-50 p-3 text-sm">
                <p className="font-semibold">{person.full_name} <span className="font-normal text-slate-500">· {employeeCode(person.employee_number)}</span></p>
                <p className="mt-1 text-slate-600">{person.employee_type}{person.company_name && ` · ${person.company_name}`}</p>
                <p className="mt-1">{person.specializations.join(', ') || 'No specialization configured'}</p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2"><p>Phone: <a className="text-teal-700 underline" href={`tel:${person.work_phone}`}>{person.work_phone}</a></p><p>Email: <a className="break-all text-teal-700 underline" href={`mailto:${person.work_email}`}>{person.work_email}</a></p><p>Availability: {person.availability}</p><p>Employment: {person.employment_status}</p></div>
                <p className="mt-2 text-xs text-slate-500">Working hours (Manila): {scheduleLabel(person.working_hours)}</p>
                <p className="mt-2 text-xs text-slate-500">Assigned {time(current.assigned_at)} · Active assignment</p>
                {current.scheduled_start && current.scheduled_end && <p className="mt-1 text-xs">Scheduled: {time(current.scheduled_start)} — {time(current.scheduled_end)}</p>}
            </div> : <p className="mt-3 text-sm text-slate-500">{current ? 'Assigned personnel details are unavailable.' : 'No employee or contractor assigned yet.'}</p>}
            {!editing && !addingContractor && !error && <div className="mt-4 flex flex-wrap gap-3">
                <button type="button" disabled={closed} className="rounded-lg bg-[#00C4A7] px-4 py-2 text-sm font-semibold text-[#0B1F3A] disabled:opacity-40" onClick={() => edit()}>{current ? 'Reassign / edit schedule' : 'Assign Employee / Contractor'}</button>
                {current && <button type="button" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" onClick={() => edit(true)}>Remove assignment</button>}
            </div>}
            {closed && <p className="mt-2 text-xs text-slate-500">Closed or archived requests cannot receive new assignments.</p>}
        </>}
        {editing && !loading && <div className="mt-4 space-y-4 border-t border-slate-200 pt-4">
            <fieldset disabled={busy} className="space-y-4 disabled:opacity-50">
                <legend className="mb-3 font-semibold">{removing ? 'Confirm removal' : 'Choose personnel'}</legend>
                {!removing && <>
                    <div className="grid gap-2 sm:grid-cols-2"><input aria-label="Search personnel" placeholder="Search name, ID or company" className={control} value={search} onChange={e => setSearch(e.target.value)} /><select aria-label="Filter availability" className={control} value={availability} onChange={e => setAvailability(e.target.value)}><option value="">All availability</option>{availabilityOptions.map(s => <option key={s}>{s}</option>)}</select></div>
                    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={allSkills} onChange={e => setAllSkills(e.target.checked)} />Include other specializations (request: {category || 'unspecified'})</label>
                    <p className="text-xs text-slate-500">Availability is for right now. Set “All availability” when planning future work. Lowest workloads appear first.</p>
                    <div role="radiogroup" aria-label="Personnel selection" className="max-h-72 space-y-2 overflow-y-auto">
                        {candidates.map(e => <label key={e.id} className={`block cursor-pointer rounded-lg border p-3 text-sm ${selectedId === e.id ? 'border-teal-500 bg-teal-50' : 'border-slate-200'}`}><div className="flex items-center gap-2"><input type="radio" name="assigned-personnel" checked={selectedId === e.id} onChange={() => setSelectedId(e.id)} /><strong>{e.full_name}</strong><span className="ml-auto text-xs">{e.availability}</span></div><p className="mt-1 text-xs text-slate-600">{e.employee_type} · {e.specializations.join(', ')} · {e.active_assignments} active</p><p className="mt-1 text-xs">{e.work_phone} {e.company_name && `· ${e.company_name}`}</p><p className="mt-1 text-xs text-slate-500">{scheduleLabel(e.working_hours)}</p>{!matchesSpecialization(e.specializations, category) && <p className="mt-1 text-xs text-amber-700">Specialization does not match this request.</p>}</label>)}
                        {!candidates.length && <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">No matching personnel. Try all availability or include other specializations.</p>}
                    </div>
                    <button type="button" className="text-sm font-semibold text-teal-700" onClick={() => { setEditing(false); setAddingContractor(true); }}>+ Register a new contractor</button>
                    {selected && <div className="rounded-lg bg-slate-50 p-3 text-sm"><p>Selected: <strong>{selected.full_name}</strong> · {selected.availability} · {selected.active_assignments} active assignments</p>
                        {selected.employment_status !== 'Active' && <p className="mt-1 text-red-700">This person is inactive or on leave. Choose active personnel.</p>}
                        {(selected.availability !== 'Available' || !matchesSpecialization(selected.specializations, category)) && <p className="mt-1 text-amber-800">Review working hours, workload and specialization before confirming. Confirmed assignment/leave overlaps will be rejected.</p>}
                        {!selected.auth_user_id && <p className="mt-1 text-xs text-slate-500">No login account. Contact this person directly after assigning.</p>}
                    </div>}
                    <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm">Scheduled start (optional)<input type="datetime-local" className={`${control} mt-1`} value={start} onChange={e => setStart(e.target.value)} /></label><label className="text-sm">Scheduled end<input type="datetime-local" className={`${control} mt-1`} value={end} onChange={e => setEnd(e.target.value)} /></label></div>
                    <p className="text-xs text-slate-500">Times use Asia/Manila. Leave both blank for unscheduled work.</p>
                </>}
                {removing && <p className="text-sm">Remove the current assignment? Its history will remain available below.</p>}
                <label className="block text-sm">{removing ? 'Removal' : 'Assignment / reassignment'} reason (optional)<textarea maxLength={1000} rows={2} className={`${control} mt-1`} value={reason} onChange={e => setReason(e.target.value)} /></label>
                <div className="flex justify-end gap-3"><button type="button" className="rounded-lg border px-3 py-2 text-sm" onClick={() => setEditing(false)}>Cancel</button><button type="button" className="rounded-lg bg-[#0B1F3A] px-4 py-2 text-sm font-semibold text-white disabled:opacity-40" disabled={!removing && (closed || !selected || selected.employment_status !== 'Active' || (!!start !== !!end) || (!!start && start >= end))} onClick={() => void save()}>{busy ? 'Saving…' : removing ? 'Confirm removal' : 'Confirm assignment'}</button></div>
            </fieldset>
        </div>}
        {addingContractor && <div className="mt-4 border-t pt-4"><h4 className="mb-3 font-semibold">Register contractor</h4><EmployeeForm contractor catalog={catalog} onBusy={setBusy} onCancel={() => { setAddingContractor(false); setEditing(true); }} onSaved={async () => { setAddingContractor(false); await load(); setEditing(true); setAllSkills(true); setAvailability(''); setNotice('Contractor registered. Select them below to confirm the assignment.'); }} /></div>}
        {!!assignments.length && !loading && <details className="mt-5 border-t border-slate-200 pt-3"><summary className="cursor-pointer text-sm font-semibold">Assignment history ({assignments.length})</summary><ul className="mt-3 space-y-3">{assignments.map(a => <li key={a.id} className="rounded-lg bg-slate-50 p-3 text-sm"><p className="font-medium">{employees.find(e => e.id === a.employee_id)?.full_name || 'Personnel record unavailable'} · {a.ended_at ? 'Ended' : 'Current'}</p><p className="mt-1 text-xs text-slate-500">Assigned {time(a.assigned_at)}{a.ended_at && ` · Ended ${time(a.ended_at)}`}</p>{a.scheduled_start && a.scheduled_end && <p className="mt-1 text-xs">Scheduled: {time(a.scheduled_start)} — {time(a.scheduled_end)}</p>}{a.end_reason && <p className="mt-1 text-xs text-slate-600">Reason: {a.end_reason}</p>}</li>)}</ul></details>}
    </section>;
}
