"use client";

import { useRef, useState } from "react";
import { isVisitorFullyPaid, MAX_VISITOR_PROOF_BYTES, parsePaymentAmount } from "@/lib/visitorPayment";

export type VisitorPaymentDetails = {
    downpayment_amount: number;
    payment_method: string;
    payment_status: string | null;
    proof_of_payment_uri: string | null;
};

export default function VisitorPaymentForm({ code, total, amountPaid, confirmed, reservationType = 'Visitor', onSaved }: {
    reservationType?: 'Resident' | 'Visitor';
    code: string;
    total: number;
    amountPaid: number | null;
    confirmed: boolean;
    onSaved: (payment: VisitorPaymentDetails) => void;
}) {
    const [amount, setAmount] = useState(amountPaid == null ? "" : String(amountPaid));
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [amountError, setAmountError] = useState("");
    const [message, setMessage] = useState("");
    const submitting = useRef(false);
    const requiresFullPayment = confirmed && reservationType === 'Visitor';

    async function save(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (submitting.current) return;
        const form = event.currentTarget;
        setError("");
        setAmountError("");
        setMessage("");
        try {
            const value = parsePaymentAmount(amount);
            const expected = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format(total);
            if (value > total) throw new Error(`Amount paid cannot exceed the booking total of ${expected}.`);
            if (requiresFullPayment && !isVisitorFullyPaid(value, total)) throw new Error(`This booking is confirmed. Enter the full amount of ${expected}.`);
        } catch (reason) {
            setAmountError(reason instanceof Error ? reason.message : "Enter a valid amount paid.");
            const input = form.elements.namedItem("amount");
            if (input instanceof HTMLInputElement) input.focus();
            return;
        }
        try {
            const body = new FormData(form);
            const proof = body.get("proof");
            if (proof instanceof File && proof.size > 0) {
                if (proof.size > MAX_VISITOR_PROOF_BYTES) throw new Error("Receipt image must be 3 MB or smaller.");
                if (!["image/jpeg", "image/png", "image/webp"].includes(proof.type)) throw new Error("Choose a JPG, PNG, or WebP image.");
            }
            submitting.current = true;
            setSaving(true);
            const response = await fetch(`/api/reservations/${encodeURIComponent(code)}/payment`, { method: "PATCH", body });
            const payload = await response.json();
            if (!response.ok) throw new Error(payload.error || "Unable to save payment.");
            onSaved(payload.payment);
            const fileInput = form.elements.namedItem("proof");
            if (fileInput instanceof HTMLInputElement) fileInput.value = "";
            setMessage(`${reservationType} payment saved.`);
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : "Unable to save payment.");
        } finally {
            submitting.current = false;
            setSaving(false);
        }
    }

    return (
        <form noValidate onSubmit={save} className="mt-6 space-y-3 rounded-2xl border border-slate-200 p-4 text-sm text-slate-700">
            <h3 className="font-bold text-[#0B1F3A]">{reservationType} payment</h3>
            <div>
                <label htmlFor="visitor-amount-paid" className="mb-1 block font-semibold">Total amount paid (PHP)</label>
                <input id="visitor-amount-paid" name="amount" type="number" inputMode="decimal" min="0.01" max={total} step="0.01" required disabled={saving} value={amount}
                    onChange={event => { setAmount(event.target.value); setAmountError(""); setError(""); setMessage(""); }} aria-invalid={Boolean(amountError)} aria-describedby={amountError ? "visitor-amount-error visitor-amount-help" : "visitor-amount-help"} className={`w-full rounded-xl border p-3 ${amountError ? "border-red-500 bg-red-50" : "border-slate-300"}`} placeholder="Enter amount received" />
                {amountError && <p id="visitor-amount-error" role="alert" className="mt-1 text-sm text-red-700">{amountError}</p>}
                <p id="visitor-amount-help" className="mt-1 text-xs text-slate-500">{requiresFullPayment ? "This booking is confirmed. The amount paid must equal the full booking total." : reservationType === 'Visitor' ? "Enter the total received so far, including earlier payments. Partial payments are allowed, but full payment is required before confirmation." : "Enter the total received so far, including any earlier downpayment. Partial payments are allowed. Payment status becomes Paid when the full booking amount has been recorded."}</p>
            </div>
            <div>
                <label htmlFor="visitor-payment-proof" className="mb-1 block font-semibold">Receipt image (optional)</label>
                <input id="visitor-payment-proof" name="proof" type="file" accept="image/jpeg,image/png,image/webp" disabled={saving} aria-describedby="visitor-proof-help" className="w-full rounded-xl border border-slate-300 p-3" />
                <p id="visitor-proof-help" className="mt-1 text-xs text-slate-500">JPG, PNG, or WebP, up to 3 MB. Leave empty to keep the existing image.</p>
            </div>
            {error && <p role="alert" className="text-red-700">{error}</p>}
            {message && <p role="status" className="text-emerald-700">{message}</p>}
            <button type="submit" disabled={saving} className="rounded-xl bg-[#00C4A7] px-4 py-2 font-semibold text-[#0B1F3A] disabled:opacity-50">{saving ? "Saving…" : "Save payment"}</button>
        </form>
    );
}
