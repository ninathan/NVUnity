'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Car, CheckCircle2, RefreshCw, X } from 'lucide-react';

type Vehicle = { id: string; plate_number: string; full_name: string; unit_number: string | null; created_at: string; updated_at: string;
    verification_status: 'Pending' | 'Approved' | 'Rejected'; review_note: string | null; reviewed_at: string | null; or_url: string | null; cr_url: string | null };
const date = (value: string) => new Date(value).toLocaleString('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' });
function Document({ label, url }: { label: string; url: string | null }) {
    const [failed, setFailed] = useState(false);
    return <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3"><h4 className="mb-3 text-sm font-semibold text-slate-700">{label}</h4>
        {!url || failed ? <p className="py-12 text-center text-sm text-red-700">Document unavailable. Refresh to retry.</p> : <a href={url} target="_blank" rel="noreferrer" className="block" aria-label={`Open full-size ${label}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt={label} onError={() => setFailed(true)} className="h-56 w-full rounded-lg bg-white object-contain" referrerPolicy="no-referrer" />
            <span className="mt-2 block text-center text-xs font-semibold text-teal-700">Open full-size document</span>
        </a>}
    </div>;
}
export default function VehicleVerificationModal({ resident, onClose }: { resident: { auth_user_id: string; full_name: string; unit: string }; onClose: () => void }) {
    const dialog = useRef<HTMLDialogElement>(null);
    const [vehicles, setVehicles] = useState<Vehicle[]>([]);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false);
    const [error, setError] = useState(''), [notice, setNotice] = useState(''), [note, setNote] = useState('');
    const [confirmed, setConfirmed] = useState(false);
    const alive = useRef(true);
    useEffect(() => { alive.current = true; dialog.current?.showModal(); const element = dialog.current; return () => { alive.current = false; element?.close(); }; }, []);
    const load = useCallback(async () => {
        setLoading(true); setError(''); setConfirmed(false);
        try {
            const response = await fetch(`/api/admin/vehicle-verifications?resident_user_id=${resident.auth_user_id}`, { cache: 'no-store' });
            const data = await response.json(); if (!response.ok) throw new Error(data.error);
            if (!alive.current) return;
            setVehicles(data.vehicles);
            setSelectedId(current => data.vehicles.some((v: Vehicle) => v.id === current) ? current : data.vehicles.find((v: Vehicle) => v.verification_status === 'Pending')?.id || data.vehicles[0]?.id || null);
        } catch (e) { if (alive.current) { setVehicles([]); setError(e instanceof Error ? e.message : 'Unable to load registrations.'); } }
        finally { if (alive.current) setLoading(false); }
    }, [resident.auth_user_id]);
    useEffect(() => { void load(); }, [load]);
    const selected = vehicles.find(v => v.id === selectedId);
    async function review(approve: boolean) {
        if (!selected || busy) return;
        setBusy(true); setError(''); setNotice('');
        try {
            const response = await fetch('/api/admin/vehicle-verifications', { method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: selected.id, resident_user_id: resident.auth_user_id, approve, updated_at: selected.updated_at, note }) });
            const data = await response.json();
            if (!response.ok) { if (response.status === 409) await load(); throw new Error(data.error); }
            if (!alive.current) return;
            setNote(''); setConfirmed(false);
            await load();
            setNotice(approve ? 'Registration approved. This plate is now eligible for registered-owner matching.' : 'Registration rejected. The resident can see your feedback in the Vehicles tab.');
        } catch (e) { if (alive.current) setError(e instanceof Error ? e.message : 'Unable to save review.'); }
        finally { if (alive.current) setBusy(false); }
    }
    return <dialog ref={dialog} aria-labelledby="vehicle-review-title" onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
        className="fixed inset-0 m-auto max-h-[90dvh] w-[min(1100px,95vw)] overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/50">
        <div className="flex max-h-[90dvh] flex-col">
            <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5"><div><h2 id="vehicle-review-title" className="flex items-center gap-2 text-xl font-bold"><Car className="text-teal-700" size={24} />Vehicle verification</h2><p className="mt-1 text-sm text-slate-500">{resident.full_name}{resident.unit ? ` · ${resident.unit}` : ''}</p></div>
                <div className="flex gap-2"><button type="button" disabled={busy || loading} onClick={() => void load()} aria-label="Refresh vehicle registrations" className="rounded-lg p-2 hover:bg-slate-100 disabled:opacity-40"><RefreshCw size={20} /></button><button type="button" disabled={busy} onClick={onClose} aria-label="Close vehicle verification" className="rounded-lg p-2 hover:bg-slate-100 disabled:opacity-40"><X size={20} /></button></div></header>
            <div className="overflow-y-auto p-6">
                {!!error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
                {!!notice && <p role="status" className="mb-4 rounded-xl bg-teal-50 p-4 text-sm text-teal-800">{notice}</p>}
                {loading ? <p className="py-16 text-center text-slate-500">Loading vehicle submissions…</p> : !vehicles.length ? <div className="rounded-xl bg-slate-50 p-10 text-center"><Car className="mx-auto mb-3 text-slate-400" /><p className="font-semibold">{error ? 'Registrations could not be loaded' : 'No vehicle submissions'}</p><p className="mt-2 text-sm text-slate-500">{error ? 'Use Refresh to try again.' : 'Vehicles submitted from this resident’s mobile account will appear here.'}</p></div> : <div className="grid gap-5 md:grid-cols-[220px_minmax(0,1fr)]">
                    <aside><p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">{vehicles.filter(v => v.verification_status === 'Pending').length} pending · {vehicles.length} total</p><div className="space-y-2">{vehicles.map(v => <button key={v.id} type="button" disabled={busy} onClick={() => { setSelectedId(v.id); setNote(''); setConfirmed(false); setError(''); setNotice(''); }} aria-pressed={v.id === selectedId}
                        className={`w-full rounded-xl border p-3 text-left disabled:opacity-50 ${v.id === selectedId ? 'border-teal-600 bg-teal-50' : 'border-slate-200 hover:bg-slate-50'}`}><span className="block font-bold tracking-wider">{v.plate_number}</span><span className={`mt-1 block text-xs font-medium ${v.verification_status === 'Approved' ? 'text-emerald-700' : v.verification_status === 'Rejected' ? 'text-red-700' : 'text-amber-700'}`}>{v.verification_status === 'Pending' ? 'Pending verification' : v.verification_status}</span></button>)}</div></aside>
                    {selected && <section className="min-w-0"><div className="mb-4 rounded-xl bg-slate-50 p-4"><h3 className="text-2xl font-bold tracking-wider">{selected.plate_number}</h3><p className="mt-2 text-sm"><span className="text-slate-500">Owner on submission:</span> {selected.full_name}</p><p className="mt-1 text-sm"><span className="text-slate-500">Unit / address:</span> {selected.unit_number || 'Not provided'}</p><p className="mt-2 text-xs text-slate-500">Submitted {date(selected.created_at)} · Asia/Manila</p></div>
                        <div className="grid gap-3 sm:grid-cols-2"><Document key={`${selected.id}:or:${selected.or_url}`} label="Official Receipt (OR)" url={selected.or_url} /><Document key={`${selected.id}:cr:${selected.cr_url}`} label="Certificate of Registration (CR)" url={selected.cr_url} /></div>
                        <p className="mt-2 text-xs text-slate-500">Document links expire after five minutes. Refresh to renew access.</p>
                        {selected.verification_status === 'Pending' ? <div className="mt-5 space-y-4 border-t border-slate-200 pt-5"><label className="block text-sm font-medium">Review note <span className="font-normal text-slate-500">(required when rejecting)</span><textarea disabled={busy} rows={3} maxLength={2000} value={note} onChange={e => setNote(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 p-3" placeholder="Explain any document or plate mismatch to the resident." /></label>
                            <label className="flex items-start gap-2 text-sm text-slate-700"><input type="checkbox" checked={confirmed} disabled={busy || !selected.or_url || !selected.cr_url} onChange={e => setConfirmed(e.target.checked)} className="mt-1" />I reviewed both documents and confirmed the plate number and owner details.</label>
                            <div className="flex flex-wrap gap-3"><button type="button" disabled={busy || !confirmed || !selected.or_url || !selected.cr_url} onClick={() => void review(true)} className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white disabled:opacity-40"><CheckCircle2 size={17} />{busy ? 'Saving…' : 'Approve registration'}</button><button type="button" disabled={busy || !note.trim()} onClick={() => void review(false)} className="rounded-xl border border-red-200 px-4 py-3 text-sm font-semibold text-red-700 disabled:opacity-40">Reject registration</button></div><p className="text-xs text-slate-500">Only approved plates match registered-owner details in vehicle monitoring.</p>
                        </div> : <div className="mt-5 rounded-xl bg-slate-50 p-4"><p className="font-semibold">{selected.verification_status}</p>{selected.reviewed_at && <p className="mt-1 text-xs text-slate-500">Reviewed {date(selected.reviewed_at)}</p>}{selected.review_note && <p className="mt-3 whitespace-pre-wrap break-words text-sm text-slate-700">{selected.review_note}</p>}</div>}
                    </section>}
                </div>}
            </div>
        </div>
    </dialog>;
}
