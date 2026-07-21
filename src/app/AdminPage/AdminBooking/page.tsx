"use client";

import React from 'react'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Search, Funnel, Download } from 'lucide-react'
import { Sidebar } from '@/components/sideBar';
import { searchBar as Searchbar } from '@/components/searchBar';
import { InfoCard } from '@/components/infoCard';

interface ServiceRequest {
    id: string;
    FacilityName: string;
    Reservee: string;
    Unit: string;
    Date: string;
    time: string;
    status: "in-progress" | "pending" | "completed" | "approved"

}

const initialRequests: ServiceRequest[] = [
    { id: "FB-001", FacilityName: "Basketball Court", Reservee: "Juan Dela Cruz", Unit: "5B", Date: "2026-05-16", time: "10:00 AM", status: "in-progress" },
    { id: "FB-002", FacilityName: "Event Hall 1", Reservee: "Maria Santos", Unit: "3A", Date: "2026-05-15", time: "2:00 PM", status: "pending" },
    { id: "FB-003", FacilityName: "Event Hall 2", Reservee: "Pedro Reyes", Unit: "7C", Date: "2026-05-14", time: "9:00 AM", status: "completed" }
]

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
                    <h1 className="text-4xl font-bold text-[#0B1F3A]">Facility Bookings</h1>
                    <div className="flex gap-4">
                        <button className="flex items-center gap-2 px-4 py-2 bg-[#00C4A7] text-white rounded-lg hover:bg-[#00A88E] transition-colors">
                            <Funnel className="w-5 h-5" />
                            <span>Filter</span>
                        </button>
                        {/* <button className="flex items-center gap-2 px-4 py-2 bg-[#F3F4F6] text-[#0B1F3A] border border-[#E2E8F0] rounded-lg hover:bg-[#E2E8F0] transition-colors">
                            <Download className="w-5 h-5" />
                            <span>Export</span>
                        </button> */}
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
                                    <th className="px-6 py-4 text-sm font-semibold text-[#0B1F3A]">Request ID</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Facility</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Reservee</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Unit</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Date</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Time Slot</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F1F5F9]">
                                {filteredRequests.length > 0 ? (
                                    filteredRequests.map((request) => {
                                        const statusStyle = statusStyles[request.status];

                                        return (
                                            <tr key={request.id} className="hover:bg-[#F8FAFC]/80 transition-colors">
                                                <td className="px-6 py-4.5 text-sm font-semibold text-[#0B1F3A]">{request.id}</td>
                                                <td className="px-6 py-4.5 text-sm font-medium text-[#475569]">{request.FacilityName}</td>
                                                <td className="px-6 py-4.5 text-sm font-medium text-[#475569]">{request.Reservee}</td>
                                                <td className="px-6 py-4.5 text-sm font-semibold text-[#475569]">{request.Unit}</td>
                                                <td className="px-6 py-4.5 text-sm font-medium text-[#475569]">
                                                    {request.Date}
                                                    {/* <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-bold border ${priorityStyles[request.priority]}`}>
                                                        {request.priority}
                                                    </span> */}
                                                </td>
                                                <td className="px-6 py-4.5 text-sm font-medium text-[#475569]">
                                                    {request.time}
                                                </td>
                                                <td className="px-6 py-4.5 text-sm font-medium text-[#64748B]">
                                                    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold min-w-[96px] justify-center select-none ${statusStyle.bg} ${statusStyle.text}`}>
                                                        <span className={`w-1.5 h-1.5 rounded-full ${statusStyle.dot}`} />
                                                        <span className="capitalize">{request.status}</span>
                                                    </span>
                                                </td>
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
                {/* Cards */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                            <InfoCard className="bg-[#F3F4F6] border border-[#E2E8F0] shadow-sm [&_p:first-of-type]:text-lg [&_p:first-of-type]:text-[#0B1F3A]" title="This Week" value={9} subtext="Total number of facility bookings" />
                            <InfoCard className="bg-[#F3F4F6] border border-[#E2E8F0] shadow-sm [&_p:first-of-type]:text-lg [&_p:first-of-type]:text-[#0B1F3A]" title="Most Popular" value={"Basketball Court"} subtext="Total number of facility bookings" />
                            <InfoCard className="bg-[#F3F4F6] border border-[#E2E8F0] shadow-sm [&_p:first-of-type]:text-lg [&_p:first-of-type]:text-[#0B1F3A]" title="Pending Approval" value={1} subtext="Total number of facility bookings" />
                        </div>
            </div>
        </div>
    )
}

export default page