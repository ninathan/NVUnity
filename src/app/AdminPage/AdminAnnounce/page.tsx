"use client";

import React from "react";
import { Plus, Edit, Trash2 } from "lucide-react";
import { Sidebar } from "@/components/sideBar";

export default function AnnouncementsView() {
    const announcements = [
        {
            id: "ANN-2026-005",
            title: "HOA General Assembly - May 25, 2026",
            content: "Mandatory attendance for all homeowners. Topics include budget review, security improvements, and new facility policies.",
            type: "important",
            status: "published",
            date: "2026-05-10",
            author: "Admin",
        },
        {
            id: "ANN-2026-004",
            title: "Swimming Pool Maintenance Schedule",
            content: "Pool will be closed on May 20 from 8:00 AM to 12:00 PM for scheduled maintenance and cleaning.",
            type: "maintenance",
            status: "published",
            date: "2026-05-08",
            author: "Admin",
        },
        {
            id: "ANN-2026-003",
            title: "Monthly Dues Payment Reminder",
            content: "Payment deadline is May 30, 2026. Please settle your dues on time to avoid penalties.",
            type: "reminder",
            status: "published",
            date: "2026-05-05",
            author: "Admin",
        },
        {
            id: "ANN-2026-002",
            title: "Community Cleanup Drive - May 22",
            content: "Join us this Saturday at 7:00 AM for our monthly community cleanup. Let's keep our neighborhood beautiful!",
            type: "event",
            status: "draft",
            date: "2026-05-15",
            author: "Admin",
        },
    ];

    return (
        <div className="flex min-h-screen bg-white">
            {/* Sidebar locked on the left */}
            <Sidebar />

            {/* Main content area wrapped to stack elements vertically */}
            <div className="flex-1 p-8 space-y-6 overflow-y-auto">
                {/* Header */}
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-3xl font-bold font-display tracking-tight text-[#0B1F3A]">
                            Announcements Management
                        </h1>
                        <p className="text-[#64748B] text-sm mt-1">
                            Create, edit, and broadcast notices to residents.
                        </p>
                    </div>
                    <button className="flex items-center gap-2 px-4 py-2 bg-[#0B1F3A] text-[#FFFF] hover:opacity-90 transition-opacity rounded-lg text-sm font-medium shadow-sm cursor-pointer">
                        <Plus className="w-4 h-4" />
                        New Announcement
                    </button>
                </div>

                {/* Announcements List */}
                <div className="space-y-4">
                    {announcements.map((announcement) => (
                        <div key={announcement.id} className="bg-card border border-border rounded-xl p-6 shadow-sm">
                            <div className="flex items-start justify-between gap-4">
                                <div className="flex-1">
                                    <div className="flex flex-wrap items-center gap-2 mb-2">
                                        <h3 className="text-xl font-bold font-display text-[#0B1F3A]">
                                            {announcement.title}
                                        </h3>
                                        <span
                                            className={`px-2 py-0.5 rounded text-xs font-semibold uppercase tracking-wider ${
                                                announcement.type === "important"
                                                    ? "bg-[#f2cbcb] text-[#b71c1c]"
                                                    : announcement.type === "maintenance"
                                                    ? "bg-[#ecc786] text-[#92400e]"
                                                    : announcement.type === "event"
                                                    ? "bg-[#4f46e5] text-[#c7d2fe]"
                                                    : "bg-[#E2E8F0] text-[#475569]"
                                            }`}
                                        >
                                            {announcement.type}
                                        </span>
                                        <span
                                            className={`px-2 py-0.5 rounded text-xs font-semibold uppercase tracking-wider ${
                                                announcement.status === "published"
                                                    ? "bg-emerald-500/10 text-emerald-600"
                                                    : "bg-[#E2E8F0] text-[#475569]"
                                            }`}
                                        >
                                            {announcement.status}
                                        </span>
                                    </div>
                                    <p className="text-[#64748B] mb-4 text-sm leading-relaxed">
                                        {announcement.content}
                                    </p>
                                    <div className="flex items-center gap-3 text-xs text-[#64748B]">
                                        <span className="font-mono bg-[#E2E8F0] text-[#475569] px-1.5 py-0.5 rounded">
                                            {announcement.id}
                                        </span>
                                        <span>•</span>
                                        <span>By {announcement.author}</span>
                                        <span>•</span>
                                        <span>{announcement.date}</span>
                                    </div>
                                </div>
                                
                                {/* Action Buttons */}
                                <div className="flex gap-1">
                                    <button className="p-2 hover:bg-muted text-[#64748B] hover:text-foreground rounded-lg transition-colors">
                                        <Edit className="w-4 h-4" />
                                    </button>
                                    <button className="p-2 hover:bg-destructive/10 text-[#b71c1c] hover:text-destructive rounded-lg transition-colors">
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}