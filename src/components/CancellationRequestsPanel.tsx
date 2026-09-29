"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { CancellationDecision, CancellationRequest, CancellationType } from "@/lib/cancellation";

export default function CancellationRequestsPanel({ type, onReviewed, targetId }: {
    type: CancellationType;
    onReviewed: (request: CancellationRequest) => void;
    targetId?: string;
}) {
    const [requests, setRequests] = useState<CancellationRequest[]>([]);
    const [status, setStatus] = useState("Pending");
    const [page, setPage] = useState(1);
    const [total, setTotal] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [loadError, setLoadError] = useState("");
    const [message, setMessage] = useState("");
    const [review, setReview] = useState<{ request: CancellationRequest; decision: CancellationDecision } | null>(null);
    const [note, setNote] = useState("");
    const [saving, setSaving] = useState(false);
    const busy = useRef(false);
    const sequence = useRef({ value: 0 });

    const totalPages = Math.max(1, Math.ceil(total / 10));
    const safeCurrentPage = Math.min(page, totalPages);

    function changePage(nextPage: number) {
        const destination = Math.max(1, Math.min(totalPages, nextPage));
        if (destination === page || loading || saving) return;
        setLoading(true);
        setPage(destination);
    }

    const load = useCallback(async () => {
        const current = ++sequence.current.value;
        try {
            const response = await fetch(`/api/admin/cancellation-requests?type=${type}&status=${status}&page=${page}${targetId ? `&target_id=${encodeURIComponent(targetId)}` : ""}`, { cache: "no-store" });
            const payload = await response.json();
            if (!response.ok) throw new Error(payload.error || "Unable to load cancellation requests.");
            if (current !== sequence.current.value) return;
            setRequests(payload.requests);
            setTotal(payload.total);
            setLoadError("");
            const lastPage = Math.max(1, Math.ceil(payload.total / 10));
            if (page > lastPage) setPage(lastPage);
        } catch (err) {
            if (current === sequence.current.value) setLoadError(err instanceof Error ? err.message : "Unable to load cancellation requests.");
        } finally {
            if (current === sequence.current.value) setLoading(false);
        }
    }, [type, status, page, targetId]);

    useEffect(() => {
        const requestSequence = sequence.current;
        const initialLoad = window.setTimeout(() => void load(), 0);
        const timer = window.setInterval(() => void load(), 15000);
        return () => { window.clearTimeout(initialLoad); window.clearInterval(timer); requestSequence.value++; };
    }, [load]);

    async function submitReview() {
        if (!review || busy.current) return;
        const selected = review;
        if (!note.trim()) {
            setError(selected.decision === "Approved" ? "Enter feedback for the resident before approving." : "Explain why the cancellation was rejected.");
            return;
        }
        busy.current = true;
        setSaving(true);
        setError("");
        setMessage("");
        try {
            const response = await fetch(`/api/admin/cancellation-requests/${selected.request.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ decision: selected.decision, note }),
            });
            const payload = await response.json();
            if (!response.ok) throw new Error(payload.error || "Unable to save this review.");
            setReview(null);
            setNote("");
            setMessage(selected.decision === "Approved" ? "Cancellation approved. The original record is now cancelled." : "Cancellation rejected. The original record was not changed.");
            onReviewed({ ...selected.request, ...payload.request });
            await load();
        } catch (err) {
            setError(err instanceof Error ? err.message : "Unable to save this review.");
        } finally {
            busy.current = false;
            setSaving(false);
        }
    }

    return (
        <section aria-label="Cancellation requests" className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-xl font-bold text-[#0B1F3A]">{targetId ? "Cancellation request for this record" : "Cancellation requests"}</h2>
                    <p className="mt-1 text-sm text-[#64748B]">Review residents&apos; reasons before cancelling a record.</p>
                </div>
                <button type="button" disabled={loading || saving} onClick={() => { setLoading(true); void load(); }} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm disabled:opacity-50 border-[#E2E8F0] text-[#64748B] hover:bg-[#F9FAFB]">
                    <RefreshCw size={16} /> Refresh
                </button>
            </div>
            <div className="flex flex-wrap gap-2">
                {["Pending", "Approved", "Rejected"].map(value => (
                    <button key={value} type="button" disabled={saving} aria-pressed={status === value}
                        onClick={() => { if (value !== status || page !== 1) { setLoading(true); setRequests([]); setTotal(0); } setStatus(value); setPage(1); setReview(null); setError(""); setMessage(""); }}
                        className={`rounded-lg border px-4 py-2 text-sm font-semibold ${status === value ? "border-[#00C4A7] bg-[#E6FAF6] text-[#007D6B]" : "border-[#E2E8F0] text-[#64748B]"}`}>
                        {value}{status === value ? ` (${total})` : ""}
                    </button>
                ))}
            </div>
            {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
            {loadError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{loadError}</p>}
            {message && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
            {review && (
                <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
                    <h3 className="font-semibold text-[#0B1F3A]">{review.decision === "Approved" ? "Approve" : "Reject"} cancellation for {review.request.target_code}?</h3>
                    <p className="text-sm text-slate-600">{review.decision === "Approved" ? "This will mark the original record as Cancelled." : "The original record will keep its current status."}</p>
                    <label className="block text-sm font-mediu text-black">
                        {review.decision === "Approved" ? "Admin feedback shown to resident (required)" : "Rejection reason (required)"}
                        <textarea value={note} onChange={event => setNote(event.target.value)} maxLength={500} rows={3} disabled={saving} className="mt-2 block w-full rounded-lg border border-slate-300 bg-white p-3" />
                    </label>
                    <div className="flex gap-2">
                        <button type="button" disabled={saving} onClick={() => void submitReview()} className="rounded-lg bg-[#0B1F3A] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Saving..." : "Confirm decision"}</button>
                        <button type="button" disabled={saving} onClick={() => setReview(null)} className="rounded-lg border px-4 py-2 text-sm border-black text-black">Back</button>
                    </div>
                </div>
            )}
            {loading && requests.length === 0 ? <p role="status" className="text-sm text-slate-500">Loading cancellation requests...</p> : (
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="border-b text-[#64748B]"><tr>{["Record", "Requested by", "Reason", "Submitted", "Review"].map(label => <th key={label} className="px-3 py-3">{label}</th>)}</tr></thead>
                        <tbody>{requests.map(request => (
                            <tr key={request.id} className="border-b border-slate-100 align-top">
                                <td className="px-3 py-4 font-semibold text-[#0B1F3A]">{request.target_code}</td>
                                <td className="px-3 py-4 text-black">{request.requester_name}</td>
                                <td className="max-w-sm whitespace-pre-wrap break-words px-3 py-4 text-black">{request.reason}</td>
                                <td className="px-3 py-4 text-black">{new Date(request.requested_at).toLocaleString()}</td>
                                <td className="px-3 py-4">{request.status === "Pending" ? (
                                    <div className="flex gap-2">{(["Approved", "Rejected"] as const).map(decision => (
                                        <button key={decision} type="button" disabled={saving} onClick={() => { setReview({ request, decision }); setNote(""); setError(""); setMessage(""); }}
                                            className={`rounded-lg px-3 py-2 font-semibold disabled:opacity-50 ${decision === "Approved" ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>
                                            {decision === "Approved" ? "Approve" : "Reject"}
                                        </button>
                                    ))}</div>
                                ) : <div><span className="font-semibold">{request.status}</span><p className="mt-1 whitespace-pre-wrap break-words text-slate-600">{request.review_note}</p>{request.reviewed_at && <p className="mt-1 text-xs text-slate-500">{new Date(request.reviewed_at).toLocaleString()}</p>}</div>}</td>
                            </tr>
                        ))}</tbody>
                    </table>
                    {!requests.length && !loadError && <p className="py-6 text-center text-slate-500">No {status.toLowerCase()} cancellation requests.</p>}
                </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
                <button
                    type="button"
                    onClick={() => changePage(safeCurrentPage - 1)}
                    disabled={safeCurrentPage === 1 || loading || saving}
                    className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-medium text-[#0B1F3A] disabled:cursor-not-allowed disabled:opacity-50"
                >
                    Previous
                </button>

                {Array.from({ length: totalPages }, (_, index) => index + 1).map(pageNumber => (
                    <button
                        key={pageNumber}
                        type="button"
                        onClick={() => changePage(pageNumber)}
                        disabled={loading || saving}
                        aria-current={safeCurrentPage === pageNumber ? "page" : undefined}
                        aria-label={`Page ${pageNumber}`}
                        className={`h-9 w-9 rounded-lg border text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${safeCurrentPage === pageNumber ? 'border-[#00C4A7] bg-[#00C4A7] text-white' : 'border-[#E2E8F0] bg-white text-[#0B1F3A]'}`}
                    >
                        {pageNumber}
                    </button>
                ))}

                <button
                    type="button"
                    onClick={() => changePage(safeCurrentPage + 1)}
                    disabled={safeCurrentPage === totalPages || loading || saving}
                    className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-medium text-[#0B1F3A] disabled:cursor-not-allowed disabled:opacity-50"
                >
                    Next
                </button>
            </div>
        </section>
    );
}
