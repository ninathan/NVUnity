'use client';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ShieldCheck, RefreshCw } from 'lucide-react';
import { employeeCode, scheduleLabel, type Employee } from '@/lib/employees';
import { employeeDate } from '@/lib/employeeRequests';
import { isIncidentResponder, type IncidentAssignment } from '@/lib/incidentResponders';

export default function IncidentResponderAssignment({ incidentId, status, archived }: { incidentId: string; status: string; archived: boolean }) {
    const [employees, setEmployees] = useState<Employee[]>([]);
    const [assignments, setAssignments] = useState<IncidentAssignment[]>([]);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [employeeId, setEmployeeId] = useState('');
    const [note, setNote] = useState('');
    const load = useCallback(async () => {
        setLoading(true); setError('');
        try {
            const responses = await Promise.all([fetch('/api/admin/incident-responders', { cache: 'no-store' }), fetch(`/api/admin/incident-assignments?incident_id=${incidentId}`, { cache: 'no-store' })]);
            const [people, history] = await Promise.all(responses.map(response => response.json()));
            if (!responses[0].ok || !responses[1].ok) throw new Error(people.error || history.error);
            setEmployees(people.employees); setAssignments(history.assignments);
            setEmployeeId(history.assignments.find((a: IncidentAssignment) => !a.ended_at)?.employee_id || '');
        } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load responders.'); }
        finally { setLoading(false); }
    }, [incidentId]);
    useEffect(() => { void load(); }, [load, status, archived]);
    const current = assignments.find(a => !a.ended_at);
    const person = employees.find(e => e.id === current?.employee_id);
    const selected = employees.find(e => e.id === employeeId);
    const eligible = employees.filter(e => e.employment_status === 'Active' && isIncidentResponder(e))
        .sort((a, b) => Number(b.availability === 'Available') - Number(a.availability === 'Available') || a.full_name.localeCompare(b.full_name));
    const closed = archived || ['completed', 'cancelled', 'canceled'].includes(status.toLowerCase());
    async function save(event: FormEvent) {
        event.preventDefault(); setBusy(true); setError(''); setNotice('');
        try {
            const response = await fetch('/api/admin/incident-assignments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ incident_id: incidentId, employee_id: employeeId || null, expected_assignment_id: current?.id || null, note }) });
            const data = await response.json(); if (!response.ok) throw new Error(data.error);
            setNote(''); setNotice(employeeId ? 'Responder assigned successfully.' : 'Responder removed.'); await load();
        } catch (e) { setError(e instanceof Error ? e.message : 'Unable to save assignment.'); }
        finally { setBusy(false); }
    }
    return <section className="rounded-2xl border border-slate-200 bg-white p-5 text-[#0B1F3A] shadow-sm">
        <div className="flex items-center justify-between gap-3"><h3 className="flex items-center gap-2 font-semibold"><ShieldCheck size={20} className="text-teal-700" />Incident responder</h3><button type="button" disabled={busy || loading} onClick={() => void load()} aria-label="Refresh responder assignment" className="rounded-lg p-2 text-teal-700 hover:bg-teal-50 disabled:opacity-40"><RefreshCw size={16} /></button></div>
        {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
        {loading ? <p className="mt-4 text-sm text-slate-500">Loading responders...</p> : <>
            <div className="mt-3 rounded-xl bg-slate-50 p-3 text-sm">{person ? <><p className="font-semibold">{person.full_name} <span className="font-normal text-slate-500">{employeeCode(person.employee_number)}</span></p><p className="mt-1 break-all">{person.work_phone} · {person.work_email}</p><p className="mt-1 text-xs text-slate-500">{person.employment_status} · {person.availability} · Assigned {employeeDate(current!.assigned_at)}</p></> : <p className="text-slate-500">No active responder assigned.</p>}</div>
            {!closed && <form onSubmit={save} className="mt-4"><fieldset disabled={busy || !!error} className="space-y-3 disabled:opacity-50">
                <label className="block text-sm font-medium">{current ? 'Reassign or remove responder' : 'Assign responder'}<select value={employeeId} onChange={e => setEmployeeId(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5"><option value="">No responder</option>{person && !eligible.some(e => e.id === person.id) && <option value={person.id} disabled>{person.full_name} (no longer eligible)</option>}{eligible.map(e => <option key={e.id} value={e.id}>{e.full_name} — {e.availability} ({e.active_assignments} active)</option>)}</select></label>
                {!eligible.length && <p className="text-sm text-slate-500">Ask an Admin to enable Incident Responder for an active employee in Employee Accounts.</p>}
                {selected && <div className="rounded-lg border border-slate-200 p-3 text-xs text-slate-600"><p>{selected.work_phone} · {selected.work_email}</p><p className="mt-1">{scheduleLabel(selected.working_hours)}</p>{selected.availability !== 'Available' && <p className="mt-2 font-medium text-amber-800">Currently {selected.availability.toLowerCase()}. Confirm the responder can attend before assigning.</p>}</div>}
                <label className="block text-sm font-medium">{current ? 'Reason for change (required)' : 'Assignment instructions (optional)'}<textarea value={note} onChange={e => setNote(e.target.value)} required={!!current} maxLength={2000} rows={2} className="mt-1 w-full rounded-lg border border-slate-300 p-2.5" /></label>
                <button disabled={busy || employeeId === (current?.employee_id || '') || (!!current && !note.trim())} className="rounded-lg bg-[#00C4A7] px-4 py-2.5 text-sm font-semibold disabled:opacity-40">{busy ? 'Saving...' : employeeId ? current ? 'Reassign responder' : 'Assign responder' : 'Remove responder'}</button>
            </fieldset></form>}
            {closed && <p className="mt-3 text-sm text-slate-500">This incident is closed or archived. Assignment history is retained below.</p>}
            {!!assignments.length && <details className="mt-4 border-t border-slate-100 pt-3"><summary className="cursor-pointer text-sm font-semibold">Assignment history ({assignments.length})</summary><ul className="mt-3 space-y-3">{assignments.map(a => <li key={a.id} className="rounded-lg bg-slate-50 p-3 text-sm"><p className="font-medium">{employees.find(e => e.id === a.employee_id)?.full_name || 'Responder'} · {a.ended_at ? 'Ended' : 'Current'}</p><p className="mt-1 text-xs text-slate-500">{employeeDate(a.assigned_at)}{a.ended_at ? ` — ${employeeDate(a.ended_at)}` : ''}</p>{a.assignment_note && <p className="mt-2 whitespace-pre-wrap break-words">Instructions: {a.assignment_note}</p>}{a.end_reason && <p className="mt-2 whitespace-pre-wrap break-words text-slate-600">{a.end_reason}</p>}</li>)}</ul></details>}
        </>}
    </section>;
}
