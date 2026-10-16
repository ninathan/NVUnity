'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { ImagePlus, Upload, X } from 'lucide-react';

function PhotoPreview({ file }: { file: File }) {
    const [url, setUrl] = useState('');
    useEffect(() => {
        const preview = URL.createObjectURL(file);
        setUrl(preview);
        return () => URL.revokeObjectURL(preview);
    }, [file]);
    // Local object URLs cannot use Next's image optimization service.
    // eslint-disable-next-line @next/next/no-img-element
    return url ? <img src={url} alt={`Selected photo: ${file.name}`} className="h-28 w-full object-cover" /> : <div className="h-28 bg-slate-100" />;
}

export default function EmployeePhotoUpload({ files, onChange, onError, disabled }: {
    files: File[]; onChange: (files: File[]) => void; onError: (message: string) => void; disabled: boolean;
}) {
    const input = useRef<HTMLInputElement>(null);
    const hintId = useId();
    return <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium text-slate-900">Photo evidence <span className="font-normal text-slate-500">(optional)</span></p>
            <span role="status" className="text-xs font-medium text-slate-500">{files.length}/3 selected</span>
        </div>
        <div className="flex flex-col items-start gap-4 rounded-xl border border-dashed border-teal-200 bg-teal-50/40 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
                <span className="rounded-xl bg-white p-2.5 text-teal-700 shadow-sm"><ImagePlus size={22} aria-hidden="true" /></span>
                <div><p className="text-sm font-medium text-slate-800">Show your work</p><p id={hintId} className="mt-1 text-xs leading-5 text-slate-500">JPG, PNG or WebP. Up to 3 photos, 5 MB each.<br />Photos upload when you submit your update.</p></div>
            </div>
            <button type="button" disabled={disabled || files.length >= 3} aria-describedby={hintId} onClick={() => input.current?.click()}
                className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-[#0B1F3A] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto">
                <Upload size={16} aria-hidden="true" />{files.length >= 3 ? 'Photo limit reached' : files.length ? 'Add more photos' : 'Upload photos'}
            </button>
            <input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={disabled} className="hidden" aria-label="Choose work photos" onChange={event => {
                const selected = Array.from(event.target.files || []);
                event.target.value = '';
                if (!selected.length) return;
                const additions = selected.filter(file => !files.some(existing => existing.name === file.name && existing.size === file.size && existing.lastModified === file.lastModified));
                if (files.length + additions.length > 3) { onError('You can attach up to 3 photos. Remove a selected photo to add another.'); return; }
                if (additions.some(file => file.size > 5242880 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))) { onError('Choose JPG, PNG or WebP photos under 5 MB each.'); return; }
                onError(''); onChange([...files, ...additions]);
            }} />
        </div>
        {!!files.length && <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">{files.map(file => <li key={`${file.name}:${file.size}:${file.lastModified}`} className="relative min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white">
            <PhotoPreview file={file} />
            <button type="button" disabled={disabled} aria-label={`Remove ${file.name}`} onClick={() => { onChange(files.filter(selected => selected !== file)); onError(''); }} className="absolute right-2 top-2 rounded-full bg-white p-1.5 text-slate-600 shadow-sm transition hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-teal-600 disabled:opacity-40"><X size={16} aria-hidden="true" /></button>
            <div className="p-2.5"><p title={file.name} className="truncate text-xs font-medium text-slate-700">{file.name}</p><p className="mt-1 text-xs text-slate-400">{(file.size / 1048576).toFixed(1)} MB</p></div>
        </li>)}</ul>}
    </div>;
}
