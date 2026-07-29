"use client";

import React from 'react'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Search, Funnel, Download } from 'lucide-react'
import { Sidebar } from '@/components/sideBar';
import { searchBar as Searchbar } from '@/components/searchBar';

interface ServiceRequest {
    id: string;
    type: string;
    ReportedBy: string;
    status: "in-progress" | "pending" | "completed" | "approved"
    unit: string;
    priority: "Low" | "Medium" | "High";
    date: string;

}

const initialRequests: ServiceRequest[] = [
    { id: "INC-001", type: "Noise Complaint", ReportedBy: "Juan Dela Cruz", unit: "5B", priority: "High", status: "in-progress", date: "2026-05-16" },
    { id: "INC-002", type: "Security Concern", ReportedBy: "Maria Santos", unit: "3A", priority: "Medium", status: "pending", date: "2026-05-15" },
    { id: "INC-003", type: "Property Damage", ReportedBy: "Pedro Reyes", unit: "7C", priority: "Low", status: "completed", date: "2026-05-14" },
    { id: "INC-004", type: "Safety Issue", ReportedBy: "Ana Garcia", unit: "2D", priority: "Medium", status: "approved", date: "2026-05-14" },
]

const priorityStyles = {
    High: "bg-red-50 text-red-500 border-red-100",
    Medium: "bg-amber-50 text-amber-500 border-amber-100",
    Low: "bg-slate-100 text-slate-400 border-slate-200",
};

const statusStyles = {
    "In-Progress": { bg: "bg-[#E0F2FE]", text: "text-[#0369A1]", dot: "bg-[#0284C7]" },
    "Pending": { bg: "bg-[#FFFBEB]", text: "text-[#B45309]", dot: "bg-[#D97706]" },
    "Completed": { bg: "bg-[#E2E8F0]", text: "text-[#334155]", dot: "bg-[#475569]" },
    "Approved": { bg: "bg-[#00C4A7]", text: "text-white", dot: "bg-white" },
};

const page = () => {

    const [searchQuery, setSearchQuery] = useState('');
    const filteredRequests = initialRequests.filter((request) => (
        Object.values(request).some((value) =>
            value.toLowerCase().includes(searchQuery.toLowerCase())
        )
    ))

    return (
        <div className="flex bg-white  min-h-screen">
            <Sidebar />
            <div className="p-10 flex-1 space-y-8">
                {/* Header Part */}
                <div className="flex justify-between items-center">
                    <h1 className="text-4xl font-bold text-[#0B1F3A]">Incident Reports</h1>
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
                                    <th className="px-6 py-4 text-sm font-semibold text-[#0B1F3A]">Incident ID</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Type</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Severity</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Location</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Reported By</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Status</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Date</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F1F5F9]">
                                {filteredRequests.length > 0 ? (
                                    filteredRequests.map((request) => {
                                        const statusStyle = statusStyles[request.status];

                                        return (
                                            <tr key={request.id} className="hover:bg-[#F8FAFC]/80 transition-colors">
                                                <td className="px-6 py-4.5 text-sm font-semibold text-[#0B1F3A]">{request.id}</td>
                                                <td className="px-6 py-4.5 text-sm font-medium text-[#475569]">{request.type}</td>
                                                <td className="px-6 py-4.5 text-sm font-medium text-[#475569]">
                                                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-bold border ${priorityStyles[request.priority]}`}>
                                                        {request.priority}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4.5 text-sm font-semibold text-[#475569]">{request.unit}</td>
                                                <td className="px-6 py-4.5 text-sm font-medium text-[#475569]">{request.ReportedBy}</td>
                                                <td className="px-6 py-4.5">
                                                    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold min-w-[96px] justify-center select-none ${statusStyle.bg} ${statusStyle.text}`}>
                                                        <span className={`w-1.5 h-1.5 rounded-full ${statusStyle.dot}`} />
                                                        <span className="capitalize">{request.status}</span>
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4.5 text-sm font-medium text-[#64748B]">{request.date}</td>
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