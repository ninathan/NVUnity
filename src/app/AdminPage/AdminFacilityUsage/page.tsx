"use client";

import { useMemo, useState } from "react";
import { Activity, AlertTriangle, Cpu, RefreshCw, Radio, Signal, TimerReset } from "lucide-react";
import { Sidebar } from "@/components/sideBar";

type FacilityState = "Occupied" | "Vacant" | "Pending";

type FacilitySnapshot = {
    id: string;
    name: string;
    state: FacilityState;
    lastTrigger: string;
    triggerCount: number;
    uptime: string;
    signalStrength: string;
    temperature: string;
};

type SensorEvent = {
    id: string;
    time: string;
    facility: string;
    event: string;
    note: string;
    severity: "success" | "warning" | "neutral";
};

const facilitySnapshots: FacilitySnapshot[] = [
    {
        id: "event-hall",
        name: "Event Hall",
        state: "Occupied",
        lastTrigger: "2 minutes ago",
        triggerCount: 18,
        uptime: "99.8%",
        signalStrength: "-63 dBm",
        temperature: "28.4 C",
    },
    {
        id: "roof-deck",
        name: "Roof Top",
        state: "Pending",
        lastTrigger: "11 minutes ago",
        triggerCount: 7,
        uptime: "98.9%",
        signalStrength: "-71 dBm",
        temperature: "30.1 C",
    },
    {
        id: "multi-purpose",
        name: "Multi-Purpose Room",
        state: "Vacant",
        lastTrigger: "38 minutes ago",
        triggerCount: 4,
        uptime: "99.4%",
        signalStrength: "-58 dBm",
        temperature: "27.6 C",
    },
];

const sensorEvents: SensorEvent[] = [
    {
        id: "evt-001",
        time: "08:42 AM",
        facility: "Event Hall",
        event: "Motion detected",
        note: "PIR sensor reported repeated movement after opening ceremony setup.",
        severity: "success",
    },
    {
        id: "evt-002",
        time: "08:31 AM",
        facility: "Roof Top",
        event: "No movement",
        note: "Area returned to idle state after the last trigger timeout elapsed.",
        severity: "neutral",
    },
    {
        id: "evt-003",
        time: "08:18 AM",
        facility: "Multi-Purpose Room",
        event: "Heartbeat delayed",
        note: "ESP32 heartbeat arrived late but the device recovered without intervention.",
        severity: "warning",
    },
];

function stateStyles(state: FacilityState) {
    switch (state) {
        case "Occupied":
            return "border-emerald-200 bg-emerald-50 text-emerald-700";
        case "Vacant":
            return "border-slate-200 bg-slate-50 text-slate-600";
        case "Pending":
            return "border-amber-200 bg-amber-50 text-amber-700";
    }
}

