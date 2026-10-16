'use client';

import { useId, useState } from 'react';
import { ImageIcon, ExternalLink } from 'lucide-react';

function ResidentPhoto({ url, index }: { url: string; index: number }) {
    const [failed, setFailed] = useState(false);
    return <figure className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
        {failed ? <div className="flex h-48 items-center justify-center gap-2 p-4 text-center text-sm text-slate-500"><ImageIcon size={18} aria-hidden="true" />Photo unavailable</div> :
            <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Open resident photo ${index + 1} in a new tab`} className="block focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600">
                {/* Resident attachment URLs are displayed directly, as in Admin incident details. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt={`Resident's incident photo ${index + 1}`} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} className="h-48 w-full cursor-zoom-in object-cover transition hover:opacity-90" />
            </a>}
        <figcaption className="flex items-center justify-between gap-2 border-t border-slate-200 bg-white px-3 py-3 text-xs"><span className="font-medium text-slate-500">Photo {index + 1}</span><a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-teal-700">View full image<ExternalLink size={13} aria-hidden="true" /><span className="sr-only"> in a new tab</span></a></figcaption>
    </figure>;
}

export default function ResidentIncidentPhotos({ photos }: { photos?: string[] }) {
    const headingId = useId();
    const urls = (photos || []).filter(photo => {
        try { return ['https:', 'http:'].includes(new URL(photo).protocol); } catch { return false; }
    });
    return <section aria-labelledby={headingId} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-5 sm:px-7"><span className="rounded-lg bg-slate-100 p-2 text-slate-600"><ImageIcon size={18} aria-hidden="true" /></span><div><h2 id={headingId} className="font-semibold text-slate-900">Resident photos</h2><p className="mt-0.5 text-xs text-slate-500">Photos attached to the original incident report</p></div></div>
        <div className="p-5 sm:p-7">{urls.length ? <div className="grid gap-4 sm:grid-cols-2">{urls.map((url, i) => <ResidentPhoto key={`${url}:${i}`} url={url} index={i} />)}</div> : <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-5 text-sm text-slate-500">{photos === undefined || photos.length ? 'Resident photos could not be loaded. Contact your administrator for assistance.' : 'No photos were attached to this report.'}</p>}</div>
    </section>;
}
