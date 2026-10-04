"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Activity, AlertTriangle, Car, Radio, RefreshCw } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Sidebar } from "@/components/sideBarAd";
import { StatCard } from "@/components/statCard";
import { VehicleTrafficChart } from "@/components/vechileTrafficChart";

type Incident = { id: string; incident_code: string; incident_type: string; location: string; status: string; created_at: string };
type Facility = { id: string; facility_name: string; state: string; status: string; last_seen: string | null };
type FacilityEvent = { id: string; device_identifier: string; event_type: string; occurred_at: string; message: string | null };
type VehicleLog = { id: string; plate_number: string; camera_name: string | null; detected_at: string };
type DashboardData = { incidents: Incident[]; facilities: Facility[]; facilityEvents: FacilityEvent[]; vehicles: VehicleLog[] };

const emptyData: DashboardData = { incidents: [], facilities: [], facilityEvents: [], vehicles: [] };

function dateKey(value: string) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

function dateTime(value: string) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Unknown time" : date.toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });
}

async function readPayload(url: string) {
    const response = await fetch(url, { cache: "no-store" });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || `Unable to load ${url}.`);
    return payload;
}

export default function SecurityDashboardPage() {
    const [data, setData] = useState<DashboardData>(emptyData);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const load = useCallback(async () => {
        try {
            const [incidents, occupancy, vehicles] = await Promise.all([
                readPayload("/api/incident-reports"),
                readPayload("/api/occupancy"),
                readPayload("/api/vehicle-monitoring"),
            ]);
            setData({
                incidents: Array.isArray(incidents.incidents) ? incidents.incidents : [],
                facilities: Array.isArray(occupancy.devices) ? occupancy.devices : [],
                facilityEvents: Array.isArray(occupancy.events) ? occupancy.events : [],
                vehicles: Array.isArray(vehicles.logs) ? vehicles.logs : [],
            });
            setError("");
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Unable to load security dashboard.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const initial = window.setTimeout(() => void load(), 0);
        const interval = window.setInterval(() => void load(), 30000);
        return () => { window.clearTimeout(initial); window.clearInterval(interval); };
    }, [load]);

    const today = dateKey(new Date().toISOString());
    const occupied = data.facilities.filter(item => item.state === "occupied").length;
    const online = data.facilities.filter(item => item.status === "online").length;
    const open = data.incidents.filter(item => item.status === "Received" || item.status === "In Progress").length;
    const vehiclesToday = data.vehicles.filter(item => dateKey(item.detected_at) === today).length;
    const stats = [
        { title: "Facilities Occupied", value: occupied, icon: Activity, subtext: `${data.facilities.length} monitored` },
        { title: "Facilities Online", value: online, icon: Radio, subtext: `${data.facilities.length - online} offline or pending` },
        { title: "Open Incidents", value: open, icon: AlertTriangle, subtext: `${data.incidents.filter(item => item.status === "Received").length} awaiting review` },
        { title: "Vehicles Detected Today", value: vehiclesToday, icon: Car, subtext: "From vehicle monitoring" },
    ];

    const incidentTrend = useMemo(() => Array.from({ length: 6 }, (_, index) => {
        const month = new Date();
        month.setDate(1);
        month.setMonth(month.getMonth() - (5 - index));
        return {
            label: month.toLocaleString("en-US", { month: "short" }),
            count: data.incidents.filter(item => {
                const created = new Date(item.created_at);
                return !Number.isNaN(created.getTime()) && created.getMonth() === month.getMonth() && created.getFullYear() === month.getFullYear();
            }).length,
        };
    }), [data.incidents]);

    const recent = useMemo(() => [
        ...data.incidents.map(item => ({ id: `incident-${item.id}`, type: "Incident report", detail: `${item.incident_code} · ${item.incident_type}`, status: item.status, at: item.created_at, href: "/SecurityPage/SecurityIncidentRep" })),
        ...data.facilityEvents.map(item => ({ id: `facility-${item.id}`, type: "Facility activity", detail: item.message || `${item.device_identifier} · ${item.event_type}`, status: "Recorded", at: item.occurred_at, href: "/SecurityPage/SecurityFacilities" })),
        ...data.vehicles.map(item => ({ id: `vehicle-${item.id}`, type: "Vehicle detection", detail: `${item.plate_number} · ${item.camera_name || "Camera"}`, status: "Detected", at: item.detected_at, href: "/SecurityPage/SecurityVehicleMonitoring" })),
    ].filter(item => !Number.isNaN(new Date(item.at).getTime())).sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()).slice(0, 5), [data]);

    return <div className="flex min-h-screen bg-white">
        <Sidebar />
        <main className="flex-1 space-y-8 p-6 lg:p-10">
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div><h1 className="text-4xl font-bold text-[#0B1F3A]">Dashboard Overview</h1>
                    <p className="mt-1 text-xl text-[#717272]">Welcome back, Security. Here&apos;s what&apos;s happening today.</p></div>
                <button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-lg border border-[#E2E8F0] px-4 py-2 text-sm font-medium text-[#0B1F3A] hover:bg-slate-50"><RefreshCw className="h-4 w-4" /> Refresh</button>
            </div>
            {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>}
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {stats.map(stat => <StatCard key={stat.title} {...stat} value={loading ? "…" : stat.value} />)}
            </div>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm">
                    <h2 className="mb-6 text-lg font-bold text-[#0B1F3A]">Incident Reports · Last 6 Months</h2>
                    <div className="h-72"><ResponsiveContainer width="100%" height="100%"><BarChart data={incidentTrend} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" /><XAxis dataKey="label" axisLine={false} tickLine={false} /><YAxis allowDecimals={false} axisLine={false} tickLine={false} /><Tooltip /><Bar dataKey="count" name="Reports" fill="#00C4A7" radius={[5, 5, 0, 0]} />
                    </BarChart></ResponsiveContainer></div>
                </div>
                <VehicleTrafficChart />
            </div>
            <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm">
                <h2 className="mb-5 text-xl font-bold text-[#0B1F3A]">Recent Activity</h2>
                {loading ? <p className="text-sm text-slate-500">Loading activity…</p> : recent.length === 0 ? <p className="rounded-xl bg-[#F8FAFC] p-4 text-sm text-slate-500">No recent facility, incident, or vehicle activity.</p> : <div className="space-y-3">{recent.map(item => <Link key={item.id} href={item.href} className="flex flex-col gap-2 rounded-xl border border-[#F1F5F9] bg-[#F8FAFC] p-4 hover:bg-slate-100 sm:flex-row sm:items-center sm:justify-between">
                    <div><p className="text-sm font-semibold text-[#0B1F3A]">{item.type}</p><p className="mt-0.5 text-xs text-slate-500">{item.detail}</p></div>
                    <div className="flex items-center gap-4 text-xs text-slate-500"><span>{dateTime(item.at)}</span><span className="rounded-full bg-white px-3 py-1 font-medium text-[#0B1F3A]">{item.status}</span></div>
                </Link>)}</div>}
            </section>
        </main>
    </div>;
}
