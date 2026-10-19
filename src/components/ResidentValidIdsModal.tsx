'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CreditCard, LockKeyhole, RefreshCw, X } from 'lucide-react';

type Document = { id: string; type: string; label: string; side: 'front' | 'back'; uploaded_at: string | null; url: string | null };
function IdPhoto({ document }: { document: Document }) {
    const [failed, setFailed] = useState(false);
    return <article className="min-w-0 overflow-hidden rounded-xl border border-slate-200">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3"><h4 className="font-semibold capitalize text-slate-800">{document.side}</h4><span className="text-xs text-slate-500">{document.uploaded_at ? new Date(document.uploaded_at).toLocaleString('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' }) : 'Upload date unavailable'}</span></div>
        {!document.url || failed ? <p className="bg-slate-50 px-4 py-16 text-center text-sm text-slate-500">Image unavailable or preview expired. Refresh to try again.</p> : <a href={document.url} target="_blank" rel="noopener noreferrer" className="block bg-slate-50 p-3 focus-visible:outline-2 focus-visible:outline-teal-600" aria-label={`Open ${document.label}, ${document.side}, full size`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={document.url} alt={`${document.label} - ${document.side}`} onError={() => setFailed(true)} referrerPolicy="no-referrer" className="h-64 w-full rounded-lg object-contain" />
            <span className="mt-3 block text-center text-sm font-semibold text-teal-700">Open full-size ID</span>
        </a>}
    </article>;
}

export default function ResidentValidIdsModal({ resident, onClose }: { resident: { auth_user_id: string; full_name: string; unit: string }; onClose: () => void }) {
    const dialog = useRef<HTMLDialogElement>(null);
    const request = useRef<AbortController | null>(null);
    const [documents, setDocuments] = useState<Document[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [revision, setRevision] = useState(0);
    const load = useCallback(async () => {
        request.current?.abort();
        const controller = new AbortController(); request.current = controller;
        setLoading(true); setError(''); setDocuments([]);
        try {
            const response = await fetch(`/api/admin/resident-valid-ids?resident_user_id=${encodeURIComponent(resident.auth_user_id)}`, { cache: 'no-store', signal: controller.signal });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Unable to load IDs.');
            if (!controller.signal.aborted) { setDocuments(data.documents); setRevision(value => value + 1); }
        } catch (e) {
            if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Unable to load IDs.');
        } finally { if (!controller.signal.aborted) setLoading(false); }
    }, [resident.auth_user_id]);
    useEffect(() => {
        const element = dialog.current; element?.showModal();
        void load();
        return () => { request.current?.abort(); element?.close(); };
    }, [load]);
    const types = [...new Set(documents.map(file => file.type))];
    return <dialog ref={dialog} aria-labelledby="resident-ids-title" onCancel={onClose}
        className="fixed inset-0 m-auto max-h-[90dvh] w-[min(1000px,95vw)] overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/50">
        <div className="flex max-h-[90dvh] flex-col">
            <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 px-5 py-5 sm:px-6"><div><h2 id="resident-ids-title" className="flex items-center gap-2 text-xl font-bold"><CreditCard size={24} className="text-teal-700" />Resident valid IDs</h2><p className="mt-1 break-words text-sm text-slate-500">{resident.full_name}{resident.unit ? ` - ${resident.unit}` : ''}</p></div><div className="flex shrink-0 gap-1"><button type="button" disabled={loading} onClick={() => void load()} aria-label="Refresh ID images" className="rounded-lg p-3 hover:bg-slate-100 disabled:opacity-40"><RefreshCw size={20} /></button><button type="button" onClick={onClose} aria-label="Close valid IDs" className="rounded-lg p-3 hover:bg-slate-100"><X size={20} /></button></div></header>
            <div className="min-h-0 overflow-y-auto p-5 sm:p-6"><p className="mb-5 flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-600"><LockKeyhole size={16} className="mt-0.5 shrink-0" />Private documents uploaded by this resident. Viewing an ID does not mark it as verified. Preview links expire after two minutes; refresh to renew them.</p>
                {loading ? <p role="status" className="py-14 text-center text-slate-500">Loading uploaded IDs...</p> : error ? <div role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700"><p>{error}</p><button type="button" onClick={() => void load()} className="mt-3 font-semibold underline">Try again</button></div> : !documents.length ? <div className="rounded-xl border border-dashed border-slate-200 p-10 text-center"><CreditCard size={32} className="mx-auto mb-3 text-slate-400" /><p className="font-semibold">No IDs uploaded yet</p><p className="mt-2 text-sm text-slate-500">IDs uploaded from this resident’s mobile Profile tab will appear here.</p></div> : <div className="space-y-6">{types.map(type => <section key={type}><h3 className="mb-3 font-bold">{documents.find(file => file.type === type)?.label}</h3><div className="grid gap-4 md:grid-cols-2">{documents.filter(file => file.type === type).map(file => <IdPhoto key={`${file.id}:${revision}`} document={file} />)}</div></section>)}</div>}
            </div>
        </div>
    </dialog>;
}
