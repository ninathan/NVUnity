"use client";

import React, { useEffect, useState } from "react";

interface ActivityItem {
    id: string;
    title: string;
    description: string;
    time: string;
    status: "pending" | "approved" | "in-progress" | "completed";
    createdAt: string;
}

function formatRelativeTime(value: string) {
    const timestamp = new Date(value).getTime();
    if (Number.isNaN(timestamp)) return "Unknown time";

    const elapsedSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
    if (elapsedSeconds < 60) return "Just now";

    const elapsedMinutes = Math.floor(elapsedSeconds / 60);
    if (elapsedMinutes < 60) return `${elapsedMinutes} min ago`;

    const elapsedHours = Math.floor(elapsedMinutes / 60);
    if (elapsedHours < 24) return `${elapsedHours} hr${elapsedHours === 1 ? "" : "s"} ago`;

    const elapsedDays = Math.floor(elapsedHours / 24);
    return `${elapsedDays} day${elapsedDays === 1 ? "" : "s"} ago`;
}

function normalizeStatus(value: unknown): ActivityItem["status"] {
    const status = String(value ?? "").trim().toLowerCase();
    if (status === "approved" || status === "confirmed") return "approved";
    if (status === "in progress" || status === "in-progress") return "in-progress";
    if (status === "completed" || status === "cancelled") return "completed";
    return "pending";
}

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
    const [activities, setActivities] = useState<ActivityItem[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let isMounted = true;

        const loadActivities = async () => {
            try {
                const responses = await Promise.all([
                    fetch("/api/service-requests", { cache: "no-store" }),
                    fetch("/api/reservations", { cache: "no-store" }),
                    fetch("/api/incident-reports", { cache: "no-store" }),
                    fetch("/api/vehicle-monitoring", { cache: "no-store" }),
                ]);

                const [servicePayload, reservationPayload, incidentPayload, vehiclePayload] = await Promise.all(
                    responses.map((response) => response.json().catch(() => ({}))),
                );

                const serviceRequests = Array.isArray(servicePayload)
                    ? servicePayload
                    : Array.isArray(servicePayload?.data)
                        ? servicePayload.data
                        : [];
                const reservations = Array.isArray(reservationPayload?.reservations) ? reservationPayload.reservations : [];
                const incidents = Array.isArray(incidentPayload?.incidents) ? incidentPayload.incidents : [];
                const vehicleLogs = Array.isArray(vehiclePayload?.logs) ? vehiclePayload.logs : [];

                const nextActivities: ActivityItem[] = [
                    ...serviceRequests.map((request: any) => ({
                        id: `service-${request.id}`,
                        title: "Service request",
                        description: [request.request_type, request.unit_number ? `Unit ${request.unit_number}` : request.request_code]
                            .filter(Boolean)
                            .join(" - ") || "Service request submitted",
                        time: formatRelativeTime(request.created_at),
                        status: normalizeStatus(request.status),
                        createdAt: request.created_at,
                    })),
                    ...reservations.map((reservation: any) => ({
                        id: `reservation-${reservation.id}`,
                        title: "Facility reservation",
                        description: [reservation.facility_name, reservation.reservation_date].filter(Boolean).join(" - ") || "Facility reservation submitted",
                        time: formatRelativeTime(reservation.created_at),
                        status: normalizeStatus(reservation.status),
                        createdAt: reservation.created_at,
                    })),
                    ...incidents.map((incident: any) => ({
                        id: `incident-${incident.id}`,
                        title: "Incident report",
                        description: [incident.incident_type, incident.location].filter(Boolean).join(" - ") || "Incident report filed",
                        time: formatRelativeTime(incident.created_at),
                        status: normalizeStatus(incident.status),
                        createdAt: incident.created_at,
                    })),
                    ...vehicleLogs.map((log: any) => ({
                        id: `vehicle-${log.id}`,
                        title: "Vehicle logged",
                        description: [log.plate_number, log.camera_name].filter(Boolean).join(" - ") || "Vehicle detection recorded",
                        time: formatRelativeTime(log.detected_at),
                        status: "completed" as const,
                        createdAt: log.detected_at,
                    })),
                ];

                nextActivities.sort((first, second) =>
                    new Date(second.createdAt).getTime() - new Date(first.createdAt).getTime(),
                );

                if (isMounted) setActivities(nextActivities.slice(0, 4));
            } catch (error) {
                console.error("Failed loading recent activity", error);
                if (isMounted) setActivities([]);
            } finally {
                if (isMounted) setLoading(false);
            }
        };

        void loadActivities();
        const interval = window.setInterval(() => void loadActivities(), 15000);

        return () => {
            isMounted = false;
            window.clearInterval(interval);
        };
    }, []);

    return (
        <div className="bg-white border border-[#E2E8F0] p-6 rounded-2xl shadow-sm w-full">
            <h3 className="text-xl font-bold text-[#0B1F3A] mb-5 font-display">
                Recent Activity
            </h3>

            <div className="space-y-3">
                {loading ? <div className="h-24 animate-pulse rounded-xl bg-[#F8FAFC]" /> : null}
                {!loading && activities.length === 0 ? (
                    <p className="rounded-xl bg-[#F8FAFC] p-4 text-sm text-[#94A3B8]">No recent activity.</p>
                ) : null}
                {!loading && activities.map((item) => {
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
                                {/* <div
                                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold select-none min-w-24 justify-center ${style.bg} ${style.text}`}
                                >
                                    <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
                                    <span className="capitalize">{item.status}</span>
                                </div> */}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};