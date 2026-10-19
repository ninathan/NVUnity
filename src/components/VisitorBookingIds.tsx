'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { CreditCard, LockKeyhole, RefreshCw, Upload } from 'lucide-react';
import { MAX_VISITOR_ID_BYTES, visitorIdTypes, type VisitorIdType, type VisitorIdDocument } from '@/lib/visitorBookingIds';

function Photo({ file, url, label }: { file?: File; url?: string | null; label: string }) {
    const [localUrl, setLocalUrl] = useState('');
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        if (!file) return;
        const objectUrl = URL.createObjectURL(file); setLocalUrl(objectUrl);
        return () => URL.revokeObjectURL(objectUrl);
    }, [file]);
    const source = file ? localUrl : url;
    if (!source || failed) return <p className="flex h-36 items-center justify-center px-3 text-center text-xs text-slate-500">{file ? 'Preparing preview...' : 'Photo unavailable. Refresh to retry.'}</p>;
    const image = <>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={source} alt={label} referrerPolicy="no-referrer" onError={() => setFailed(true)} className="h-40 w-full rounded-lg bg-slate-50 object-contain" />
    </>;
    return file ? image : <a href={source} target="_blank" rel="noopener noreferrer" aria-label={`Open ${label} full size`}>{image}<span className="mt-2 block text-center text-xs font-semibold text-teal-700">Open full-size photo</span></a>;
}

