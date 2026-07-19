"use client";

import React from 'react'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Search, Funnel, Download, UserPlus, Lock, X, Shield, Smartphone, User } from 'lucide-react'
import { Sidebar } from '@/components/sideBar';
import { searchBar as Searchbar } from '@/components/searchBar';
import { InfoCard } from '@/components/infoCard';

interface ServiceRequest {
    Resident: string;
    Unit: string;
    Email: string;
    Phone: string;
    Role: string;
    Date: string;
    RegisteredPlate: string;
    status: "Active" | "Inactive"

}

const initialRequests: ServiceRequest[] = [
    { Resident: "Juan Dela Cruz", Unit: "5B", Email: "juan.dela.cruz@example.com", Phone: "123-456-7890", Role: "Resident", Date: "2026-05-16", RegisteredPlate: "ABC-123", status: "Active" },
    { Resident: "Maria Santos", Unit: "3A", Email: "maria.santos@example.com", Phone: "098-765-4321", Role: "Resident", Date: "2026-05-17", RegisteredPlate: "XYZ-789", status: "Inactive"},
    { Resident: "Pedro Reyes", Unit: "7C", Email: "pedro.reyes@example.com", Phone: "555-555-5555", Role: "Resident", Date: "2026-05-18", RegisteredPlate: "DEF-456", status: "Active" }
]

const priorityStyles = {
    High: "bg-red-50 text-red-500 border-red-100",
    Medium: "bg-amber-50 text-amber-500 border-amber-100",
    Low: "bg-slate-100 text-slate-400 border-slate-200",
};

const statusStyles = {
    Active: { bg: "bg-[#C0E9E7]", text: "text-[#39B24B]", dot: "bg-[#39B24B]" },
    Inactive: { bg: "bg-[#F3F4F6]", text: "text-[#64748B]", dot: "bg-[#94A3B8]" },
};

