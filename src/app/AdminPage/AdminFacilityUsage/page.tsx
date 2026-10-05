"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from 'next/navigation';
import { Activity, AlertTriangle, Cpu, Plus, RefreshCw, Radio, Signal, TimerReset } from "lucide-react";
import { Sidebar } from "@/components/sideBarAd";

type FacilityState = "occupied" | "vacant" | "pending";
type DeviceStatus = "online" | "offline" | "pending";

type OccupancyDevice = {
    id: string;
    device_id: string;
    facility_name: string;
    state: FacilityState;
    status: DeviceStatus;
    signal_strength_dbm: number | null;
    last_seen: string | null;
    last_motion_at: string | null;
    trigger_count: number;
    last_trigger_label: string;
    last_seen_label: string;
    metadata: Record<string, unknown>;
};

type OccupancyEvent = {
    id: string;
    device_id: string | null;
    device_identifier: string;
    event_type: string;
    state: FacilityState;
    occurred_at: string;
    message: string | null;
    metadata: Record<string, unknown>;
    occurred_at_label: string;
};

function formatStateLabel(value: FacilityState) {
    return value.charAt(0).toUpperCase() + value.slice(1);
}

function formatStatusLabel(value: DeviceStatus) {
    return value.charAt(0).toUpperCase() + value.slice(1);
}

function formatSignal(value: number | null) {
    if (value === null || Number.isNaN(value)) return "N/A";
    return `${value} dBm`;
}

function stateStyles(state: FacilityState) {
    switch (state) {
        case "occupied":
            return "border-emerald-200 bg-emerald-50 text-emerald-700";
        case "vacant":
            return "border-slate-200 bg-slate-50 text-slate-600";
        case "pending":
            return "border-amber-200 bg-amber-50 text-amber-700";
        default:
            return "border-slate-200 bg-slate-50 text-slate-600";
    }
}

function statusStyles(status: DeviceStatus) {
    switch (status) {
        case "online":
            return "border-emerald-200 bg-emerald-50 text-emerald-700";
        case "offline":
            return "border-red-200 bg-red-50 text-red-700";
        case "pending":
        default:
            return "border-amber-200 bg-amber-50 text-amber-700";
    }
}

