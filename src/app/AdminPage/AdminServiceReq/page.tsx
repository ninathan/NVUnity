"use client";

import CancellationRequestsPanel from "@/components/CancellationRequestsPanel";
import CancellationReasonModal from "@/components/CancellationReasonModal";
import { ServiceRequestRetention } from "@/components/ServiceRequestRetention";
import ServiceRequestAssignment from "@/components/ServiceRequestAssignment";
import EmployeeUpdateReviews from "@/components/EmployeeUpdateReviews";

import React from 'react'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Search, Funnel, Download } from 'lucide-react'
import { Sidebar } from '@/components/sideBarAd';
import { searchBar as Searchbar } from '@/components/searchBar';

interface ServiceRequest {
    source?: 'public' | 'nv_admin';
    closed_at?: string | null;
    retention_expires_at?: string | null;
    archived_at?: string | null;
    retention_hold?: boolean;
    id: string;
    request_code?: string;
    request_type?: string;
    resident_name?: string;
    status: "In-Progress" | "Pending" | "Completed" | "Approved" | "Cancelled";
    cancellation_reason?: string | null;
    unit_number?: string;
    priority?: "Low" | "Medium" | "High";
    created_at?: string;
    description?: string;
    photos?: string[] | any[];
}

const ITEMS_PER_PAGE = 5;

const statusFilters = [
    { label: "All", value: null },
    { label: "Pending", value: "Pending" },
    { label: "In-Progress", value: "In-Progress" },
    { label: "Completed", value: "Completed" },
    { label: "Approved", value: "Approved" },
    { label: "Cancelled", value: "Cancelled" },
];

const priorityStyles = {
    High: "bg-red-50 text-red-500 border-red-100",
    Medium: "bg-amber-50 text-amber-500 border-amber-100",
    Low: "bg-slate-100 text-slate-400 border-slate-200",
};

const normalizePriority = (priority?: string | null) => {
    const value = String(priority ?? '').trim();
    if (!value) return 'Medium';

    const normalized = value.toLowerCase();
    if (normalized === 'urgent' || normalized === 'high') return 'High';
    if (normalized === 'normal' || normalized === 'medium') return 'Medium';
    if (normalized === 'low' || normalized === 'minor') return 'Low';

    return value;
};

const statusStyles = {
    "in-progress": { bg: "bg-[#E0F2FE]", text: "text-[#0369A1]", dot: "bg-[#0284C7]" },
    pending: { bg: "bg-[#FFFBEB]", text: "text-[#B45309]", dot: "bg-[#D97706]" },
    completed: { bg: "bg-[#E2E8F0]", text: "text-[#334155]", dot: "bg-[#475569]" },
    approved: { bg: "bg-[#00C4A7]", text: "text-white", dot: "bg-white" },
};

// Normalize the status of a service request
const normalizeStatus = (status?: string | null) => {
    const value = String(status ?? '').trim();
    if (!value) return 'Pending';

    const normalized = value.toLowerCase();
    if (normalized === 'in progress' || normalized === 'in-progress') return 'In-Progress';
    if (normalized === 'pending' || normalized === 'received') return 'Pending';
    if (normalized === 'completed') return 'Completed';
    if (normalized === 'approved') return 'Approved';
    if (normalized === 'cancelled' || normalized === 'canceled') return 'Cancelled';

    return value;
};

