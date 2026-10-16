'use client';
import WorkEvidence from '@/components/WorkEvidence';
import EmployeePhotoUpload from '@/components/EmployeePhotoUpload';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ClipboardCheck, Send } from 'lucide-react';
import { employeeDate } from '@/lib/employeeRequests';
import type { StatusUpdate } from '@/lib/employeeStatusUpdates';

export default function EmployeeStatusUpdate({ requestId, source, currentStatus }: { requestId: string; source: string; currentStatus: string }) {
    const router = useRouter();
    const incident = source === 'incident';
    const endpoint = incident ? '/api/employee/incident-updates' : '/api/employee/status-updates';
    const [updates, setUpdates] = useState<StatusUpdate[]>([]);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [status, setStatus] = useState('Accepted');
    const [work, setWork] = useState('Assigned');
    const [files, setFiles] = useState<File[]>([]);
    const uploaded = useRef<Map<File, string>>(new Map());
    const [note, setNote] = useState('');
    const lastReview = useRef<string | null>(null);
    const fetching = useRef(false);
    const load = useCallback(async (quiet = false) => {
        if (quiet && fetching.current) return;
        fetching.current = true;
        if (!quiet) { setLoading(true); setError(''); }
        try {
            const response = await fetch(`${endpoint}?request_id=${requestId}&source=${source}`, { cache: 'no-store' });
            const data = await response.json(); if (!response.ok) throw new Error(data.error);
            const signature = JSON.stringify([data.work, data.updates.map((u: StatusUpdate) => ({ ...u, evidence_urls: undefined }))]);
            if (lastReview.current !== null && lastReview.current !== signature) router.refresh();
            lastReview.current = signature;
            setUpdates(data.updates);
            const next = data.work?.work_status || 'Assigned'; setWork(next);
            setStatus(previous => next === 'Assigned' ? 'Accepted' : next === 'Accepted' ? 'In Progress' : ['Progress update', 'Completed'].includes(previous) ? previous : 'Progress update');
        } catch (e) { if (!quiet) setError(e instanceof Error ? e.message : 'Unable to load updates.'); }
        finally { fetching.current = false; if (!quiet) setLoading(false); }
    }, [requestId, source, router, endpoint]);
    useEffect(() => { void load(); }, [load]);
    useEffect(() => {
        const refresh = () => { if (!busy && document.visibilityState === 'visible') void load(true); };
        const interval = window.setInterval(refresh, 10000);
        window.addEventListener('focus', refresh);
        document.addEventListener('visibilitychange', refresh);
        return () => { window.clearInterval(interval); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
    }, [load, busy]);
    const pending = updates.find(u => u.review_status === 'Pending');
    const closed = ['completed', 'cancelled', 'canceled'].includes(currentStatus.toLowerCase());
    async function submit(event: FormEvent) {
        event.preventDefault(); setBusy(true); setError(''); setNotice('');
        try {
            const evidence: string[] = [];
            for (const file of files) {
                let path = uploaded.current.get(file);
                if (!path) {
                    const form = new FormData(); form.set('request_id', requestId); form.set('source', source); form.set('file', file);
                    const upload = await fetch(incident ? '/api/employee/incident-work-evidence' : '/api/employee/work-evidence', { method: 'POST', body: form });
                    const result = await upload.json(); if (!upload.ok) throw new Error(result.error);
                    path = result.path as string; uploaded.current.set(file, path);
                }
                evidence.push(path);
            }
            const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ request_id: requestId, source, status, note, evidence_paths: evidence }) });
            const result = await response.json(); if (!response.ok) throw new Error(result.error);
            setNotice(status === 'Completed' ? 'Completion submitted for admin verification.' : 'Work progress saved.'); setNote(''); setFiles([]); uploaded.current.clear(); await load(); router.refresh();
        } catch (e) { setError(e instanceof Error ? e.message : 'Unable to submit update.'); }
        finally { setBusy(false); }
    }
    return <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7" aria-labelledby="work-update-heading">
        <div className="flex items-center justify-between gap-3"><h2 id="work-update-heading" className="flex items-center gap-2 font-semibold text-slate-900"><ClipboardCheck size={20} className="text-teal-700" />Work progress</h2><button disabled={busy || loading} onClick={() => { void load(); router.refresh(); }} className="text-xs font-semibold text-teal-700 disabled:opacity-40">Refresh</button></div>
        <p className="mt-2 text-sm leading-6 text-slate-500">Accept your assignment, start work, and share progress. Final completion requires admin verification.</p>
        <p className="mt-3 text-sm font-medium">Work: {work} ? Official {incident ? 'incident' : 'request'}: {currentStatus}</p>
        {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
        {loading ? <p className="mt-4 text-sm text-slate-500">Loading updates…</p> : pending ? <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4"><p className="text-sm font-semibold text-amber-900">{pending.proposed_status} — awaiting admin verification</p><p className="mt-2 whitespace-pre-wrap break-words text-sm text-amber-900/80">{pending.employee_note}</p><p className="mt-2 text-xs text-amber-800">Submitted {employeeDate(pending.submitted_at)}</p><WorkEvidence update={pending} /></div> : !closed && <form onSubmit={submit} className="mt-5 space-y-4">
            <fieldset disabled={busy} className="space-y-4 disabled:opacity-50"><label className="block text-sm font-medium">Work action<select className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5" value={status} onChange={e => setStatus(e.target.value)}>{(work === 'Assigned' ? ['Accepted'] : work === 'Accepted' ? ['In Progress'] : ['Progress update', 'Completed']).map(s => <option key={s}>{s}</option>)}</select></label>
                <label className="block text-sm font-medium">Work update<textarea required maxLength={2000} rows={4} value={note} onChange={e => setNote(e.target.value)} placeholder="Describe the work done and any details the administrator should verify." className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm" /></label>
                <EmployeePhotoUpload files={files} onChange={setFiles} onError={setError} disabled={busy} />
                <button disabled={!note.trim()} className="inline-flex items-center gap-2 rounded-lg bg-[#00C4A7] px-4 py-2.5 text-sm font-semibold text-[#0B1F3A] disabled:opacity-40"><Send size={16} />{busy ? 'Submitting…' : status === 'Completed' ? 'Submit for verification' : 'Save progress'}</button></fieldset>
        </form>}
        {updates.some(u => u.review_status !== 'Pending') && <details className="mt-5 border-t border-slate-100 pt-4"><summary className="cursor-pointer text-sm font-semibold">Previous updates</summary><ul className="mt-3 space-y-3">{updates.filter(u => u.review_status !== 'Pending').map(u => <li key={u.id} className="rounded-lg bg-slate-50 p-3 text-sm"><p className="font-medium">{u.proposed_status} · {u.review_status}</p><p className="mt-1 whitespace-pre-wrap break-words text-slate-600">{u.employee_note}</p><WorkEvidence update={u} />{u.review_note && <p className="mt-2 whitespace-pre-wrap break-words text-slate-700">Admin feedback: {u.review_note}</p>}<p className="mt-2 text-xs text-slate-500">{employeeDate(u.submitted_at)}</p></li>)}</ul></details>}
    </section>;
}
