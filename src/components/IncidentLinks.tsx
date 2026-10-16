'use client';
import { useCallback, useEffect, useState } from 'react';
import { GitMerge, RefreshCw, Search } from 'lucide-react';
import { employeeDate } from '@/lib/employeeRequests';
import type { IncidentLink, IncidentSummary } from '@/lib/incidentLinks';

type LinkData = { canManage: boolean; report: IncidentSummary; primary: IncidentSummary; currentLink: IncidentLink | null; related: IncidentSummary[]; links: IncidentLink[]; suggestions: (IncidentSummary & { reasons: string[] })[] };
function ReportPreview({ report }: { report: IncidentSummary }) {
    const photos = (Array.isArray(report.photos) ? report.photos : []).map(p => typeof p === 'string' ? p : p?.url || p?.path).filter((p): p is string => typeof p === 'string' && /^https?:\/\//i.test(p));
    return <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-4"><p className="font-semibold">{report.incident_code}</p><p className="mt-1 text-xs text-slate-500">{report.incident_type} · {report.location}</p><p className="mt-1 text-xs text-slate-500">{report.occurred_at ? employeeDate(report.occurred_at) : 'Time not provided'}</p><p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">{report.description || 'No description provided.'}</p>{!!photos.length && <div className="mt-3 grid grid-cols-3 gap-2">{photos.map((url, i) => <a key={`${url}:${i}`} href={url} target="_blank" rel="noreferrer" aria-label={`Open ${report.incident_code} photo ${i + 1}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={`Report photo ${i + 1}`} className="h-20 w-full rounded-lg object-cover" loading="lazy" referrerPolicy="no-referrer" />
    </a>)}</div>}</div>;
}

export default function IncidentLinks({ incidentId, status, archived, onChanged, onOpen, onGroupLoaded }: { incidentId: string; status: string; archived: boolean; onChanged: () => void; onOpen: (id: string) => void; onGroupLoaded: (primaryId: string | null) => void }) {
    const [data, setData] = useState<LinkData | null>(null);
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false);
    const [error, setError] = useState(''), [notice, setNotice] = useState('');
    const [review, setReview] = useState<{ candidate: IncidentSummary; action: 'link' | 'separate' | 'unlink' } | null>(null);
    const [primaryId, setPrimaryId] = useState(''), [reason, setReason] = useState('');
    const load = useCallback(async (query = '') => {
        setLoading(true); setError('');
        try {
            const response = await fetch(`/api/admin/incident-links?id=${incidentId}&search=${encodeURIComponent(query)}`, { cache: 'no-store' });
            const result = await response.json(); if (!response.ok) throw new Error(result.error);
            setData(result); onGroupLoaded(result.currentLink?.primary_incident_id || null);
        } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load related reports.'); }
        finally { setLoading(false); }
    }, [incidentId, onGroupLoaded]);
    useEffect(() => { setReview(null); void load(); }, [load, status, archived]);
    const begin = (candidate: IncidentSummary, action: 'link' | 'separate' | 'unlink') => {
        setReview({ candidate, action }); setReason(''); setNotice('');
        setPrimaryId(action === 'unlink' ? data!.primary.id : data!.related.length ? incidentId : Date.parse(candidate.occurred_at) <= Date.parse(data!.report.occurred_at) ? candidate.id : incidentId);
    };
    async function save() {
        if (!review || !data) return;
        setBusy(true); setError(''); setNotice('');
        const childId = review.action === 'unlink' ? review.candidate.id : primaryId === incidentId ? review.candidate.id : incidentId;
        try {
            const response = await fetch('/api/admin/incident-links', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ incident_id: childId, primary_id: primaryId, action: review.action, reason, expected_primary_id: review.action === 'unlink' ? data.primary.id : null }) });
            const result = await response.json(); if (!response.ok) throw new Error(result.error);
            setReview(null); setReason(''); setNotice(review.action === 'link' ? 'Reports linked. Manage the response on the primary incident.' : review.action === 'unlink' ? 'Report unlinked and returned to Received. It can now be assigned separately.' : 'Marked as separate. This pair will no longer be suggested.');
            await load(); onChanged();
        } catch (e) { setError(e instanceof Error ? e.message : 'Unable to save this decision.'); }
        finally { setBusy(false); }
    }
    const closed = data && (data.report.archived_at || ['Completed', 'Cancelled'].includes(data.report.status));
    return <section className="rounded-2xl border border-slate-200 bg-white p-5 text-[#0B1F3A] shadow-sm" aria-label="Related incident reports">
        <div className="flex items-center justify-between gap-3"><h3 className="flex items-center gap-2 font-semibold"><GitMerge size={20} className="text-teal-700" />Related reports & possible duplicates</h3><button type="button" aria-label="Refresh related reports" disabled={busy || loading} onClick={() => { setReview(null); void load(search); }} className="rounded-lg p-2 text-teal-700 disabled:opacity-40"><RefreshCw size={16} /></button></div>
        <p className="mt-2 text-xs leading-5 text-slate-500">Suggestions use incident type, location and a four-hour occurrence window. Compare the evidence before linking; reports are never merged automatically.</p>
        {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}{notice && <p role="status" className="mt-3 rounded-lg bg-teal-50 p-3 text-sm text-teal-900">{notice}</p>}
        {loading ? <p className="mt-4 text-sm text-slate-500">Checking related incidents...</p> : data && <>
            {data.currentLink && <div className="mt-4 rounded-xl bg-teal-50 p-4 text-sm"><p>This report is linked to <strong>{data.primary.incident_code}</strong>. Its response and status are managed there.</p><button type="button" className="mt-2 font-semibold text-teal-800 underline" onClick={() => onOpen(data.primary.id)}>Open primary incident</button>{!closed && data.canManage && <button type="button" disabled={busy} className="ml-4 mt-2 text-red-700 underline" onClick={() => begin(data.report, 'unlink')}>Unlink this report</button>}</div>}
            {!!data.related.length && <div className="mt-4 space-y-2"><p className="text-sm font-semibold">Reports in this incident</p>{data.related.map(r => <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-sm"><button type="button" className="font-medium text-teal-700 underline" onClick={() => onOpen(r.id)}>{r.incident_code}</button><span className="text-xs text-slate-500">{r.status}</span>{!closed && data.canManage && !data.currentLink && <button type="button" disabled={busy} className="text-xs text-red-700" onClick={() => begin(r, 'unlink')}>Unlink</button>}</div>)}</div>}
            {!data.currentLink && !closed && data.canManage && <>
                <form className="mt-4 flex gap-2" onSubmit={event => { event.preventDefault(); setReview(null); void load(search); }}><input aria-label="Find existing incident by report code" placeholder="Find an existing report by code" maxLength={100} value={search} onChange={e => setSearch(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm" /><button disabled={busy} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"><Search size={15} />Find</button></form>
                <div className="mt-3 space-y-3">{data.suggestions.map(r => <div key={r.id} className="rounded-xl border border-amber-200 bg-amber-50/50 p-3"><p className="text-sm font-semibold">{r.incident_code} · {r.incident_type}</p><p className="mt-1 text-xs text-slate-600">{r.location} · {r.occurred_at ? employeeDate(r.occurred_at) : 'Time unknown'}</p><p className="mt-2 text-xs text-amber-900">{r.reasons.join(' · ') || 'Manual search result — verify that this is the same event.'}</p><div className="mt-3 flex gap-4"><button type="button" disabled={busy} className="text-sm font-semibold text-teal-800" onClick={() => begin(r, 'link')}>Compare & link</button><button type="button" disabled={busy} className="text-sm text-slate-600" onClick={() => begin(r, 'separate')}>Keep separate</button></div></div>)}{!data.suggestions.length && <p className="py-3 text-sm text-slate-500">No possible duplicates found. You can search by report code.</p>}</div>
            </>}
            {review && <div className="mt-5 space-y-4 border-t border-slate-200 pt-4"><h4 className="font-semibold">{review.action === 'link' ? 'Confirm these reports describe the same event' : review.action === 'unlink' ? 'Separate this report from the incident' : 'Confirm these are separate events'}</h4>
                <div className="grid gap-3 xl:grid-cols-2"><ReportPreview report={review.action === 'unlink' ? data.primary : data.report} /><ReportPreview report={review.candidate} /></div>
                {review.action === 'link' && <><label className="block text-sm font-medium">Primary incident<select disabled={busy || !!data.related.length} value={primaryId} onChange={e => setPrimaryId(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2"><option value={incidentId}>{data.report.incident_code}</option><option value={review.candidate.id}>{review.candidate.incident_code}</option></select></label><p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Both reports keep their descriptions and photos. The linked report will follow the primary status. Its current responder assignment ends, and any pending completion update is superseded. Manage further work on the primary incident.</p></>}
                {review.action === 'unlink' && <p className="text-sm text-slate-600">This report returns to Received with no responder. Existing assignment and link history are retained.</p>}
                <label className="block text-sm font-medium">Reason (required)<textarea disabled={busy} maxLength={2000} rows={3} value={reason} onChange={e => setReason(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-3" /></label><div className="flex gap-3"><button type="button" disabled={busy || !reason.trim()} onClick={() => void save()} className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">{busy ? 'Saving...' : review.action === 'link' ? 'Confirm link' : review.action === 'unlink' ? 'Confirm unlink' : 'Keep separate'}</button><button type="button" disabled={busy} onClick={() => setReview(null)} className="text-sm text-slate-500">Cancel</button></div>
            </div>}
            {!!data.links.length && <details className="mt-4 border-t border-slate-100 pt-3"><summary className="cursor-pointer text-sm font-medium">Link history</summary><ul className="mt-3 space-y-2">{data.links.map(l => <li key={l.id} className="rounded-lg bg-slate-50 p-3 text-xs leading-5"><p>{l.unlinked_at ? 'Unlinked' : 'Linked'} · {employeeDate(l.unlinked_at || l.linked_at)}</p><p className="whitespace-pre-wrap break-words">{l.reason}</p>{l.unlink_reason && <p className="mt-1 whitespace-pre-wrap break-words">Unlink reason: {l.unlink_reason}</p>}</li>)}</ul></details>}
        </>}
    </section>;
}
