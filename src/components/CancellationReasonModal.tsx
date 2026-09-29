"use client";

import { useState } from "react";

export default function CancellationReasonModal({ reference, saving, error, onClose, onConfirm }: {
    reference: string;
    saving: boolean;
    error?: string;
    onClose: () => void;
    onConfirm: (reason: string) => void;
}) {
    const [reason, setReason] = useState("");
    const [validation, setValidation] = useState("");

    return <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/60 p-4" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !saving) onClose(); }}>
        <div role="dialog" aria-modal="true" aria-labelledby="cancellation-reason-title" className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <h2 id="cancellation-reason-title" className="text-xl font-bold text-[#0B1F3A]">Cancel {reference}?</h2>
            <p className="mt-2 text-sm text-slate-600">The resident will be able to see this reason. The status changes only after you confirm.</p>
            <label htmlFor="cancellation-reason" className="mt-5 block text-sm font-semibold text-[#0B1F3A]">Cancellation reason <span className="text-red-600">*</span></label>
            <textarea id="cancellation-reason" autoFocus value={reason} onChange={event => { setReason(event.target.value); setValidation(""); }} maxLength={500} rows={4} disabled={saving} className="mt-2 w-full rounded-lg border border-slate-300 p-3 text-sm text-[#0B1F3A]" placeholder="Explain why this record is being cancelled" />
            {(validation || error) && <p role="alert" className="mt-2 text-sm text-red-700">{validation || error}</p>}
            <div className="mt-5 flex justify-end gap-2">
                <button type="button" disabled={saving} onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50">Back</button>
                <button type="button" disabled={saving} onClick={() => { const clean = reason.trim(); if (!clean) { setValidation("Enter a cancellation reason."); return; } onConfirm(clean); }} className="rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Cancelling..." : "Confirm cancellation"}</button>
            </div>
        </div>
    </div>;
}
