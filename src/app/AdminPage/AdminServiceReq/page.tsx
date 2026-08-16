"use client";

import React from 'react'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Search, Funnel, Download } from 'lucide-react'
import { Sidebar } from '@/components/sideBar';
import { searchBar as Searchbar } from '@/components/searchBar';

interface ServiceRequest {
    id: string;
    request_code?: string;
    request_type?: string;
    resident_name?: string;
    status: "In-Progress" | "Pending" | "Completed" | "Approved";
    unit_number?: string;
    priority?: "Low" | "Medium" | "High";
    created_at?: string;
    description?: string;
    photos?: string[] | any[];
}

const priorityStyles = {
    High: "bg-red-50 text-red-500 border-red-100",
    Medium: "bg-amber-50 text-amber-500 border-amber-100",
    Low: "bg-slate-100 text-slate-400 border-slate-200",
};

const statusStyles = {
    "in-progress": { bg: "bg-[#E0F2FE]", text: "text-[#0369A1]", dot: "bg-[#0284C7]" },
    pending: { bg: "bg-[#FFFBEB]", text: "text-[#B45309]", dot: "bg-[#D97706]" },
    completed: { bg: "bg-[#E2E8F0]", text: "text-[#334155]", dot: "bg-[#475569]" },
    approved: { bg: "bg-[#00C4A7]", text: "text-white", dot: "bg-white" },
};


const page = () => {

    const [searchQuery, setSearchQuery] = useState('');
    const [requests, setRequests] = useState<ServiceRequest[]>([]);
    const [selectedRequest, setSelectedRequest] = useState<ServiceRequest | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let mounted = true;
        const load = async () => {
            setLoading(true);
            try {
                const res = await fetch('/api/service-requests');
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
    }, []);

    const filteredRequests = Array.isArray(requests) ? requests.filter((request) => (
        Object.values(request).some((value) =>
            String(value || '').toLowerCase().includes(searchQuery.toLowerCase())
        )
    )) : [];

    const updateStatus = async (id: string, newStatus: string) => {
        const prev = requests;
        setRequests((r) => r.map(item => item.id === id ? { ...item, status: newStatus as any } : item));
        try {
            const res = await fetch(`/api/service-requests/${id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: newStatus })
            });
            if (!res.ok) {
                const err = await res.json();
                throw new Error(err?.error || 'Failed to update status');
            }
        } catch (e) {
            console.error(e);
            setRequests(prev);
            alert('Failed to update status');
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
                <div className="flex justify-between items-center">
                    <h1 className="text-4xl font-bold text-[#0B1F3A]">Service Requests</h1>
                    <div className="flex gap-4">
                        <button className="flex items-center gap-2 px-4 py-2 bg-[#00C4A7] text-white rounded-lg hover:bg-[#00A88E] transition-colors">
                            <Funnel className="w-5 h-5" />
                            <span>Filter</span>
                        </button>
                        <button className="flex items-center gap-2 px-4 py-2 bg-[#F3F4F6] text-[#0B1F3A] border border-[#E2E8F0] rounded-lg hover:bg-[#E2E8F0] transition-colors">
                            <Download className="w-5 h-5" />
                            <span>Export</span>
                        </button>
                    </div>
                </div>
                {/* Details modal */}
                {selectedRequest && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setSelectedRequest(null)}>
                        <div className="bg-white rounded-lg max-w-3xl w-full p-6" onClick={(e) => e.stopPropagation()}>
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
                                </div>
                                <div>
                                    <p className="text-sm text-gray-600"><strong>Submitted:</strong> {new Date(selectedRequest.created_at || '').toLocaleString()}</p>
                                </div>
                            </div>

                            <div className="mt-4">
                                <h3 className="font-semibold text-black">Description</h3>
                                <p className="text-sm text-gray-700 mt-1">{selectedRequest.description || 'No description provided.'}</p>
                            </div>

                            {selectedRequest.photos && selectedRequest.photos.length > 0 && (
                                <div className="mt-4">
                                    <h3 className="font-semibold">Photos</h3>
                                    <div className="mt-2 grid grid-cols-3 gap-2">
                                        {selectedRequest.photos.map((p: any, i: number) => (
                                            <img key={i} src={typeof p === 'string' ? p : (p.url || p.path || '')} alt={`photo-${i}`} className="w-full h-28 object-cover rounded-md border" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }} />
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                )}
                {/* searchbar */}
                <div className="flex justify-between items-center [&>div]:max-w-full">
                    <Searchbar placeholder="Search Service Requests..." value={searchQuery} onChange={setSearchQuery} />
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
                                ) : filteredRequests.length > 0 ? (
                                    filteredRequests.map((request) => {
                                        const style = getStatusStyle(request.status)
                                        const statusStyle = statusStyles[(request.status as keyof typeof statusStyles) || 'pending'] || statusStyles.pending;
                                        return (
                                            <tr key={request.id} onClick={() => setSelectedRequest(request)} className="hover:bg-[#F8FAFC]/80 transition-colors cursor-pointer">
                                                <td className="px-6 py-4.5 text-sm font-semibold text-[#0B1F3A]">{request.request_code || request.id}</td>
                                                <td className="px-6 py-4.5 text-sm font-medium text-[#475569]">{request.request_type}</td>
                                                <td className="px-6 py-4.5 text-sm font-medium text-[#475569]">{request.resident_name}</td>
                                                <td className="px-6 py-4.5 text-sm font-semibold text-[#475569]">{request.unit_number}</td>
                                                <td className="px-6 py-4.5">
                                                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-bold border ${priorityStyles[request.priority || 'Medium']}`}>
                                                        {request.priority || 'Medium'}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4.5">
                                                    <div className="flex items-center gap-2">
                                                        <select
                                                            onClick={(e) => e.stopPropagation()}
                                                            value={request.status}
                                                            onChange={(e) => updateStatus(request.id, e.target.value)}
                                                            className="rounded-full border px-3 py-1 text-xs font-bold outline-none cursor-pointer"
                                                            style={{
                                                                backgroundColor: style.bg,
                                                                color: style.text,
                                                                borderColor: style.border,
                                                            }}
                                                        >
                                                            <option value="Pending">Pending</option>
                                                            <option value="In-Progress">In-Progress</option>
                                                            <option value="Completed">Completed</option>
                                                            <option value="Approved">Approved</option>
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
                </div>
            </div>
        </div>
    )
}

export default page