export default function AdminFacilityUsagePage() {
    const [selectedFacilityId, setSelectedFacilityId] = useState(facilitySnapshots[0].id);

    const selectedFacility = useMemo(() => {
        return facilitySnapshots.find((facility) => facility.id === selectedFacilityId) ?? facilitySnapshots[0];
    }, [selectedFacilityId]);

    return (
        <div className="flex min-h-screen bg-white">
            <Sidebar />

            <main className="flex-1 space-y-8 p-10">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="space-y-1">
                        <div className="flex items-center gap-3">
                            <h1 className="text-4xl font-bold text-[#0B1F3A]">Facility Usage</h1>
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold tracking-wide text-emerald-700">
                                <Radio className="h-3.5 w-3.5" />
                                ESP32 + PIR Live Feed
                            </span>
                        </div>
                        <p className="text-sm text-[#64748B]">
                            Track room occupancy using ESP32 motion events and PIR sensor triggers in real time.
                        </p>
                    </div>

                    <button
                        type="button"
                        className="inline-flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 font-semibold text-[#0B1F3A] transition-colors hover:bg-[#F8FAFC]"
                    >
                        <RefreshCw className="h-4 w-4" />
                        Refresh Status
                    </button>
                </div>

                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
                    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F3F4F6] p-6 shadow-sm">
                        <p className="text-sm font-medium text-[#94A3B8]">Current Facility</p>
                        <h3 className="mt-1 text-2xl font-bold text-[#0B1F3A]">{selectedFacility.name}</h3>
                    </div>
                    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F3F4F6] p-6 shadow-sm">
                        <p className="text-sm font-medium text-[#94A3B8]">Occupancy State</p>
                        <h3 className="mt-1 text-2xl font-bold text-[#0B1F3A]">{selectedFacility.state}</h3>
                    </div>
                    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F3F4F6] p-6 shadow-sm">
                        <p className="text-sm font-medium text-[#94A3B8]">Triggers Today</p>
                        <h3 className="mt-1 text-2xl font-bold text-[#0B1F3A]">{selectedFacility.triggerCount}</h3>
                    </div>
                    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F3F4F6] p-6 shadow-sm">
                        <p className="text-sm font-medium text-[#94A3B8]">ESP32 Link</p>
                        <h3 className="mt-1 text-2xl font-bold text-[#0B1F3A]">Connected</h3>
                    </div>
                </div>

                <section className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
                    <div className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
                        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                            <div>
                                <h2 className="text-xl font-bold text-[#0B1F3A]">Facility Status</h2>
                                <p className="text-sm text-[#64748B]">
                                    Choose a facility to inspect its latest PIR-based occupancy reading.
                                </p>
                            </div>

                            <select
                                value={selectedFacilityId}
                                onChange={(event) => setSelectedFacilityId(event.target.value)}
                                className="w-full max-w-sm rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-sm text-[#0B1F3A] outline-none transition focus:border-[#00C4A7]"
                            >
                                {facilitySnapshots.map((facility) => (
                                    <option key={facility.id} value={facility.id}>
                                        {facility.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="grid gap-4 md:grid-cols-2">
                            {facilitySnapshots.map((facility) => (
                                <button
                                    key={facility.id}
                                    type="button"
                                    onClick={() => setSelectedFacilityId(facility.id)}
                                    className={`rounded-2xl border p-5 text-left transition hover:-translate-y-0.5 hover:shadow-md ${
                                        facility.id === selectedFacilityId
                                            ? "border-[#00C4A7] bg-[#F0FFFB]"
                                            : "border-[#E2E8F0] bg-white"
                                    }`}
                                >
                                    <div className="flex items-start justify-between gap-4">
                                        <div>
                                            <p className="text-sm font-semibold text-[#0B1F3A]">{facility.name}</p>
                                            <p className="mt-1 text-xs text-[#64748B]">Last trigger {facility.lastTrigger}</p>
                                        </div>
                                        <span className={`rounded-full border px-3 py-1 text-xs font-bold ${stateStyles(facility.state)}`}>
                                            {facility.state}
                                        </span>
                                    </div>

                                    <div className="mt-4 grid grid-cols-2 gap-3 text-sm text-[#475569]">
                                        <div className="rounded-xl bg-[#F8FAFC] p-3">
                                            <p className="text-xs uppercase tracking-wide text-[#94A3B8]">Uptime</p>
                                            <p className="mt-1 font-semibold text-[#0B1F3A]">{facility.uptime}</p>
                                        </div>
                                        <div className="rounded-xl bg-[#F8FAFC] p-3">
                                            <p className="text-xs uppercase tracking-wide text-[#94A3B8]">Signal</p>
                                            <p className="mt-1 font-semibold text-[#0B1F3A]">{facility.signalStrength}</p>
                                        </div>
                                    </div>
                                </button>
                            ))}
                        </div>

                        <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#0B1F3A] p-6 text-white">
                            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                    <div className="flex items-center gap-2 text-sm font-semibold text-white/70">
                                        <Activity className="h-4 w-4" />
                                        Live occupancy snapshot
                                    </div>
                                    <h3 className="mt-2 text-2xl font-bold">{selectedFacility.name}</h3>
                                </div>

                                <div className={`rounded-full border px-4 py-2 text-sm font-bold ${stateStyles(selectedFacility.state)}`}>
                                    {selectedFacility.state}
                                </div>
                            </div>

                            <div className="mt-6 grid gap-4 sm:grid-cols-3">
                                <div className="rounded-2xl bg-white/10 p-4">
                                    <p className="text-xs uppercase tracking-wide text-white/60">Last PIR Trigger</p>
                                    <p className="mt-2 text-lg font-semibold">{selectedFacility.lastTrigger}</p>
                                </div>
                                <div className="rounded-2xl bg-white/10 p-4">
                                    <p className="text-xs uppercase tracking-wide text-white/60">Temperature</p>
                                    <p className="mt-2 text-lg font-semibold">{selectedFacility.temperature}</p>
                                </div>
                                <div className="rounded-2xl bg-white/10 p-4">
                                    <p className="text-xs uppercase tracking-wide text-white/60">Device Uptime</p>
                                    <p className="mt-2 text-lg font-semibold">{selectedFacility.uptime}</p>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
                        <div>
                            <h2 className="text-xl font-bold text-[#0B1F3A]">Sensor Health</h2>
                            <p className="text-sm text-[#64748B]">
                                ESP32 heartbeat, PIR trigger activity, and readiness for occupancy alerts.
                            </p>
                        </div>

                        <div className="space-y-3">
                            <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                                <div className="rounded-xl bg-[#00C4A7]/10 p-3 text-[#00C4A7]">
                                    <Cpu className="h-5 w-5" />
                                </div>
                                <div>
                                    <p className="text-sm font-semibold text-[#0B1F3A]">ESP32 Device</p>
                                    <p className="text-sm text-[#64748B]">Online and streaming sensor packets</p>
                                </div>
                            </div>

                            <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                                <div className="rounded-xl bg-[#0B1F3A]/10 p-3 text-[#0B1F3A]">
                                    <Signal className="h-5 w-5" />
                                </div>
                                <div>
                                    <p className="text-sm font-semibold text-[#0B1F3A]">Signal Strength</p>
                                    <p className="text-sm text-[#64748B]">Stable Wi-Fi uplink to the monitoring service</p>
                                </div>
                            </div>

                            <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                                <div className="rounded-xl bg-amber-500/10 p-3 text-amber-600">
                                    <TimerReset className="h-5 w-5" />
                                </div>
                                <div>
                                    <p className="text-sm font-semibold text-[#0B1F3A]">PIR Timeout</p>
                                    <p className="text-sm text-[#64748B]">Usage status resets after the configured idle window</p>
                                </div>
                            </div>
                        </div>

                        <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-5">
                            <div className="flex items-start gap-3">
                                <div className="rounded-xl bg-amber-50 p-3 text-amber-600">
                                    <AlertTriangle className="h-5 w-5" />
                                </div>
                                <div>
                                    <p className="text-sm font-semibold text-[#0B1F3A]">Integration note</p>
                                    <p className="mt-1 text-sm leading-6 text-[#64748B]">
                                        This page is ready for a live ESP32 endpoint. Once your device posts motion or heartbeat data,
                                        connect it to a simple usage API and the cards here can reflect real occupancy state.
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
                    <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <h2 className="text-xl font-bold text-[#0B1F3A]">Recent Sensor Events</h2>
                            <p className="text-sm text-[#64748B]">Latest PIR readings and ESP32 status updates for the selected facility.</p>
                        </div>
                        <span className="inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 text-xs font-semibold text-[#64748B]">
                            <Radio className="h-3.5 w-3.5" />
                            Polling-ready layout
                        </span>
                    </div>

                    <div className="space-y-3">
                        {sensorEvents.map((event) => (
                            <div key={event.id} className="flex flex-col gap-4 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 md:flex-row md:items-center md:justify-between">
                                <div className="flex items-start gap-4">
                                    <div
                                        className={`rounded-xl p-3 ${
                                            event.severity === "success"
                                                ? "bg-emerald-50 text-emerald-600"
                                                : event.severity === "warning"
                                                    ? "bg-amber-50 text-amber-600"
                                                    : "bg-slate-100 text-slate-500"
                                        }`}
                                    >
                                        <Activity className="h-5 w-5" />
                                    </div>

                                    <div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <p className="text-sm font-semibold text-[#0B1F3A]">{event.event}</p>
                                            <span className="text-xs font-semibold uppercase tracking-wide text-[#94A3B8]">{event.time}</span>
                                        </div>
                                        <p className="mt-1 text-sm text-[#64748B]">{event.note}</p>
                                    </div>
                                </div>

                                <div className="text-sm font-semibold text-[#0B1F3A] md:text-right">
                                    <p>{event.facility}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </section>
            </main>
        </div>
    );
}