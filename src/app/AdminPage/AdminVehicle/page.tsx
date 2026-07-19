"use client";

import React from 'react'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import  Link  from 'next/link'
import { Search, Funnel, Download, Radio } from 'lucide-react'
import { Sidebar } from '@/components/sideBar';
import { searchBar as Searchbar } from '@/components/searchBar';
import { StaticImageData } from 'next/image';
import carSnapshot from '../../../../public/NVUnityLogo.png';

interface ServiceRequest {
    Snapshot: StaticImageData
    plateNumber: string
    vehicleType: "Sedan" | "SUV" | "Motorcycle"
    Timestamp: string;
    Direction: "Entry" | "Exit"
    CameraId: string;
    Resident: string;

}

const initialRequests: ServiceRequest[] = [
    { Snapshot: carSnapshot, plateNumber: "abc 123", vehicleType: "Sedan", Timestamp: "2026-05-16 14:32:15", Direction: "Entry", CameraId: "Gate 1", Resident: "Juan Dela Cruz" },
    { Snapshot: carSnapshot, plateNumber: "efg 456", vehicleType: "SUV", Timestamp: "2026-05-16 14:32:15", Direction: "Exit", CameraId: "Gate 1", Resident: "Juan Dela Cruz" },
    { Snapshot: carSnapshot, plateNumber: " hij 789", vehicleType: "Motorcycle", Timestamp: "2026-05-16 14:32:15", Direction: "Entry", CameraId: "Gate 2", Resident: "Visitor" },

]

const statusStyles = {
    "Entry": { bg: "bg-[#E0F2FE]", text: "text-[#0369A1]", dot: "bg-[#0284C7]" },
    "Exit": { bg: "bg-[#FFFBEB]", text: "text-[#B45309]", dot: "bg-[#D97706]" },
};

const page = () => {

    const [searchQuery, setSearchQuery] = useState('');
    const filteredRequests = initialRequests.filter((request) => (
        Object.values(request).some((value) =>
            value.toString().toLowerCase().includes(searchQuery.toLowerCase())
        )
    ))

    return (
        <div className="flex bg-white  min-h-screen">
            <Sidebar />
            <div className="p-10 flex-1 space-y-8">
                {/* Header Part */}
                <div className="flex justify-between items-center">
                    <div className="space-y-1">
                        <h1 className="text-4xl font-bold text-[#0B1F3A]">Vehicle Monitoring (ANPR)</h1>
                        <p className="text-sm text-[#64748B] pl-1">Real-time automatic number plate recognition logs</p>
                    </div>  
                    <div className="flex gap-4">
                        <Link href="/AdminPage/AdminVehicle/VehicleLive">
                            <button className="cursor-pointer flex items-center gap-2 px-4 py-2 bg-[#00C4A7] text-white rounded-lg hover:bg-[#00A88E] transition-colors" >
                                <Radio className="w-5 h-5" />
                                <span>Live</span>
                            </button>
                        </Link>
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
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Snapshot</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Plate  Number</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Vehicle Type</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Timestamp</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Direction</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Camera ID</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Resident/Visitor</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F1F5F9]">
                                {filteredRequests.length > 0 ? (
                                    filteredRequests.map((request) => {
                                        const statusStyle = statusStyles[request.Direction];

                                        return (
                                            <tr key={`${request.plateNumber}-${request.Timestamp}-${request.CameraId}`} className="hover:bg-[#F8FAFC]/80 transition-colors">
                                                <td className="px-6 py-4.5 text-sm font-semibold text-[#0B1F3A]">
                                                    <img src={request.Snapshot.src} alt="Snapshot" className="w-16 h-16 object-cover rounded-lg" />
                                                </td>
                                                <td className="px-6 py-4.5 text-sm font-medium text-[#475569]">{request.plateNumber}</td>
                                                <td className="px-6 py-4.5 text-sm font-medium text-[#475569]">{request.vehicleType}</td>
                                                <td className="px-6 py-4.5 text-sm font-semibold text-[#475569]">{request.Timestamp}</td>
                                                <td className="px-6 py-4.5">
                                                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-bold border ${statusStyle.bg} ${statusStyle.text}`}>
                                                        {request.Direction}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4.5 text-sm font-medium text-[#475569]">
                                                    {request.CameraId}
                                                </td>
                                                <td className="px-6 py-4.5 text-sm font-medium text-[#64748B]">{request.Resident}</td>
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