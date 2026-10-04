"use client";
import IncidentReportPdfActions from "@/components/IncidentReportPdfActions";

import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Search, X } from "lucide-react";
import Image from "next/image";
import { Sidebar } from "@/components/sideBarAd";

type Incident = {
    id: string; incident_code: string; incident_type: string; occurred_at: string; created_at: string;
    location: string; location_coordinates: string | null; description: string; photos: string[];
    status: "Received" | "In Progress" | "Completed" | "Cancelled";
    cancellation_reason: string | null; reporter_label: string; is_anonymous: boolean;
};

const pageSize = 10;
const statuses = ["All", "Received", "In Progress", "Completed", "Cancelled"] as const;
const statusClass: Record<Incident["status"], string> = {
    Received: "bg-amber-50 text-amber-800", "In Progress": "bg-sky-50 text-sky-800",
    Completed: "bg-emerald-50 text-emerald-800", Cancelled: "bg-red-50 text-red-800",
};

function formatDate(value: string) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Unknown date" : date.toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });
}

export default function SecurityIncidentReportLogPage() {
    const [incidents, setIncidents] = useState<Incident[]>([]);
    const [query, setQuery] = useState("");
    const [status, setStatus] = useState<(typeof statuses)[number]>("All");
    const [page, setPage] = useState(1);
    const [selected, setSelected] = useState<Incident | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const load = useCallback(async () => {
        try {
            const response = await fetch("/api/incident-reports", { cache: "no-store" });
            const payload = await response.json();
            if (!response.ok) throw new Error(payload.error || "Unable to load incident reports.");
            const rows: Incident[] = Array.isArray(payload.incidents) ? payload.incidents : [];
            setIncidents(rows);
            setSelected(current => current ? rows.find(item => item.id === current.id) ?? null : null);
            setError("");
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Unable to load incident reports.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const initial = window.setTimeout(() => void load(), 0);
        const interval = window.setInterval(() => void load(), 30000);
        return () => { window.clearTimeout(initial); window.clearInterval(interval); };
    }, [load]);

    const filtered = useMemo(() => {
        const term = query.trim().toLowerCase();
        return incidents.filter(item => (status === "All" || item.status === status) && (!term || [item.incident_code, item.incident_type, item.location, item.reporter_label, item.description].some(value => value.toLowerCase().includes(term))));
    }, [incidents, query, status]);
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const safePage = Math.min(page, totalPages);
    const visible = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

    return <div className="flex min-h-screen bg-white">
        <Sidebar />
        <main className="min-w-0 flex-1 space-y-8 p-6 lg:p-10">
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div><h1 className="text-4xl font-bold text-[#0B1F3A]">Incident Report Log</h1><p className="mt-1 text-xl text-[#64748B]">Security record of resident incident reports, newest first.</p></div>
                <button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-lg bg-[#00C4A7] px-4 py-2 text-sm font-semibold text-white hover:bg-[#00A88E]"><RefreshCw className="h-4 w-4" /> Refresh</button>
            </div>
            <div className="grid gap-6 sm:grid-cols-3">
                <Summary label="Total Reports" value={incidents.length} />
                <Summary label="Open Incidents" value={incidents.filter(item => item.status === "Received" || item.status === "In Progress").length} />
                <Summary label="Resolved Incidents" value={incidents.filter(item => item.status === "Completed").length} />
            </div>
            <section className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] p-5">
                    <div><h2 className="text-xl font-bold text-[#0B1F3A]">All Incident Reports</h2><p className="text-sm text-slate-500">{filtered.length} matching reports</p></div>
                    <div className="flex flex-wrap gap-3">
                        <label className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" /><span className="sr-only">Search incidents</span><input value={query} onChange={event => { setQuery(event.target.value); setPage(1); }} placeholder="Search reports" className="rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm text-[#0B1F3A]" /></label>
                        <label><span className="sr-only">Filter by status</span><select value={status} onChange={event => { setStatus(event.target.value as (typeof statuses)[number]); setPage(1); }} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#0B1F3A]">{statuses.map(item => <option key={item} value={item}>{item === "All" ? "All statuses" : item}</option>)}</select></label>
                    </div>
                </div>
                {error && <p role="alert" className="m-5 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
                <div className="overflow-x-auto"><table className="w-full min-w-[800px] text-left text-sm">
                    <thead className="bg-[#F8FAFC] text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-4">Report</th><th className="px-5 py-4">Incident</th><th className="px-5 py-4">Location</th><th className="px-5 py-4">Occurred</th><th className="px-5 py-4">Status</th><th className="px-5 py-4">Action</th></tr></thead>
                    <tbody className="divide-y divide-slate-100">{loading ? <tr><td colSpan={6} className="px-5 py-10 text-center text-slate-500">Loading incident reports…</td></tr> : visible.length === 0 ? <tr><td colSpan={6} className="px-5 py-10 text-center text-slate-500">No matching incident reports.</td></tr> : visible.map(item => <tr key={item.id} className="hover:bg-slate-50">
                        <td className="px-5 py-4 font-semibold text-[#0B1F3A]">{item.incident_code}</td><td className="px-5 py-4 text-slate-700">{item.incident_type}</td><td className="px-5 py-4 text-slate-700">{item.location}</td><td className="px-5 py-4 text-slate-600">{formatDate(item.occurred_at)}</td><td className="px-5 py-4"><span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusClass[item.status]}`}>{item.status}</span></td><td className="px-5 py-4"><button type="button" onClick={() => setSelected(item)} className="font-semibold text-[#008F7B] hover:underline">View details</button></td>
                    </tr>)}</tbody>
                </table></div>
                {filtered.length > pageSize && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-[#F8FAFC] px-5 py-4 text-sm text-slate-600"><span>Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filtered.length)} of {filtered.length}</span><div className="flex gap-2"><button type="button" disabled={safePage === 1} onClick={() => setPage(safePage - 1)} className="rounded-lg border bg-white px-3 py-2 disabled:opacity-50">Previous</button><span className="px-2 py-2">Page {safePage} of {totalPages}</span><button type="button" disabled={safePage === totalPages} onClick={() => setPage(safePage + 1)} className="rounded-lg border bg-white px-3 py-2 disabled:opacity-50">Next</button></div></div>}
            </section>
        </main>
        {selected && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4" role="presentation" onClick={() => setSelected(null)}><div role="dialog" aria-modal="true" aria-labelledby="security-incident-title" onClick={event => event.stopPropagation()} className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b p-6"><div><h2 id="security-incident-title" className="text-2xl font-bold text-[#0B1F3A]">{selected.incident_code}</h2><p className="mt-1 text-sm text-slate-500">{selected.incident_type}</p></div><button type="button" onClick={() => setSelected(null)} aria-label="Close details" className="rounded-lg p-2 hover:bg-slate-100"><X className="h-5 w-5" /></button></div>
            <div className="space-y-5 p-6 text-sm text-[#0B1F3A]">
                <div className="grid gap-4 sm:grid-cols-2"><Detail label="Status" value={selected.status} /><Detail label="Reported by" value={selected.is_anonymous ? "Anonymous resident" : selected.reporter_label} /><Detail label="Occurred at" value={formatDate(selected.occurred_at)} /><Detail label="Reported at" value={formatDate(selected.created_at)} /><Detail label="Location" value={selected.location} /><Detail label="Coordinates" value={selected.location_coordinates || "Not provided"} /></div>
                <div><h3 className="font-bold">Description</h3><p className="mt-2 whitespace-pre-wrap rounded-xl bg-slate-50 p-4 leading-6">{selected.description}</p></div>
                <div><h3 className="font-bold">HOA Incident Report</h3><IncidentReportPdfActions key={selected.id} incidentId={selected.id} /></div>
                {selected.status === "Cancelled" && selected.cancellation_reason && <div className="rounded-xl bg-red-50 p-4 text-red-800"><strong>Cancellation reason:</strong> {selected.cancellation_reason}</div>}
                <div><h3 className="font-bold">Photos</h3>{selected.photos?.length ? <div className="mt-3 grid gap-3 sm:grid-cols-2">{selected.photos.map((photo, index) => <a key={`${photo}-${index}`} href={photo} target="_blank" rel="noopener noreferrer" aria-label={`Open incident photo ${index + 1} in a new tab`} className="block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-600"><Image src={photo} alt={`Incident attachment ${index + 1}`} width={360} height={192} unoptimized className="h-48 w-full cursor-zoom-in rounded-xl border object-cover hover:opacity-90" /><span className="mt-1 block text-xs font-semibold text-teal-700">View full image ↗</span></a>)}</div> : <p className="mt-2 text-slate-500">No photos attached.</p>}</div>
            </div>
        </div></div>}
    </div>;
}

function Summary({ label, value }: { label: string; value: number }) {
    return <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-6 shadow-sm"><p className="text-sm font-medium text-slate-500">{label}</p><p className="mt-1 text-3xl font-bold text-[#0B1F3A]">{value}</p></div>;
}

function Detail({ label, value }: { label: string; value: string }) {
    return <div className="rounded-xl border border-slate-200 p-4"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</p><p className="mt-2 break-words">{value}</p></div>;
}
