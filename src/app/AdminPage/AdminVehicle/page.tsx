"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarClock, Car, Database, Radio, RefreshCw, Search, UserRoundPlus } from "lucide-react";
import { Sidebar } from "@/components/sideBar";

type ResidentType = "Resident" | "Visitor";

type PlateLogRecord = {
    id: string;
    plate_number: string;
    plate_type: string | null;
    confidence: number | null;
    detected_at: string;
    camera_name: string | null;
    image_url: string | null;
    status: string | null;
    matched_owner: {
        full_name: string;
        resident_type: ResidentType;
        unit_number: string | null;
        notes: string | null;
    } | null;
};

type PlateRegistryRecord = {
    id: string;
    full_name: string;
    resident_type: ResidentType;
    unit_number: string | null;
    plate_number: string;
    notes: string | null;
    created_at: string;
    updated_at: string;
};

function formatDetectedAt(dateValue: string) {
    // Keep timestamps consistent across the monitoring table regardless of the browser locale.
    return new Date(dateValue).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
    });
}

function normalizePlate(value: string) {
    // Plate matching ignores spacing and casing so registrations still resolve after formatting differences.
    return value.trim().toUpperCase().replace(/\s+/g, "");
}

export default function VehicleMonitoringPage() {
    // Vehicle monitoring is intentionally disabled.
    return <div className="min-h-screen bg-white p-10 text-sm text-slate-600">Vehicle monitoring is commented out.</div>;
}