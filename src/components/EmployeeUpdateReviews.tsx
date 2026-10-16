'use client';
import WorkEvidence from '@/components/WorkEvidence';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { employeeDate } from '@/lib/employeeRequests';
import type { StatusUpdate } from '@/lib/employeeStatusUpdates';

export default function EmployeeUpdateReviews({ onReviewed, requestId, source, onApprove }: { requestId?: string; source?: string; onApprove?: (update: StatusUpdate) => void; onReviewed: (result: { request_id: string; source: string; status: string; approved: boolean }) => void }) {
    const incident = source === 'incident';
    const endpoint = incident ? '/api/admin/incident-updates' : '/api/admin/employee-status-updates';
    const [updates, setUpdates] = useState<StatusUpdate[]>([]);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [selected, setSelected] = useState<{ update: StatusUpdate; approve: boolean } | null>(null);
    const [note, setNote] = useState('');
    const fetching = useRef(false);
    const load = useCallback(async (quiet = false) => {
        if (fetching.current) return;
        fetching.current = true;
        if (!quiet) { setLoading(true); setError(''); }
        try {
            const response = await fetch(`${endpoint}${requestId ? `?request_id=${requestId}&source=${source}` : ''}`, { cache: 'no-store' });
            const result = await response.json(); if (!response.ok) throw new Error(result.error);
            setUpdates(result.updates);
        } catch (e) { if (!quiet) setError(e instanceof Error ? e.message : 'Unable to load employee updates.'); }
        finally { fetching.current = false; if (!quiet) setLoading(false); }
    }, [requestId, source, endpoint]);
    useEffect(() => { void load(); }, [load]);
    useEffect(() => {
        if (!incident) return;
        const refresh = () => { if (!busy && !selected && document.visibilityState === 'visible') void load(true); };
        const timer = window.setInterval(refresh, 10000);
        window.addEventListener('focus', refresh);
        return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh); };
    }, [incident, busy, selected, load]);
    async function review() {
        if (!selected) return;
        setBusy(true); setError(''); setNotice('');
        try {
            const response = await fetch(endpoint, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: selected.update.id, approve: selected.approve, note }) });
            const result = await response.json(); if (!response.ok) throw new Error(result.error);
            onReviewed(result); setSelected(null); setNote(''); setNotice(result.approved ? 'Update approved. The service request status has been updated.' : 'Update rejected. Feedback is available to the employee.'); await load();
        } catch (e) { setError(e instanceof Error ? e.message : 'Unable to review update.'); }
        finally { setBusy(false); }
    }
    return <section className="rounded-2xl border border-slate-200 bg-white p-5 text-[#0B1F3A]" aria-label="Employee status verification">
        <div className="flex items-center justify-between gap-3"><h2 className="flex items-center gap-2 font-semibold"><ClipboardCheck size={20} className="text-teal-700" />{incident ? requestId ? 'Responder updates' : 'Responder activity' : 'Employee updates'} <span className="rounded-full bg-amber-50 px-2 py-1 text-xs text-amber-800">{updates.filter(u => u.review_status === 'Pending').length} pending</span></h2><button disabled={loading || busy} onClick={() => { setSelected(null); void load(); }} className="text-sm font-semibold text-teal-700 disabled:opacity-40">Refresh</button></div>
        <p className="mt-2 text-sm text-slate-500">{incident && !requestId && <>Latest 100 updates across incidents. Refreshes every 10 seconds. </>}Review {incident ? 'responder remarks' : 'employee remarks and evidence'}. Approve completion to finalize the official {incident ? 'incident' : 'request'} status.</p>
        {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}{notice && <p role="status" className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
        {loading ? <p className="mt-4 text-sm text-slate-500">Loading updates…</p> : !updates.length ? <p className="mt-4 text-sm text-slate-500">{incident ? 'No responder updates yet.' : 'No employee updates awaiting verification.'}</p> : <div className="mt-4 max-h-[36rem] space-y-3 overflow-y-auto">{updates.map(u => <article key={u.id} className="rounded-xl border border-slate-200 p-4">
            <div className="flex flex-wrap justify-between gap-2"><h3 className="font-semibold">{u.request_code || u.request_id}</h3><span className="text-sm font-medium text-teal-700">{u.proposed_status} ? {u.review_status}</span></div><p className="mt-1 text-xs text-slate-500">{u.employees?.full_name || 'Employee'} · {employeeDate(u.submitted_at)}</p><p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">{u.employee_note}</p>
            <WorkEvidence update={u} />{u.review_note && <p className="mt-2 text-sm text-slate-600">Admin feedback: {u.review_note}</p>}
            {u.review_status !== 'Pending' ? null : selected?.update.id === u.id ? <div className="mt-4 space-y-3 border-t pt-3"><p className="text-sm font-semibold">{selected.approve ? `Approve and change status to ${u.proposed_status}?` : 'Reject this status update?'}</p><label className="block text-sm">{selected.approve ? 'Review note (optional)' : 'Rejection reason (required)'}<textarea disabled={busy} maxLength={2000} rows={2} className="mt-1 w-full rounded-lg border border-slate-300 p-2" value={note} onChange={e => setNote(e.target.value)} /></label><div className="flex gap-3"><button disabled={busy || (!selected.approve && !note.trim())} onClick={() => void review()} className="rounded-lg bg-[#0B1F3A] px-3 py-2 text-sm text-white disabled:opacity-40">{busy ? 'Saving…' : 'Confirm review'}</button><button disabled={busy} onClick={() => setSelected(null)} className="text-sm text-slate-500">Cancel</button></div></div>
                : <div className="mt-3 flex gap-3"><button disabled={busy} className="rounded-lg bg-teal-50 px-3 py-2 text-sm font-semibold text-teal-800" onClick={() => { if (incident && onApprove) { onApprove(u); return; } setSelected({ update: u, approve: true }); setNote(''); }}>{incident ? 'Verify and resolve' : 'Approve'}</button><button disabled={busy} className="rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700" onClick={() => { setSelected({ update: u, approve: false }); setNote(''); }}>Reject</button></div>}
        </article>)}</div>}
    </section>;
}