export default function VisitorBookingIds({ code, readOnly }: { code: string; readOnly: boolean }) {
    const fieldId = useId();
    const form = useRef<HTMLFormElement>(null);
    const alive = useRef(true), submitting = useRef(false);
    const request = useRef<AbortController | null>(null);
    const [documents, setDocuments] = useState<VisitorIdDocument[]>([]);
    const [canUpload, setCanUpload] = useState(false), [loading, setLoading] = useState(true), [saving, setSaving] = useState(false);
    const [error, setError] = useState(''), [notice, setNotice] = useState('');
    const [type, setType] = useState<VisitorIdType>('national-id');
    const [files, setFiles] = useState<Partial<Record<'front' | 'back', File>>>({});
    const [revision, setRevision] = useState(0);
    const endpoint = `/api/reservations/${encodeURIComponent(code)}/valid-ids`;
    const load = useCallback(async () => {
        request.current?.abort(); const controller = new AbortController(); request.current = controller;
        setLoading(true); setError('');
        try {
            const response = await fetch(endpoint, { cache: 'no-store', signal: controller.signal });
            const data = await response.json(); if (!response.ok) throw new Error(data.error);
            if (alive.current && !controller.signal.aborted) { setDocuments(data.documents); setCanUpload(data.can_upload); setRevision(value => value + 1); }
        } catch (e) { if (alive.current && !controller.signal.aborted) { setError(e instanceof Error ? e.message : 'Unable to load IDs.'); setCanUpload(false); } }
        finally { if (alive.current && !controller.signal.aborted) setLoading(false); }
    }, [endpoint]);
    useEffect(() => { alive.current = true; void load(); return () => { alive.current = false; request.current?.abort(); }; }, [load]);
    async function save(event: React.FormEvent) {
        event.preventDefault(); if (submitting.current || !files.front) return;
        submitting.current = true; setSaving(true); setError(''); setNotice('');
        try {
            const body = new FormData(); body.set('type', type); body.set('front', files.front);
            if (files.back) body.set('back', files.back);
            const response = await fetch(endpoint, { method: 'POST', body });
            const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Unable to save IDs.');
            if (alive.current) { setFiles({}); form.current?.reset(); setNotice('Visitor ID photos saved to this booking.'); await load(); }
        } catch (e) { if (alive.current) setError(e instanceof Error ? e.message : 'Unable to save IDs.'); }
        finally { submitting.current = false; if (alive.current) setSaving(false); }
    }
    const batches = [...new Set(documents.map(file => file.batch))];
    return <section className="mt-6 rounded-2xl border border-slate-200 p-4 text-sm text-slate-700" aria-labelledby={`${fieldId}-heading`}>
        <div className="flex items-start justify-between gap-3"><div><h3 id={`${fieldId}-heading`} className="flex items-center gap-2 font-bold text-[#0B1F3A]"><CreditCard size={19} className="text-teal-700" />Visitor valid ID</h3><p className="mt-1 text-xs leading-5 text-slate-500">Attach ID photos provided by the visitor to this reservation.</p></div><button type="button" disabled={loading || saving} onClick={() => void load()} aria-label="Refresh visitor IDs" className="rounded-lg p-2 hover:bg-slate-50 disabled:opacity-40"><RefreshCw size={18} /></button></div>
        {!!error && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-red-700">{error}</p>}
        {!!notice && <p role="status" className="mt-3 rounded-xl bg-teal-50 p-3 text-teal-800">{notice}</p>}
        {loading ? <p role="status" className="py-6 text-center text-slate-500">Loading ID photos...</p> : !documents.length && !error ? <p className="mt-4 rounded-xl border border-dashed border-slate-200 p-4 text-center text-slate-500">No visitor ID attached yet.</p> : null}
        <div className="space-y-4">{batches.map(batch => {
            const group = documents.filter(file => file.batch === batch); const first = group[0];
            return <div key={batch} className="mt-4 rounded-xl bg-slate-50 p-3"><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h4 className="font-semibold">{visitorIdTypes[first.type]}</h4><span className="text-xs text-slate-500">{first.uploaded_at ? new Date(first.uploaded_at).toLocaleString('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' }) : ''}</span></div><div className="grid gap-3 sm:grid-cols-2">{(['front','back'] as const).map(side => {
                const file = group.find(item => item.side === side);
                return <div key={side} className="rounded-xl border border-slate-200 bg-white p-3"><p className="mb-2 text-xs font-semibold capitalize">{side}</p>{file ? <Photo key={`${file.id}:${revision}`} url={file.url} label={`${visitorIdTypes[file.type]} - ${side}`} /> : <p className="py-12 text-center text-xs text-slate-400">Not attached</p>}</div>;
            })}</div></div>;
        })}</div>
        {!readOnly && canUpload && <form ref={form} onSubmit={save} className="mt-4 space-y-4 border-t border-slate-100 pt-4">
            <label htmlFor={`${fieldId}-type`} className="block text-xs font-semibold">ID type<select id={`${fieldId}-type`} disabled={saving} value={type} onChange={event => setType(event.target.value as VisitorIdType)} className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm">{Object.entries(visitorIdTypes).map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <div className="grid gap-3 sm:grid-cols-2">{(['front','back'] as const).map(side => <div key={side} className="min-w-0 rounded-xl border border-slate-200 p-3"><p className="mb-2 text-xs font-semibold capitalize">{side} <span className="font-normal text-slate-400">{side === 'front' ? '(required)' : '(optional)'}</span></p>
                {files[side] && <Photo key={`${side}:${files[side]!.name}:${files[side]!.lastModified}:${files[side]!.size}`} file={files[side]} label={`Selected ${side} ID photo`} />}
                <label className={`mt-2 flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-teal-300 bg-teal-50 px-3 py-3 text-xs font-semibold text-teal-800 focus-within:outline-2 focus-within:outline-teal-600 ${saving ? 'opacity-50' : 'hover:bg-teal-100'}`}><Upload size={15} />{files[side] ? 'Change photo' : 'Choose photo'}<input type="file" accept="image/jpeg,image/png" disabled={saving} aria-label={`Choose ${side} ID photo`} className="sr-only" onChange={event => {
                    const file = event.target.files?.[0]; if (!file) return;
                    if (!['image/jpeg','image/png'].includes(file.type) || file.size > MAX_VISITOR_ID_BYTES || file.size === 0) { event.target.value = ''; setError('Choose a JPG or PNG photo, up to 5 MB.'); return; }
                    setFiles(current => ({ ...current, [side]: file })); setError(''); setNotice('');
                }} /></label>
            </div>)}</div>
            <p className="text-xs text-slate-500">JPG or PNG, up to 5 MB per photo. Front and back are saved separately.</p>
            <button type="submit" disabled={saving || !files.front} className="inline-flex items-center gap-2 rounded-xl bg-[#0B1F3A] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"><Upload size={16} />{saving ? 'Uploading...' : 'Save visitor ID'}</button>
        </form>}
        {readOnly && <p className="mt-4 text-xs text-slate-500">Saved IDs remain available. Uploads are disabled for cancelled or archived bookings.</p>}
        <p className="mt-4 flex items-start gap-2 text-xs leading-5 text-slate-500"><LockKeyhole size={14} className="mt-0.5 shrink-0" />Private staff access. Preview links expire after two minutes; refresh to renew them. Uploading does not verify the ID or confirm the booking.</p>
    </section>;
}