export default function AdminFacilityUsagePage() {
    const [devices, setDevices] = useState<OccupancyDevice[]>([]);
    const [events, setEvents] = useState<OccupancyEvent[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [selectedFacilityId, setSelectedFacilityId] = useState("");
    const [eventPage, setEventPage] = useState(1);
    const [archiveView, setArchiveView] = useState(false);
    const [eventTotal, setEventTotal] = useState(0);
    const [eventError, setEventError] = useState('');
    const [showAddFacility, setShowAddFacility] = useState(false);
    const [facilityName, setFacilityName] = useState('');
    const [deviceId, setDeviceId] = useState('');
    const [savingFacility, setSavingFacility] = useState(false);
    const [facilityError, setFacilityError] = useState('');
    const [facilitySuccess, setFacilitySuccess] = useState('');
    const isAdminPage = usePathname().startsWith('/AdminPage/');
    const eventPageSize = 10;
    const eventPages = Math.max(1, Math.ceil(eventTotal / eventPageSize));
    const loadSequence = useRef({ value: 0 });

    const loadData = useCallback(async () => {
        const sequence = ++loadSequence.current.value;

        try {
            const response = await fetch(`/api/occupancy?event_page=${eventPage}&events_archived=${archiveView}`, { cache: "no-store" });
            const payload = await response.json();

            if (!response.ok) {
                throw new Error(payload.error || "Unable to load occupancy monitoring data.");
            }

            const nextDevices = (payload.devices ?? []) as OccupancyDevice[];
            if (sequence !== loadSequence.current.value) return;
            setError('');
            setEventError(payload.events_error || '');
            setEventTotal(payload.events_pagination?.total ?? 0);
            const lastPage = payload.events_pagination?.total_pages ?? 1;
            if (!payload.events_error && eventPage > lastPage) setEventPage(lastPage);
            setDevices(nextDevices);
            setEvents((payload.events ?? []) as OccupancyEvent[]);
            setSelectedFacilityId((currentId) => currentId || nextDevices[0]?.id || "");
        } catch (loadError) {
            if (sequence !== loadSequence.current.value) return;
            const message = loadError instanceof Error ? loadError.message : "Unable to load occupancy data.";
            setError(message);
            setDevices([]);
            setEvents([]);
            setSelectedFacilityId("");
        } finally {
            if (sequence === loadSequence.current.value) setLoading(false);
        }
    }, [eventPage, archiveView]);

    async function addFacility(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (savingFacility) return;
        setSavingFacility(true);
        setFacilityError('');
        setFacilitySuccess('');
        try {
            const response = await fetch('/api/admin/facilities', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ facility_name: facilityName.trim(), device_id: deviceId.trim() }),
            });
            const payload = await response.json();
            if (!response.ok) throw new Error(payload.error || 'Unable to add the facility.');
            setSelectedFacilityId(payload.facility.id);
            setFacilitySuccess(`${payload.facility.facility_name} was added. Waiting for its sensor to report in.`);
            setFacilityName('');
            setDeviceId('');
            setShowAddFacility(false);
            await loadData();
        } catch (saveError) {
            setFacilityError(saveError instanceof Error ? saveError.message : 'Unable to add the facility.');
        } finally {
            setSavingFacility(false);
        }
    }

    useEffect(() => {
        const sequenceState = loadSequence.current;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- All loader state updates follow asynchronous fetch completion.
        void loadData();

        const interval = window.setInterval(() => {
            void loadData();
        }, 15000);

        return () => { window.clearInterval(interval); sequenceState.value++; };
    }, [loadData]);

    const selectedDevice = useMemo(() => {
        return devices.find((device) => device.id === selectedFacilityId) ?? devices[0] ?? null;
    }, [devices, selectedFacilityId]);

    const totalOccupied = devices.filter((device) => device.state === "occupied").length;
    const totalVacant = devices.filter((device) => device.state === "vacant").length;
    const offlineDevices = devices.filter((device) => device.status === "offline").length;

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
                        <p className="text-xl text-[#64748B]">
                            Track room occupancy using ESP32 motion events and PIR sensor triggers in real time.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                    {isAdminPage && <button
                        type="button"
                        aria-expanded={showAddFacility}
                        aria-controls="add-facility-form"
                        onClick={() => { setShowAddFacility(true); setFacilityError(''); setFacilitySuccess(''); }}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#00C4A7] px-4 py-2 font-semibold text-[#0B1F3A] hover:bg-[#00B398]"
                    >
                        <Plus className="h-4 w-4" />
                        Add Facility
                    </button>}
                    <button
                        type="button"
                        onClick={() => void loadData()}
                        className="inline-flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 font-semibold text-[#0B1F3A] transition-colors hover:bg-[#F8FAFC]"
                    >
                        <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                        Refresh Status
                    </button>
                    </div>
                </div>

                {facilitySuccess && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-800">{facilitySuccess}</p>}
                {isAdminPage && showAddFacility && (
                    <form id="add-facility-form" onSubmit={addFacility} className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm">
                        <div>
                            <h2 className="text-xl font-bold text-[#0B1F3A]">Add Facility</h2>
                            <p className="mt-1 text-sm text-[#64748B]">Register a facility before its occupancy sensor comes online.</p>
                        </div>
                        <fieldset disabled={savingFacility} className="grid gap-4 sm:grid-cols-2 disabled:opacity-60">
                            <div>
                                <label htmlFor="facility-name" className="text-sm font-semibold text-[#0B1F3A]">Facility name</label>
                                <input id="facility-name" autoFocus required maxLength={120} value={facilityName} onChange={event => setFacilityName(event.target.value)} placeholder="e.g. Community Gym" className="mt-2 w-full rounded-xl border border-[#CBD5E1] px-4 py-3 text-[#0B1F3A] outline-none focus:border-[#00C4A7]" />
                            </div>
                            <div>
                                <label htmlFor="facility-device-id" className="text-sm font-semibold text-[#0B1F3A]">Device ID</label>
                                <input id="facility-device-id" required maxLength={100} pattern={'[A-Za-z0-9_\\-]+'} aria-describedby="facility-device-help" value={deviceId} onChange={event => setDeviceId(event.target.value)} placeholder="e.g. esp32-gym-01" className="mt-2 w-full rounded-xl border border-[#CBD5E1] px-4 py-3 text-[#0B1F3A] outline-none focus:border-[#00C4A7]" />
                                <p id="facility-device-help" className="mt-2 text-xs text-[#64748B]">Use the same unique ID configured on the sensor. Letters, numbers, hyphens, and underscores are allowed.</p>
                            </div>
                        </fieldset>
                        {facilityError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{facilityError}</p>}
                        <div className="flex gap-3">
                            <button type="submit" disabled={savingFacility} className="rounded-lg bg-[#00C4A7] px-4 py-2 font-semibold text-[#0B1F3A] disabled:opacity-50">{savingFacility ? 'Adding...' : 'Save Facility'}</button>
                            <button type="button" disabled={savingFacility} onClick={() => { setShowAddFacility(false); setFacilityError(''); }} className="rounded-lg border border-[#E2E8F0] px-4 py-2 font-semibold text-[#0B1F3A] disabled:opacity-50">Cancel</button>
                        </div>
                    </form>
                )}

                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
                    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F3F4F6] p-6 shadow-sm">
                        <p className="text-sm font-medium text-[#94A3B8]">Active Devices</p>
                        <h3 className="mt-1 text-2xl font-bold text-[#0B1F3A]">{devices.length}</h3>
                    </div>
                    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F3F4F6] p-6 shadow-sm">
                        <p className="text-sm font-medium text-[#94A3B8]">Occupied</p>
                        <h3 className="mt-1 text-2xl font-bold text-[#0B1F3A]">{totalOccupied}</h3>
                    </div>
                    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F3F4F6] p-6 shadow-sm">
                        <p className="text-sm font-medium text-[#94A3B8]">Vacant</p>
                        <h3 className="mt-1 text-2xl font-bold text-[#0B1F3A]">{totalVacant}</h3>
                    </div>
                    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F3F4F6] p-6 shadow-sm">
                        <p className="text-sm font-medium text-[#94A3B8]">Offline</p>
                        <h3 className="mt-1 text-2xl font-bold text-[#0B1F3A]">{offlineDevices}</h3>
                    </div>
                </div>

                {error ? (
                    <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-700 shadow-sm">
                        <p className="text-sm font-semibold">Occupancy data is unavailable</p>
                        <p className="mt-1 text-sm">{error}</p>
                    </div>
                ) : null}

                {!loading && !selectedDevice && !error ? (
                    <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-8 text-center shadow-sm">
                        <p className="text-lg font-semibold text-[#0B1F3A]">No occupancy devices found</p>
                        <p className="mt-2 text-sm text-[#64748B]">
                            The backend is ready, but no ESP32 occupancy devices have been registered yet.
                        </p>
                    </div>
                ) : null}

                {selectedDevice ? (
                    <section className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
                        <div className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
                            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                                <div>
                                    <h2 className="text-xl font-bold text-[#0B1F3A]">Facility Status</h2>
                                    <p className="text-sm text-[#64748B]">
                                        Tracking the latest motion and heartbeat data for each occupancy detector.
                                    </p>
                                </div>

                                <select
                                    value={selectedFacilityId}
                                    onChange={(event) => setSelectedFacilityId(event.target.value)}
                                    className="w-full max-w-sm rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-sm text-[#0B1F3A] outline-none transition focus:border-[#00C4A7]"
                                >
                                    {devices.map((device) => (
                                        <option key={device.id} value={device.id}>
                                            {device.facility_name}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="grid gap-4 md:grid-cols-2">
                                {devices.map((device) => (
                                    <button
                                        key={device.id}
                                        type="button"
                                        onClick={() => setSelectedFacilityId(device.id)}
                                        className={`rounded-2xl border p-5 text-left transition hover:-translate-y-0.5 hover:shadow-md ${
                                            device.id === selectedFacilityId
                                                ? "border-[#00C4A7] bg-[#F0FFFB]"
                                                : "border-[#E2E8F0] bg-white"
                                        }`}
                                    >
                                        <div className="flex items-start justify-between gap-4">
                                            <div>
                                                <p className="text-sm font-semibold text-[#0B1F3A]">{device.facility_name}</p>
                                                <p className="mt-1 text-xs text-[#64748B]">Last trigger {device.last_trigger_label}</p>
                                            </div>
                                            <span className={`rounded-full border px-3 py-1 text-xs font-bold ${stateStyles(device.state)}`}>
                                                {formatStateLabel(device.state)}
                                            </span>
                                        </div>

                                        <div className="mt-4 grid grid-cols-2 gap-3 text-sm text-[#475569]">
                                            <div className="rounded-xl bg-[#F8FAFC] p-3">
                                                <p className="text-xs uppercase tracking-wide text-[#94A3B8]">Status</p>
                                                <p className="mt-1 font-semibold text-[#0B1F3A]">{formatStatusLabel(device.status)}</p>
                                            </div>
                                            <div className="rounded-xl bg-[#F8FAFC] p-3">
                                                <p className="text-xs uppercase tracking-wide text-[#94A3B8]">Signal</p>
                                                <p className="mt-1 font-semibold text-[#0B1F3A]">{formatSignal(device.signal_strength_dbm)}</p>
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
                                        <h3 className="mt-2 text-2xl font-bold">{selectedDevice.facility_name}</h3>
                                    </div>

                                    <div className={`rounded-full border px-4 py-2 text-sm font-bold ${stateStyles(selectedDevice.state)}`}>
                                        {formatStateLabel(selectedDevice.state)}
                                    </div>
                                </div>

                                <div className="mt-6 grid gap-4 sm:grid-cols-3">
                                    <div className="rounded-2xl bg-white/10 p-4">
                                        <p className="text-xs uppercase tracking-wide text-white/60">Last PIR Trigger</p>
                                        <p className="mt-2 text-lg font-semibold">{selectedDevice.last_trigger_label}</p>
                                    </div>
                                    <div className="rounded-2xl bg-white/10 p-4">
                                        <p className="text-xs uppercase tracking-wide text-white/60">Signal Strength</p>
                                        <p className="mt-2 text-lg font-semibold">{formatSignal(selectedDevice.signal_strength_dbm)}</p>
                                    </div>
                                    <div className="rounded-2xl bg-white/10 p-4">
                                        <p className="text-xs uppercase tracking-wide text-white/60">Last Seen</p>
                                        <p className="mt-2 text-lg font-semibold">{selectedDevice.last_seen_label}</p>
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
                                        <p className="text-sm text-[#64748B]">
                                            {selectedDevice.status === "online" ? "Online and streaming sensor packets" : "Waiting for the next heartbeat"}
                                        </p>
                                    </div>
                                </div>

                                <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                                    <div className="rounded-xl bg-[#0B1F3A]/10 p-3 text-[#0B1F3A]">
                                        <Signal className="h-5 w-5" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-semibold text-[#0B1F3A]">Signal Strength</p>
                                        <p className="text-sm text-[#64748B]">{formatSignal(selectedDevice.signal_strength_dbm)}</p>
                                    </div>
                                </div>

                                <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                                    <div className="rounded-xl bg-amber-500/10 p-3 text-amber-600">
                                        <TimerReset className="h-5 w-5" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-semibold text-[#0B1F3A]">PIR Timeout</p>
                                        <p className="text-sm text-[#64748B]">
                                            {selectedDevice.trigger_count} motion detections recorded
                                        </p>
                                    </div>
                                </div>
                            </div>

                            <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-5">
                                <div className="flex items-start gap-3">
                                    <div className="rounded-xl bg-amber-50 p-3 text-amber-600">
                                        <AlertTriangle className="h-5 w-5" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-semibold text-[#0B1F3A]">Device status</p>
                                        <p className="mt-1 text-sm leading-6 text-[#64748B]">
                                            <span className={`rounded-full border px-2 py-1 text-xs font-bold ${statusStyles(selectedDevice.status)}`}>
                                                {selectedDevice.status}
                                            </span>
                                            {" "}last updated {selectedDevice.last_seen_label}.
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </section>
                ) : null}

                <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
                    <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <h2 className="text-xl font-bold text-[#0B1F3A]">Recent Sensor Events</h2>
                            <p className="text-sm text-[#64748B]">PIR readings and ESP32 status updates are archived five years after the event. Live device status stays available.</p>
                        </div>
                        <span className="inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 text-xs font-semibold text-[#64748B]">
                            <Radio className="h-3.5 w-3.5" />
                            {archiveView ? 'Archived events' : 'Live feed'}
                        </span>
                    </div>

                    {isAdminPage && <div className="mb-4 flex gap-2">
                        {[false, true].map(value => <button key={String(value)} type="button" aria-pressed={archiveView === value}
                            onClick={() => { if (archiveView === value) return; setArchiveView(value); setEventPage(1); setEvents([]); setLoading(true); }}
                            className={`rounded-lg border px-3 py-2 text-sm ${archiveView === value ? 'bg-[#0B1F3A] text-white' : 'text-slate-700'}`}>
                            {value ? 'Archived events' : 'Recent events'}
                        </button>)}
                    </div>}
                    {eventError ? <p role="alert" className="text-sm text-red-600">{eventError}</p> : loading ? <p role="status" className="text-sm text-slate-500">Loading sensor events…</p> : events.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-5 text-sm text-[#64748B]">
                            {archiveView ? 'No archived sensor events.' : 'No recent sensor events. New heartbeat and motion events will appear here.'}
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {events.map((event) => (
                                <div
                                    key={event.id}
                                    className="flex flex-col gap-4 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 md:flex-row md:items-center md:justify-between"
                                >
                                    <div className="flex items-start gap-4">
                                        <div
                                            className={`rounded-xl p-3 ${
                                                event.event_type === "motion_detected"
                                                    ? "bg-emerald-50 text-emerald-600"
                                                    : event.state === "pending"
                                                        ? "bg-amber-50 text-amber-600"
                                                        : "bg-slate-100 text-slate-500"
                                            }`}
                                        >
                                            <Activity className="h-5 w-5" />
                                        </div>

                                        <div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <p className="text-sm font-semibold text-[#0B1F3A]">{event.message ?? event.event_type}</p>
                                                <span className="text-xs font-semibold uppercase tracking-wide text-[#94A3B8]">{event.occurred_at_label}</span>
                                            </div>
                                            <p className="mt-1 text-sm text-[#64748B]">
                                                {event.device_identifier} • {formatStateLabel(event.state)}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="text-sm font-semibold text-[#0B1F3A] md:text-right">
                                        <p>{devices.find((device) => device.device_id === event.device_identifier)?.facility_name ?? "Device"}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                    {!eventError && <nav aria-label="Sensor event pagination" className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600">
                        <p aria-live="polite">{eventTotal === 0 ? '0 events' : `Showing ${(eventPage - 1) * eventPageSize + 1}–${Math.min(eventPage * eventPageSize, eventTotal)} of ${eventTotal} events`}</p>
                        <div className="flex items-center gap-3">
                            <button type="button" disabled={loading || eventPage <= 1} onClick={() => { setEventPage(page => page - 1); setEvents([]); setLoading(true); }} className="rounded-lg border px-3 py-2 disabled:opacity-50">Previous</button>
                            <span>Page {eventPage} of {eventPages}</span>
                            <button type="button" disabled={loading || eventPage >= eventPages} onClick={() => { setEventPage(page => page + 1); setEvents([]); setLoading(true); }} className="rounded-lg border px-3 py-2 disabled:opacity-50">Next</button>
                        </div>
                    </nav>}
                </section>
            </main>
        </div>
    );
}