const page = () => {

    const [searchQuery, setSearchQuery] = useState('');
    const [requests, setRequests] = useState<ServiceRequest[]>([]);
    const [selectedRequest, setSelectedRequest] = useState<ServiceRequest | null>(null);
    const [loading, setLoading] = useState(true);
    const [statusFilter, setStatusFilter] = useState<string | null>(null);
    const [currentPage, setCurrentPage] = useState(1);
    const [pendingCancellation, setPendingCancellation] = useState<ServiceRequest | null>(null);
    const [cancellationError, setCancellationError] = useState("");
    const [savingCancellation, setSavingCancellation] = useState(false);
    const [archiveView, setArchiveView] = useState(false);
    const [savingHold, setSavingHold] = useState(false);

    useEffect(() => {
        let mounted = true;
        const load = async () => {
            setLoading(true);
            try {
                const res = await fetch(`/api/service-requests?archived=${archiveView}`);
                const data = await res.json();
                // Accept either an array or a supabase-like { data, error } wrapper
                let items = [];
                if (Array.isArray(data)) items = data;
                else if (data && Array.isArray(data.data)) items = data.data;
                else if (data && !data.error && typeof data === 'object') {
                    // try to coerce single object into array
                    items = [data];
                }
                if (mounted) setRequests(items);
            } catch (e) {
                console.error('Failed loading service requests', e);
            } finally {
                if (mounted) setLoading(false);
            }
        }

        void load();
        const interval = window.setInterval(() => {
            void load();
        }, 15000);

        return () => {
            mounted = false;
            window.clearInterval(interval);
        };
    }, [archiveView]);

    useEffect(() => {
        setCurrentPage(1);
    }, [searchQuery, statusFilter, archiveView]);

    const filteredRequests = Array.isArray(requests) ? requests.filter((request) => {
        const requestStatus = normalizeStatus(request.status);
        const matchesStatus = !statusFilter || requestStatus === statusFilter;
        const normalizedQuery = searchQuery.trim().toLowerCase();

        const matchesSearch = !normalizedQuery || Object.values(request).some((value) =>
            String(value ?? '').toLowerCase().includes(normalizedQuery)
        );

        return matchesStatus && matchesSearch;
    }) : [];

    const totalPages = Math.max(1, Math.ceil(filteredRequests.length / ITEMS_PER_PAGE));
    const safeCurrentPage = Math.min(currentPage, totalPages);
    const paginatedRequests = filteredRequests.slice((safeCurrentPage - 1) * ITEMS_PER_PAGE, safeCurrentPage * ITEMS_PER_PAGE);

    if (currentPage !== safeCurrentPage) {
        setCurrentPage(safeCurrentPage);
    }

    const updateStatus = async (id: string, newStatus: string, reason?: string) => {
        const prev = requests;
        if (newStatus === "Cancelled") setSavingCancellation(true);
        else setRequests((r) => r.map(item => item.id === id ? { ...item, status: newStatus as any } : item));
        try {
            const res = await fetch(`/api/service-requests/${id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: newStatus, cancellation_reason: reason })
            });
            if (!res.ok) {
                const err = await res.json();
                throw new Error(err?.error || 'Failed to update status');
            }
            const updated = await res.json();
            setRequests(current => current.map(item => item.id === id ? { ...item, status: normalizeStatus(updated.status) as ServiceRequest["status"], cancellation_reason: updated.cancellation_reason ?? item.cancellation_reason } : item));
            setSelectedRequest(current => current?.id === id ? { ...current, status: normalizeStatus(updated.status) as ServiceRequest["status"], cancellation_reason: updated.cancellation_reason ?? current.cancellation_reason } : current);
            setPendingCancellation(null);
            setCancellationError("");
        } catch (e) {
            console.error(e);
            setRequests(prev);
            if (newStatus === "Cancelled") setCancellationError(e instanceof Error ? e.message : 'Failed to cancel request');
            else alert('Failed to update status');
        } finally {
            setSavingCancellation(false);
        }
    }
    // Update the priority of a service request
    const updatePriority = async (id: string, newPriority: string) => {
        const prev = requests;
        setRequests((r) => r.map(item => item.id === id ? { ...item, priority: newPriority as any } : item));
        try {
            const res = await fetch(`/api/service-requests/${id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ priority: newPriority })
            });
            if (!res.ok) {
                const err = await res.json();
                throw new Error(err?.error || 'Failed to update priority');
            }
        } catch (e) {
            console.error(e);
            setRequests(prev);
            alert('Failed to update priority');
        }
    }

    const formatStatus = (s: string) => {
        if (!s) return '';
        return s.split('-').map(part => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
    }
    


    const getStatusStyle = (status: string) => {
        switch (status) {
            case "Pending":
                return { bg: "#FEF3C7", text: "#B45309", border: "#F59E0B" }; // amber
            case "In-Progress":
                return { bg: "#DBEAFE", text: "#1D4ED8", border: "#3B82F6" }; // blue
            case "Completed":
                return { bg: "#DCFCE7", text: "#15803D", border: "#22C55E" }; // green
            case "Cancelled":
                return { bg: "#FEE2E2", text: "#B91C1C", border: "#FCA5A5" };
            case "Approved":
                return { bg: "#F3E8FF", text: "#7E22CE", border: "#A855F7" }; // purple
            default:
                return { bg: "#E2E8F0", text: "#475569", border: "#94A3B8" }; // slate
        }
    };



    return (
        <div className="flex bg-white  min-h-screen">
            <Sidebar />
            <div className="p-10 flex-1 space-y-8">
                {/* Header Part */}
                <div>
                    <h1 className="text-4xl font-bold text-[#0B1F3A]">Service Requests</h1>
                    <p className="text-[#717272] text-xl mt-1">
                        Here&apos;s a list of all service requests submitted by residents. You can view details, update status, and manage priorities.
                    </p>
                    {/* <div className="flex gap-4">
                        <button className="flex items-center gap-2 px-4 py-2 bg-[#00C4A7] text-white rounded-lg hover:bg-[#00A88E] transition-colors">
                            <Funnel className="w-5 h-5" />
                            <span>Filter</span>
                        </button>
                        <button className="flex items-center gap-2 px-4 py-2 bg-[#F3F4F6] text-[#0B1F3A] border border-[#E2E8F0] rounded-lg hover:bg-[#E2E8F0] transition-colors">
                            <Download className="w-5 h-5" />
                            <span>Export</span>
                        </button>
                    </div> */}
                </div>
                <ServiceRequestRetention archived={archiveView} onViewChange={value => {
                    setArchiveView(value); setRequests([]); setSelectedRequest(null);
                }} />
                <EmployeeUpdateReviews onReviewed={result => {
                    if (!result.approved) return;
                    const status = normalizeStatus(result.status) as ServiceRequest['status'];
                    setRequests(current => current.map(item => item.id === result.request_id && item.source === result.source ? { ...item, status } : item));
                    setSelectedRequest(current => current?.id === result.request_id && current.source === result.source ? { ...current, status } : current);
                }} />
                {/* Details modal */}
                {selectedRequest && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setSelectedRequest(null)}>
                        <div className="max-h-[90vh] overflow-y-auto bg-white rounded-lg max-w-3xl w-full p-6" onClick={(e) => e.stopPropagation()}>
                            <div className="flex justify-between items-start">
                                <div>
                                    <h2 className="text-xl font-bold text-black">{selectedRequest.request_code || selectedRequest.id}</h2>
                                    <p className="text-sm text-gray-500">{selectedRequest.request_type}</p>
                                </div>
                                <button className="text-gray-500 cursor-pointer" onClick={() => setSelectedRequest(null)}>Close</button>
                            </div>
                            <div className="mt-4 grid grid-cols-2 gap-4">
                                <div>
                                    <p className="text-sm text-gray-600"><strong>Resident:</strong> {selectedRequest.resident_name || '—'}</p>
                                    <p className="text-sm text-gray-600 mt-1"><strong>Unit:</strong> {selectedRequest.unit_number || '—'}</p>
                                    <p className="text-sm text-gray-600 mt-1"><strong>Priority:</strong> {selectedRequest.priority || 'Medium'}</p>
                                    <p className="text-sm text-gray-600 mt-1"><strong>Status:</strong> {formatStatus(selectedRequest.status)}</p>
                                    <p className="text-sm text-gray-600 mt-1"><strong>Archive date:</strong> {selectedRequest.archived_at
                                        ? new Date(selectedRequest.archived_at).toLocaleDateString()
                                        : selectedRequest.retention_hold ? 'On hold'
                                        : selectedRequest.retention_expires_at ? new Date(selectedRequest.retention_expires_at).toLocaleDateString()
                                        : 'Not scheduled'}</p>
                                    <label className="mt-2 flex items-center gap-2 text-sm text-gray-700">
                                        <input type="checkbox" checked={Boolean(selectedRequest.retention_hold)} disabled={savingHold}
                                            onChange={async event => {
                                                const request = selectedRequest;
                                                setSavingHold(true);
                                                try {
                                                    const response = await fetch('/api/service-requests/retention', {
                                                        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                                                        body: JSON.stringify({ id: request.id, source: request.source, retention_hold: event.target.checked }),
                                                    });
                                                    const data = await response.json();
                                                    if (!response.ok) throw new Error(data.error);
                                                    setRequests(current => current.map(item => item.id === request.id && item.source === request.source ? { ...item, ...data } : item));
                                                    setSelectedRequest(current => current?.id === request.id && current.source === request.source ? { ...current, ...data } : current);
                                                } catch (error) { alert(error instanceof Error ? error.message : 'Could not update hold.'); }
                                                finally { setSavingHold(false); }
                                            }} />
                                        Hold automatic archiving
                                    </label>
                                </div>
                                <div>
                                    <p className="text-sm text-gray-600"><strong>Submitted:</strong> {new Date(selectedRequest.created_at || '').toLocaleString()}</p>
                                </div>
                            </div>

                            <div className="mt-4">
                                <h3 className="font-semibold text-black">Description</h3>
                                <p className="text-sm text-gray-700 mt-1">{selectedRequest.description || 'No description provided.'}</p>
                            </div>
                            {normalizeStatus(selectedRequest.status) === "Cancelled" && selectedRequest.cancellation_reason && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800"><strong>Cancellation reason:</strong> {selectedRequest.cancellation_reason}</p>}
                            <div className="my-4"><EmployeeUpdateReviews key={`updates:${selectedRequest.source}:${selectedRequest.id}`} requestId={selectedRequest.id} source={selectedRequest.source || 'public'} onReviewed={result => {
                                if (result.approved) {
                                    setRequests(prev => prev.map(r => r.id === result.request_id && (r.source || 'public') === result.source ? { ...r, status: normalizeStatus(result.status) as ServiceRequest['status'] } : r));
                                    setSelectedRequest(prev => prev && prev.id === result.request_id ? { ...prev, status: normalizeStatus(result.status) as ServiceRequest['status'] } : prev);
                                }
                            }} /></div>
                            <ServiceRequestAssignment key={`${selectedRequest.source}:${selectedRequest.id}`}
                                requestId={selectedRequest.id} source={selectedRequest.source || 'public'}
                                category={selectedRequest.request_type || ''} status={selectedRequest.status}
                                archived={Boolean(selectedRequest.archived_at)} />
                            {normalizeStatus(selectedRequest.status) !== "Cancelled" && <button type="button" onClick={() => { setPendingCancellation(selectedRequest); setCancellationError(""); }} disabled={savingCancellation} className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm font-semibold text-red-700 disabled:opacity-50">Cancel service request</button>}
                            <div className="mt-4"><CancellationRequestsPanel type="request" targetId={selectedRequest.id} onReviewed={request => {
                                if (request.status !== "Approved") return;
                                setRequests(current => current.map(item => item.id === request.target_id ? { ...item, status: "Cancelled", cancellation_reason: request.review_note || request.reason } : item));
                                setSelectedRequest(current => current?.id === request.target_id ? { ...current, status: "Cancelled", cancellation_reason: request.review_note || request.reason } : current);
                            }} /></div>

                            {selectedRequest.photos && selectedRequest.photos.length > 0 && (
                                <div className="mt-4">
                                    <h3 className="font-semibold text-black">Photos</h3>
                                    <div className="mt-2 grid grid-cols-3 gap-2">
                                        {selectedRequest.photos.map((photo: unknown, index: number) => {
                                            const entry = photo && typeof photo === "object" ? photo as Record<string, unknown> : null;
                                            const source = typeof photo === "string" ? photo : entry?.url || entry?.path;
                                            if (typeof source !== "string" || !source) return null;
                                            return (
                                                <a key={`${source}-${index}`} href={source} target="_blank" rel="noopener noreferrer" aria-label={`Open service request photo ${index + 1} in a new tab`} className="group block rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-600">
                                                    <img src={source} alt={`Service request photo ${index + 1}`} className="h-28 w-full cursor-zoom-in rounded-md border object-cover transition group-hover:opacity-90" onError={(event) => { event.currentTarget.style.display = "none"; }} />
                                                    <span className="mt-1 block text-xs font-semibold text-teal-700">View full image ↗</span>
                                                </a>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {pendingCancellation && <CancellationReasonModal reference={pendingCancellation.request_code || pendingCancellation.id} saving={savingCancellation} error={cancellationError} onClose={() => setPendingCancellation(null)} onConfirm={reason => void updateStatus(pendingCancellation.id, "Cancelled", reason)} />}

                <CancellationRequestsPanel type="request" onReviewed={request => {
                    if (request.status !== "Approved") return;
                    setRequests(current => current.map(item => item.id === request.target_id ? { ...item, status: "Cancelled", cancellation_reason: request.review_note || request.reason } : item));
                    setSelectedRequest(current => current?.id === request.target_id ? { ...current, status: "Cancelled", cancellation_reason: request.review_note || request.reason } : current);
                }} />

                <section className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        {/* searchbar */}
                        <div className="relative w-full lg:max-w-sm">
                            <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#94A3B8]" />
                            <input
                                value={searchQuery}
                                onChange={(event) => setSearchQuery(event.target.value)}
                                type="text"
                                placeholder="Search by code, name, unit, facility, or date"
                                className="w-full rounded-xl border border-[#E2E8F0] bg-white py-3 pl-11 pr-4 text-sm text-[#0B1F3A] outline-none transition focus:border-[#00C4A7]"
                            />
                        </div>
                        {/* status filters */}
                        <div className="flex flex-wrap gap-2">
                            {statusFilters.map((filter) => (
                                <button
                                    key={filter.value}
                                    onClick={() => setStatusFilter(filter.value)}
                                    className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${statusFilter === filter.value
                                            ? "bg-[#00C4A7] text-white"
                                            : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                                        }`}
                                >
                                    <Funnel className="w-4 h-4 inline-block mr-1" />
                                    {filter.label}
                                </button>
                            ))}
                        </div>

                    </div>
                    {/* Table area */}
                    <div className="bg-white border border-[#E2E8F0] rounded-2xl shadow-sm overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full border-collapse text-left">
                                <thead>
                                    <tr className="bg-[#E2E8F0]/30 border-b border-[#E2E8F0]">
                                        <th className="px-6 py-4 text-sm font-semibold text-[#0B1F3A]">Request ID</th>
                                        <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Type</th>
                                        <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Resident</th>
                                        <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Unit</th>
                                        <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Priority</th>
                                        <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Status</th>
                                        <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Date</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#F1F5F9]">
                                    {loading ? (
                                        <tr>
                                            <td colSpan={7} className="text-center py-12 text-[#94A3B8] text-sm font-medium">Loading...</td>
                                        </tr>
                                    ) : paginatedRequests.length > 0 ? (
                                        paginatedRequests.map((request) => {
                                            const style = getStatusStyle(request.status)
                                            const statusStyle = statusStyles[(request.status as keyof typeof statusStyles) || 'pending'] || statusStyles.pending;
                                            const currentStatus = normalizeStatus(request.status);
                                            return (
                                                <tr key={request.id} onClick={() => setSelectedRequest(request)} className="hover:bg-[#F8FAFC]/80 transition-colors cursor-pointer">
                                                    <td className="px-6 py-4.5 text-sm font-semibold text-[#0B1F3A]">{request.request_code || request.id}</td>
                                                    <td className="px-6 py-4.5 text-sm font-medium text-[#475569]">{request.request_type}</td>
                                                    <td className="px-6 py-4.5 text-sm font-medium text-[#475569]">{request.resident_name}</td>
                                                    <td className="px-6 py-4.5 text-sm font-semibold text-[#475569]">{request.unit_number}</td>
                                                    <td className="px-6 py-4.5">
                                                        <select
                                                            onClick={(e) => e.stopPropagation()}
                                                            value={normalizePriority(request.priority)}
                                                            onChange={(e) => updatePriority(request.id, e.target.value)}
                                                            className={`inline-flex items-center rounded-md border px-2.5 py-1 text-xs font-bold outline-none cursor-pointer ${priorityStyles[normalizePriority(request.priority) as keyof typeof priorityStyles] || priorityStyles.Medium}`}
                                                        >
                                                            <option value="High">High</option>
                                                            <option value="Medium">Medium</option>
                                                            <option value="Low">Low</option>
                                                        </select>
                                                    </td>
                                                    <td className="px-6 py-4.5">
                                                        <div className="flex items-center gap-2">
                                                            <select
                                                                onClick={(e) => e.stopPropagation()}
                                                                value={currentStatus}
                                                                onChange={(e) => {
                                                                    if (e.target.value === "Cancelled" && normalizeStatus(request.status) !== "Cancelled") { setPendingCancellation(request); setCancellationError(""); }
                                                                    else if (e.target.value !== normalizeStatus(request.status)) void updateStatus(request.id, e.target.value);
                                                                }}
                                                                className="rounded-full border px-3 py-1 text-xs font-bold outline-none cursor-pointer"
                                                                style={{
                                                                    backgroundColor: style.bg,
                                                                    color: style.text,
                                                                    borderColor: style.border,
                                                                }}
                                                            >
                                                                <option value="Approved">Approved</option>
                                                                <option value="Pending">Pending</option>
                                                                <option value="In-Progress">In-Progress</option>
                                                                <option value="Completed">Completed</option>
                                                                <option value="Cancelled">Cancelled</option>
                                                            </select>
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-4.5 text-sm font-medium text-[#64748B]">{new Date(request.created_at || '').toLocaleDateString()}</td>
                                                </tr>
                                            );
                                        })
                                    ) : (
                                        <tr>
                                            <td colSpan={7} className="text-center py-12 text-[#94A3B8] text-sm font-medium">
                                                No matching service requests found.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {filteredRequests.length > 0 && (
                            <div className="flex flex-col gap-3 border-t border-[#E2E8F0] bg-[#F8FAFC] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                                <p className="text-sm text-[#64748B]">
                                    Showing {(safeCurrentPage - 1) * ITEMS_PER_PAGE + 1} to {Math.min(safeCurrentPage * ITEMS_PER_PAGE, filteredRequests.length)} of {filteredRequests.length}
                                </p>

                                <div className="flex flex-wrap items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                                        disabled={safeCurrentPage === 1}
                                        className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-medium text-[#0B1F3A] disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                        Previous
                                    </button>

                                    {Array.from({ length: totalPages }, (_, index) => index + 1).map((page) => (
                                        <button
                                            key={page}
                                            type="button"
                                            onClick={() => setCurrentPage(page)}
                                            className={`h-9 w-9 rounded-lg border text-sm font-semibold ${safeCurrentPage === page ? 'border-[#00C4A7] bg-[#00C4A7] text-white' : 'border-[#E2E8F0] bg-white text-[#0B1F3A]'}`}
                                        >
                                            {page}
                                        </button>
                                    ))}

                                    <button
                                        type="button"
                                        onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
                                        disabled={safeCurrentPage === totalPages}
                                        className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-medium text-[#0B1F3A] disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                        Next
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </section>



            </div>
        </div>
    )
}

export default page
