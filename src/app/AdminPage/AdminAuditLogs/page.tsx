"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ClipboardList, RefreshCw } from "lucide-react";
import { Sidebar } from "@/components/sideBarAd";

type AuditLog = {
    id: string;
    occurred_at: string;
    actor_name: string;
    actor_role: string;
    action: string;
    entity_type: string;
    entity_id: string;
    outcome: string;
    details: { before?: Record<string, unknown>; after?: Record<string, unknown>; reference?: string; status?: string };
};

const actions: Record<string, string> = {
     // User Management
    "account.created": "Account created",
    "account.updated": "Account updated",
    "account.role_changed": "Role changed",
    "account.status_changed": "Account status changed",
    "account.deleted": "Account deleted",

    // Facility Reservations
    "reservation.approved": "Reservation approved",
    "reservation.cancelled": "Reservation cancelled",
    "reservation.payment_changed": "Reservation payment changed",
    "reservation.updated": "Reservation updated",

    // Incident Reports
    "incident.status_changed": "Incident status changed",
    "incident.updated": "Incident updated",

    // Service Requests
    "service_request.status_changed": "Service request status changed",
    "service_request.priority_changed": "Service request priority changed",
    "service_request.updated": "Service request updated",

    // Announcements
    "announcement.created": "Announcement created",
    "announcement.updated": "Announcement updated",
    "announcement.status_changed": "Announcement status changed",
    "announcement.deleted": "Announcement deleted",

    // Vehicle Registry
    "vehicle.registered": "Vehicle registered",
    "vehicle.updated": "Vehicle updated",
    "vehicle.removed": "Vehicle removed",

    // QR
    "qr.validated": "QR validation",
};

function describeChange(log: AuditLog) {
    if (log.action === "qr.validated") return "Reservation status: " + (log.details.status || "Unknown");
    const before = log.details.before || {};
    const after = log.details.after || {};
    return Array.from(new Set([...Object.keys(before), ...Object.keys(after)]))
        .filter((key) => before[key] !== after[key])
        .map((key) => key.replaceAll("_", " ") + ": " + String(before[key] ?? "—") + " → " + String(after[key] ?? "—"))
        .join("; ") || "Record updated";
}

export default function AdminAuditLogsPage() {
    const router = useRouter();
    const [filters, setFilters] = useState({ action: "", from: "", to: "" });
    const [page, setPage] = useState(1);
    const [refresh, setRefresh] = useState(0);
    const [result, setResult] = useState<{ logs: AuditLog[]; total: number; pageSize: number }>({ logs: [], total: 0, pageSize: 20 });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        const controller = new AbortController();
        async function load() {
            try {
                const query = new URLSearchParams({ ...filters, page: String(page) });
                const response = await fetch("/api/admin/audit-logs?" + query, { cache: "no-store", signal: controller.signal });
                const payload = await response.json();
                if (controller.signal.aborted) return;
                if (response.status === 401) {
                    router.replace("/AdminPage/AdminLogin");
                    return;
                }
                if (!response.ok) throw new Error(payload.error || "Unable to load audit logs.");
                setResult(payload);
            } catch (failure) {
                if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Unable to load audit logs.");
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        }
        void load();
        return () => controller.abort();
    }, [filters, page, refresh, router]);

    function changeFilter(key: keyof typeof filters, value: string) {
        setLoading(true);
        setError("");
        setPage(1);
        setFilters((current) => ({ ...current, [key]: value }));
    }

    function changePage(nextPage: number) {
        setLoading(true);
        setError("");
        setPage(nextPage);
    }

    const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));
    const fieldClass = "rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:outline-[#00C4A7]";

    return (
        <div className="flex min-h-screen bg-[#F7F9FC]">
            <Sidebar />
            <main className="min-w-0 flex-1 space-y-6 p-6 lg:p-10">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="flex items-center gap-3 text-3xl font-bold text-[#0B1F3A]">
                            Audit Logs
                        </h1>
                        <p className="mt-2 text-sm text-slate-500">Review important administrative actions and reservation QR validations.</p>
                    </div>
                    <button type="button" disabled={loading} onClick={() => {
                        setLoading(true);
                        setError("");
                        setRefresh((value) => value + 1);
                    }} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-[#0B1F3A] disabled:opacity-50">
                        <RefreshCw className="h-4 w-4" /> Refresh
                    </button>
                </div>

                <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="flex flex-wrap items-end gap-4">
                        <label className="flex flex-col gap-2 text-sm font-medium text-slate-600">
                            Action
                            <select value={filters.action} onChange={(event) => changeFilter("action", event.target.value)} className={fieldClass}>
                                <option value="">All actions</option>
                                {Object.entries(actions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                            </select>
                        </label>
                        <label className="flex flex-col gap-2 text-sm font-medium text-slate-600">
                            From (Philippine time)
                            <input type="date" value={filters.from} onChange={(event) => changeFilter("from", event.target.value)} className={fieldClass} />
                        </label>
                        <label className="flex flex-col gap-2 text-sm font-medium text-slate-600">
                            To (Philippine time)
                            <input type="date" value={filters.to} onChange={(event) => changeFilter("to", event.target.value)} className={fieldClass} />
                        </label>
                    </div>

                    {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                                <tr>{["Time (PHT)", "Performed by", "Action", "Record", "Changes", "Result"].map((heading) => <th scope="col" key={heading} className="px-4 py-4">{heading}</th>)}</tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-slate-700">
                                {loading ? <tr><td colSpan={6} className="p-10 text-center">Loading audit logs…</td></tr> :
                                    error ? <tr><td colSpan={6} className="p-10 text-center">Audit logs are unavailable.</td></tr> :
                                    result.logs.length === 0 ? <tr><td colSpan={6} className="p-10 text-center">No audit logs match these filters.</td></tr> :
                                    result.logs.map((log) => (
                                        <tr key={log.id} className="align-top hover:bg-slate-50">
                                            <td className="whitespace-nowrap px-4 py-4">{new Date(log.occurred_at).toLocaleString("en-PH", { timeZone: "Asia/Manila" })}</td>
                                            <td className="px-4 py-4"><p className="font-semibold text-[#0B1F3A]">{log.actor_name}</p><p className="text-xs text-slate-500">{log.actor_role}</p></td>
                                            <td className="px-4 py-4">{actions[log.action] || log.action}</td>
                                            <td className="max-w-52 break-words px-4 py-4"><p>{log.details.reference || log.entity_id}</p><p className="text-xs text-slate-500">{log.entity_type.replaceAll("_", " ")}</p></td>
                                            <td className="min-w-60 px-4 py-4">{describeChange(log)}</td>
                                            <td className="px-4 py-4"><span className={log.outcome === "success" ? "rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700" : "rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700"}>{log.outcome === "success" ? "Success" : "Rejected"}</span></td>
                                        </tr>
                                    ))}
                            </tbody>
                        </table>
                    </div>
                    {!error && (
                        <nav aria-label="Audit log pagination" className="flex flex-wrap items-center justify-between gap-4 text-sm text-slate-600">
                            <p aria-live="polite">{loading ? "Loading…" : result.total + " records · Page " + page + " of " + totalPages}</p>
                            <div className="flex gap-3">
                                <button type="button" disabled={loading || page <= 1} onClick={() => changePage(page - 1)} className={fieldClass + " disabled:opacity-50"}>Previous</button>
                                <button type="button" disabled={loading || page >= totalPages} onClick={() => changePage(page + 1)} className={fieldClass + " disabled:opacity-50"}>Next</button>
                            </div>
                        </nav>
                    )}
                </section>
            </main>
        </div>
    );
}
