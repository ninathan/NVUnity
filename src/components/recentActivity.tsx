"use client";

import React from "react";

interface ActivityItem {
    id: number;
    title: string;
    description: string;
    time: string;
    status: "pending" | "approved" | "in-progress" | "completed";
}

const activities: ActivityItem[] = [
    {
        id: 1,
        title: "New service request",
        description: "Plumbing - Unit 5B",
        time: "5 min ago",
        status: "pending",
    },
    {
        id: 2,
        title: "Facility booking approved",
        description: "Basketball Court - May 18",
        time: "12 min ago",
        status: "approved",
    },
    {
        id: 3,
        title: "Incident report filed",
        description: "Noise complaint - Block 3",
        time: "28 min ago",
        status: "in-progress",
    },
    {
        id: 4,
        title: "Vehicle logged",
        description: "ABC 1234 - Entry Gate",
        time: "1 hour ago",
        status: "completed",
    },
];

// Dynamic map to style status badges accurately based on status state
const statusStyles = {
    pending: {
        bg: "bg-[#FFFBEB]",
        text: "text-[#B45309]",
        dot: "bg-[#D97706]",
    },
    approved: {
        bg: "bg-[#00C4A7]",
        text: "text-white",
        dot: "bg-white",
    },
    "in-progress": {
        bg: "bg-[#E0F2FE]",
        text: "text-[#0369A1]",
        dot: "bg-[#0284C7]",
    },
    completed: {
        bg: "bg-[#E2E8F0]",
        text: "text-[#334155]",
        dot: "bg-[#475569]",
    },
};

export const RecentActivity = () => {
    return (
        <div className="bg-white border border-[#E2E8F0] p-6 rounded-2xl shadow-sm w-full">
            <h3 className="text-xl font-bold text-[#0B1F3A] mb-5 font-display">
                Recent Activity
            </h3>

            <div className="space-y-3">
                {activities.map((item) => {
                    const style = statusStyles[item.status];

                    return (
                        <div
                            key={item.id}
                            className="flex flex-col sm:flex-row sm:items-center justify-between p-4 bg-[#F8FAFC] border border-[#F1F5F9] rounded-xl transition-all hover:bg-[#F1F5F9]/60 gap-3"
                        >
                            {/* Left Side: Activity Content Text */}
                            <div>
                                <h4 className="font-semibold text-sm text-[#0B1F3A] tracking-tight">
                                    {item.title}
                                </h4>
                                <p className="text-xs text-[#94A3B8] font-medium mt-0.5">
                                    {item.description}
                                </p>
                            </div>

                            {/* Right Side: Timing Info & Action Badges */}
                            <div className="flex items-center justify-between sm:justify-end gap-6">
                                <span className="text-xs text-[#94A3B8] font-medium">
                                    {item.time}
                                </span>

                                {/* Pill Status Badge Container */}
                                <div
                                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold select-none min-w-[96px] justify-center ${style.bg} ${style.text}`}
                                >
                                    <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
                                    <span className="capitalize">{item.status}</span>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};