const page = () => {

    const [searchQuery, setSearchQuery] = useState('');
    const [isModalOpen, setIsModalOpen] = useState(false);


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
                    <h1 className="text-4xl font-bold text-[#0B1F3A]">User Management</h1>
                    <div className="flex gap-4">
                        <button className="flex items-center gap-2 px-4 py-2 bg-[#00C4A7] text-white rounded-lg hover:bg-[#00A88E] transition-colors">
                            <Funnel className="w-5 h-5" />
                            <span>Filter</span>
                        </button>
                        <button className="flex items-center gap-2 px-4 py-2 bg-[#F3F4F6] text-[#0B1F3A] border border-[#E2E8F0] rounded-lg hover:bg-[#E2E8F0] transition-colors" onClick={() => setIsModalOpen(true)}>
                            <UserPlus className="w-5 h-5" />
                            <span>Add user</span>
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
                                <tr className="bg-[#E2E8F0]/30 border-b border-[#E2E8F0]  text-center">
                                    <th className="px-6 py-4 text-sm font-semibold text-[#0B1F3A]">Name</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Unit</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Email</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Phone</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Role</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Date of Sign In</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Registered Plate</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F1F5F9]">
                                {filteredRequests.length > 0 ? (
                                    filteredRequests.map((request) => {
                                        const statusStyle = statusStyles[request.status];

                                        return (
                                            <tr key={request.Resident} className="hover:bg-[#F8FAFC]/80 transition-colors text-center">
                                                <td className="px-6 py-4.5 text-sm font-semibold text-[#0B1F3A]">{request.Resident}</td>
                                                <td className="px-6 py-4.5 text-sm font-medium text-[#475569]">{request.Unit}</td>
                                                <td className="px-6 py-4.5 text-sm font-medium text-[#475569]">{request.Email}</td>
                                                <td className="px-6 py-4.5 text-sm font-medium text-[#475569]">{request.Phone}</td>
                                                <td className="px-6 py-4.5 text-sm font-medium text-[#475569]">{request.Role}</td>
                                                <td className="px-6 py-4.5 text-sm font-medium text-[#475569]">{request.Date}</td>
                                                <td className="px-6 py-4.5 text-sm font-medium text-[#475569]">{request.RegisteredPlate}</td>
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
                                        <td colSpan={8} className="text-center py-12 text-[#94A3B8] text-sm font-medium">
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
                            <InfoCard className="bg-[#F3F4F6] border border-[#E2E8F0] shadow-sm [&_p:first-of-type]:text-lg [&_p:first-of-type]:text-[#0B1F3A]" title="Total Resident" value={3} />
                            <InfoCard className="bg-[#F3F4F6] border border-[#E2E8F0] shadow-sm [&_p:first-of-type]:text-lg [&_p:first-of-type]:text-[#0B1F3A]" title="Active Account" value={2} />
                            <InfoCard className="bg-[#F3F4F6] border border-[#E2E8F0] shadow-sm [&_p:first-of-type]:text-lg [&_p:first-of-type]:text-[#0B1F3A]" title="New Account This Month" value={1}/>
                            <InfoCard className="bg-[#F3F4F6] border border-[#E2E8F0] shadow-sm [&_p:first-of-type]:text-lg [&_p:first-of-type]:text-[#0B1F3A]" title="Registered Vehicles" value={2} />
                        </div>
            </div>
            {/* ── EMPLOYEE ACCOUNT MODAL MODULE ── */}
            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B1F3A]/40 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl overflow-hidden border border-slate-100 animate-in zoom-in-95 duration-200">
                        
                        {/* Header Box Component */}
                        <div className="bg-[#00C4A7] px-6 py-4 flex items-center justify-between">
                            <h2 className="text-white text-lg font-bold font-display tracking-wide">Employee account</h2>
                            <button 
                                onClick={() => setIsModalOpen(false)}
                                className="text-white/80 hover:text-white hover:bg-white/10 p-1.5 rounded-lg transition-colors"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Modal Fields Form Container */}
                        <div className="p-6 space-y-6">
                            
                            {/* Profile Grid Setup (Image Block + Basic Context Inputs) */}
                            <div className="flex flex-col sm:flex-row gap-6 items-start pb-4 border-b border-slate-100">
                                <div className="w-24 h-24 bg-slate-100 rounded-2xl flex flex-col items-center justify-center border-2 border-dashed border-slate-200 text-slate-400 group hover:border-[#00C4A7] hover:bg-slate-50 transition-colors cursor-pointer">
                                    <User className="w-8 h-8 opacity-60 group-hover:text-[#00C4A7]" />
                                    <span className="text-[10px] font-semibold mt-1">Upload Photo</span>
                                </div>

                                <div className="flex-1 w-full space-y-3">
                                    <div className="grid grid-cols-3 items-center gap-2">
                                        <label className="text-sm font-semibold text-[#0B1F3A]">Name:</label>
                                        <input type="text" placeholder="Jane Dela Cruz" className="col-span-2 px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#00C4A7] focus:bg-white transition-all text-slate-800" />
                                    </div>
                                    <div className="grid grid-cols-3 items-center gap-2">
                                        <label className="text-sm font-semibold text-[#0B1F3A]">Role:</label>
                                        <input type="text" placeholder="Resident" className="col-span-2 px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#00C4A7] focus:bg-white transition-all text-slate-800" />
                                    </div>
                                    <div className="grid grid-cols-3 items-start gap-2 pt-1">
                                        <label className="text-sm font-semibold text-[#0B1F3A] mt-0.5">Access:</label>
                                        <div className="col-span-2 flex flex-wrap gap-4 text-xs font-medium text-slate-600">
                                            <label className="flex items-center gap-2 cursor-pointer select-none">
                                                <input type="checkbox" className="rounded text-[#00C4A7] focus:ring-[#00C4A7] w-4 h-4 border-slate-300" />
                                                <span>Dashboard</span>
                                            </label>
                                            <label className="flex items-center gap-2 cursor-pointer select-none">
                                                <input type="checkbox" defaultChecked className="rounded text-[#00C4A7] focus:ring-[#00C4A7] w-4 h-4 border-slate-300" />
                                                <span>Residents app</span>
                                            </label>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Split Grid for Credentials Block and Mobile Assignment Block */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                
                                {/* Left Side Box: Security Credentials */}
                                <div className="space-y-4">
                                    <div className="flex items-center gap-2 text-[#0B1F3A] font-bold text-sm border-b border-slate-100 pb-1.5">
                                        <Lock className="w-4 h-4 text-[#00C4A7]" />
                                        <h3>Login credentials</h3>
                                    </div>
                                    <div className="space-y-3">
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-500 mb-1">Username</label>
                                            <input type="text" placeholder="JaneDC13" className="w-full px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#00C4A7] focus:bg-white transition-all" />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-500 mb-1">Password</label>
                                            <input type="text" placeholder="N4q!vB7x$Gp2" className="w-full px-3 py-1.5 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#00C4A7] focus:bg-white transition-all" />
                                        </div>
                                        <button className="px-4 py-1.5 bg-[#0B1F3A] text-white text-xs font-bold tracking-wide rounded-md hover:bg-opacity-90 transition-all shadow-sm">
                                            Reset
                                        </button>
                                    </div>
                                </div>

                                {/* Right Side Box: Mobile Number Setup */}
                                <div className="space-y-4">
                                    <div className="flex items-center gap-2 text-[#0B1F3A] font-bold text-sm border-b border-slate-100 pb-1.5">
                                        <Smartphone className="w-4 h-4 text-[#00C4A7]" />
                                        <h3>Mobile Number</h3>
                                    </div>
                                    <div className="space-y-3">
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-500 mb-1">Assigned Number</label>
                                            <input type="text" placeholder="091213456789" className="w-full px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#00C4A7] focus:bg-white transition-all font-mono" />
                                        </div>
                                        <div className="pt-7">
                                            <button className="px-5 py-1.5 bg-[#0B1F3A] text-white text-xs font-bold tracking-wide rounded-md hover:bg-opacity-90 transition-all shadow-sm">
                                                Send
                                            </button>
                                        </div>
                                    </div>
                                </div>

                            </div>
                        </div>

                    </div>
                </div>
            )}
        </div>
    )
}

export default page