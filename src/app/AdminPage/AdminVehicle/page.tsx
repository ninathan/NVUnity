"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ServiceRequestRetention } from "@/components/ServiceRequestRetention";
import { VehicleLogRetention, type VehicleLogRetentionFields } from "@/components/VehicleLogRetention";
import { CalendarClock, Car, Database, Radio, RefreshCw, Search, UserRoundPlus } from "lucide-react";
import { Sidebar } from "@/components/sideBarAd";

const LOGS_PER_PAGE = 10;

type ResidentType = "Resident" | "Visitor";

type PlateLogRecord = VehicleLogRetentionFields & {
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
    const [logs, setLogs] = useState<PlateLogRecord[]>([]);
    const [registry, setRegistry] = useState<PlateRegistryRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [searchQuery, setSearchQuery] = useState("");
    const [logsPage, setLogsPage] = useState(1);
    const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
    const [archiveView, setArchiveView] = useState(false);
    const loadSequence = useRef({ value: 0 });
    const [formState, setFormState] = useState({
        fullName: "",
        residentType: "Resident" as ResidentType,
        unitNumber: "",
        plateNumber: "",
        notes: "",
    });

    const loadData = useCallback(async () => {
        const sequence = ++loadSequence.current.value;

        try {
            const response = await fetch(`/api/vehicle-monitoring?archived=${archiveView}`, { cache: "no-store" });
            const payload = await response.json();

            if (!response.ok) {
                throw new Error(payload.error || "Unable to load vehicle monitoring data.");
            }

            if (sequence === loadSequence.current.value) {
                setLogs((payload.logs ?? []) as PlateLogRecord[]);
                setRegistry((payload.registry ?? []) as PlateRegistryRecord[]);
                setError('');
            }
        } catch (fetchError) {
            const message = fetchError instanceof Error ? fetchError.message : "Unable to load vehicle monitoring data.";
            if (sequence === loadSequence.current.value) setError(message);
        } finally {
            if (sequence === loadSequence.current.value) setLoading(false);
        }
    }, [archiveView]);

    useEffect(() => {
        const sequenceState = loadSequence.current;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- State updates follow asynchronous fetch completion.
        void loadData();

        const interval = window.setInterval(() => {
            void loadData();
        }, 15000);

        return () => { window.clearInterval(interval); sequenceState.value++; };
    }, [loadData]);

    const filteredLogs = useMemo(() => {
        const normalizedQuery = searchQuery.trim().toLowerCase();

        if (!normalizedQuery) {
            return logs;
        }

        return logs.filter((log) => {
            return [
                log.plate_number,
                log.plate_type ?? "",
                log.camera_name ?? "",
                log.status ?? "",
                log.matched_owner?.full_name ?? "",
                log.matched_owner?.resident_type ?? "",
                log.matched_owner?.unit_number ?? "",
            ]
                .map((value) => String(value).toLowerCase())
                .some((value) => value.includes(normalizedQuery));
        });
    }, [logs, searchQuery]);

    const totalLogPages = Math.max(1, Math.ceil(filteredLogs.length / LOGS_PER_PAGE));
    const currentLogPage = Math.min(logsPage, totalLogPages);
    const logStartIndex = (currentLogPage - 1) * LOGS_PER_PAGE;
    const paginatedLogs = filteredLogs.slice(logStartIndex, logStartIndex + LOGS_PER_PAGE);

    const matchedCount = filteredLogs.filter((log) => Boolean(log.matched_owner)).length;
    const unmatchedCount = filteredLogs.length - matchedCount;
    const residentMatches = filteredLogs.filter((log) => log.matched_owner?.resident_type === "Resident").length;
    const visitorMatches = filteredLogs.filter((log) => log.matched_owner?.resident_type === "Visitor").length;

    const handleSavePlate = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setSaving(true);
        setError("");

        try {
            const response = await fetch("/api/vehicle-monitoring", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    full_name: formState.fullName,
                    resident_type: formState.residentType,
                    unit_number: formState.unitNumber,
                    plate_number: normalizePlate(formState.plateNumber),
                    notes: formState.notes,
                }),
            });

            const payload = await response.json();

            if (!response.ok) {
                throw new Error(payload.error || "Unable to save plate registry entry.");
            }

            setFormState({ fullName: "", residentType: "Resident", unitNumber: "", plateNumber: "", notes: "" });
            setBrokenImages({});
            await loadData();
        } catch (saveError) {
            const message = saveError instanceof Error ? saveError.message : "Unable to save plate registry entry.";
            setError(message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="flex min-h-screen bg-white">
            <Sidebar />

            <main className="flex-1 space-y-8 p-10">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="space-y-1">
                        <div className="flex items-center gap-3">
                            <h1 className="text-4xl font-bold text-[#0B1F3A]">Vehicle Monitoring</h1>
                            <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs font-bold tracking-wide text-red-600">
                                <Radio className="h-3.5 w-3.5" />
                                Live ANPR
                            </span>
                        </div>
                        <p className="text-xl text-[#64748B]">Live plate logs matched against resident and visitor registrations.</p>
                    </div>

                    <div className="flex items-center gap-3">
                        <button
                            type="button"
                            onClick={() => void loadData()}
                            className="inline-flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 font-semibold text-[#0B1F3A] transition-colors hover:bg-[#F8FAFC]"
                        >
                            <RefreshCw className="h-4 w-4" />
                            Refresh
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
                    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F3F4F6] p-6 shadow-sm">
                        <p className="text-sm font-medium text-[#94A3B8]">Visible Logs</p>
                        <h3 className="mt-1 text-2xl font-bold text-[#0B1F3A]">{filteredLogs.length}</h3>
                    </div>
                    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F3F4F6] p-6 shadow-sm">
                        <p className="text-sm font-medium text-[#94A3B8]">Matched Plates</p>
                        <h3 className="mt-1 text-2xl font-bold text-[#0B1F3A]">{matchedCount}</h3>
                    </div>
                    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F3F4F6] p-6 shadow-sm">
                        <p className="text-sm font-medium text-[#94A3B8]">Resident Hits</p>
                        <h3 className="mt-1 text-2xl font-bold text-[#0B1F3A]">{residentMatches}</h3>
                    </div>
                    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F3F4F6] p-6 shadow-sm">
                        <p className="text-sm font-medium text-[#94A3B8]">Visitor Hits</p>
                        <h3 className="mt-1 text-2xl font-bold text-[#0B1F3A]">{visitorMatches}</h3>
                    </div>
                </div>

                <ServiceRequestRetention module="vehicle-monitoring" archived={archiveView} onViewChange={value => {
                    if (value === archiveView) return;
                    setArchiveView(value); setLogs([]); setLogsPage(1); setLoading(true);
                }} />
                <section className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
                    <div className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
                        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                            <div>
                                <h2 className="text-xl font-bold text-[#0B1F3A]">Plate Logs</h2>
                                <p className="text-sm text-[#64748B]">Snapshot kept for future development, without the direction column.</p>
                            </div>

                            <div className="relative w-full max-w-lg">
                                <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#94A3B8]" />
                                <input
                                    value={searchQuery}
                                    onChange={(event) => {
                                        setSearchQuery(event.target.value);
                                        setLogsPage(1);
                                    }}
                                    type="text"
                                    placeholder="Search plate, owner, camera, or status"
                                    className="w-full rounded-xl border border-[#E2E8F0] bg-white py-3 pl-11 pr-4 text-sm text-[#0B1F3A] outline-none transition focus:border-[#00C4A7]"
                                />
                            </div>
                        </div>

                        <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0]">
                            <table className="w-full border-collapse text-left">
                                <thead>
                                    <tr className="border-b border-[#E2E8F0] bg-[#E2E8F0]/30">
                                        <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Snapshot</th>
                                        <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Plate Number</th>
                                        <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Timestamp</th>
                                        <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Camera</th>
                                        <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Match</th>
                                        <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Retention</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#F1F5F9]">
                                    {loading ? (
                                        <tr>
                                            <td colSpan={6} className="py-12 text-center text-sm text-[#94A3B8]">
                                                Loading vehicle logs...
                                            </td>
                                        </tr>
                                    ) : error ? (
                                        <tr>
                                            <td colSpan={6} className="py-12 text-center text-sm text-red-600">
                                                {error}
                                            </td>
                                        </tr>
                                    ) : filteredLogs.length > 0 ? (
                                        paginatedLogs.map((log) => (
                                            <tr key={log.id} className="transition-colors hover:bg-[#F8FAFC]/80">
                                                <td className="px-6 py-4 text-sm font-semibold text-[#0B1F3A]">
                                                    {log.image_url && !brokenImages[log.id] ? (
                                                        <a href={log.image_url} target="_blank" rel="noopener noreferrer" aria-label={`Open full vehicle image for ${log.plate_number} in a new tab`} className="group block w-24 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-600">
                                                            <div className="h-16 overflow-hidden rounded-lg border border-[#E2E8F0] bg-slate-100">
                                                            <img
                                                                src={log.image_url}
                                                                alt={`${log.plate_number} snapshot`}
                                                                className="block h-full w-full cursor-zoom-in object-cover transition group-hover:opacity-90"
                                                                onError={() => setBrokenImages((current) => ({ ...current, [log.id]: true }))}
                                                            />
                                                            </div>
                                                            <span className="mt-1 block text-xs font-semibold text-teal-700">View full image ↗</span>
                                                        </a>
                                                    ) : (
                                                        <div className="flex h-16 w-24 items-center justify-center rounded-lg border border-dashed border-[#E2E8F0] bg-slate-50 text-slate-400">
                                                            <Car className="h-5 w-5" />
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-6 py-4 text-sm font-semibold text-[#0B1F3A]">{log.plate_number}</td>
                                                <td className="px-6 py-4 text-sm font-medium text-[#475569]">{formatDetectedAt(log.detected_at)}</td>
                                                <td className="px-6 py-4 text-sm font-medium text-[#475569]">{log.camera_name ?? "Unknown"}</td>
                                                <td className="px-6 py-4 text-sm font-medium text-[#64748B]">
                                                    {log.matched_owner ? (
                                                        <div className="space-y-1">
                                                            <span className="inline-flex rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700">
                                                                {log.matched_owner.resident_type}
                                                            </span>
                                                            <p className="font-semibold text-[#0B1F3A]">{log.matched_owner.full_name}</p>
                                                            <p className="text-xs text-[#64748B]">{log.matched_owner.unit_number ?? "No unit listed"}</p>
                                                        </div>
                                                    ) : (
                                                        <span className="inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">Unregistered</span>
                                                    )}
                                                </td>
                                                <td className="px-6 py-4"><VehicleLogRetention log={log} onChange={fields => {
                                                    setLogs(current => current.map(item => item.id === fields.id ? { ...item, ...fields } : item));
                                                }} /></td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr>
                                            <td colSpan={6} className="py-12 text-center text-sm font-medium text-[#94A3B8]">
                                                No matching vehicle logs found.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {!loading && !error && (
                            <nav aria-label="Plate logs pagination" className="flex flex-wrap items-center justify-between gap-3 text-sm text-[#64748B]">
                                <p aria-live="polite">
                                    Showing {filteredLogs.length === 0 ? 0 : logStartIndex + 1}–{Math.min(logStartIndex + LOGS_PER_PAGE, filteredLogs.length)} of {filteredLogs.length} logs
                                </p>
                                <div className="flex items-center gap-3">
                                    <button
                                        type="button"
                                        onClick={() => setLogsPage(Math.max(1, currentLogPage - 1))}
                                        disabled={currentLogPage === 1}
                                        className="rounded-lg border border-[#E2E8F0] px-3 py-2 font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                        Previous
                                    </button>
                                    <span>Page {currentLogPage} of {totalLogPages}</span>
                                    <button
                                        type="button"
                                        onClick={() => setLogsPage(Math.min(totalLogPages, currentLogPage + 1))}
                                        disabled={currentLogPage === totalLogPages}
                                        className="rounded-lg border border-[#E2E8F0] px-3 py-2 font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                        Next
                                    </button>
                                </div>
                            </nav>
                        )}
                    </div>

                    <div className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
                        <div>
                            <h2 className="text-xl font-bold text-[#0B1F3A]">Register Plate</h2>
                            <p className="text-sm text-[#64748B]">Save a resident or visitor plate so it can match incoming logs.</p>
                        </div>

                        <form onSubmit={handleSavePlate} className="space-y-4">
                            <div className="space-y-2">
                                <label className="text-sm font-semibold text-[#0B1F3A]">Full Name</label>
                                <input
                                    required
                                    value={formState.fullName}
                                    onChange={(event) => setFormState((current) => ({ ...current, fullName: event.target.value }))}
                                    type="text"
                                    className="w-full rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-sm outline-none transition focus:border-[#00C4A7] text-black"
                                    placeholder="Juan Dela Cruz"
                                />
                            </div>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div className="space-y-2">
                                    <label className="text-sm font-semibold text-[#0B1F3A]">Type</label>
                                    <select
                                        value={formState.residentType}
                                        onChange={(event) => setFormState((current) => ({ ...current, residentType: event.target.value as ResidentType }))}
                                        className="w-full rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-sm outline-none transition focus:border-[#00C4A7] text-black"
                                    >
                                        <option value="Resident">Resident</option>
                                        <option value="Visitor">Visitor</option>
                                    </select>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-sm font-semibold text-[#0B1F3A]">Unit Number</label>
                                    <input
                                        value={formState.unitNumber}
                                        onChange={(event) => setFormState((current) => ({ ...current, unitNumber: event.target.value }))}
                                        type="text"
                                        className="w-full rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-sm outline-none transition focus:border-[#00C4A7] text-black"
                                        placeholder="Optional for visitors"
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="text-sm font-semibold text-[#0B1F3A]">Plate Number</label>
                                <input
                                    required
                                    value={formState.plateNumber}
                                    onChange={(event) => setFormState((current) => ({ ...current, plateNumber: event.target.value }))}
                                    type="text"
                                    className="w-full rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-sm uppercase tracking-wider outline-none transition focus:border-[#00C4A7] text-black"
                                    placeholder="ABC 1234"
                                />
                            </div>

                            <div className="space-y-2">
                                <label className="text-sm font-semibold text-[#0B1F3A]">Notes</label>
                                <textarea
                                    value={formState.notes}
                                    onChange={(event) => setFormState((current) => ({ ...current, notes: event.target.value }))}
                                    rows={3}
                                    className="w-full rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-sm outline-none transition focus:border-[#00C4A7] text-black"
                                    placeholder="Optional notes for matching or enforcement"
                                />
                            </div>

                            <button
                                type="submit"
                                disabled={saving}
                                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B1F3A] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#09162A] disabled:cursor-not-allowed disabled:opacity-70"
                            >
                                <UserRoundPlus className="h-4 w-4" />
                                {saving ? "Saving..." : "Save Plate"}
                            </button>
                        </form>

                        <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                            <div className="flex items-center gap-2 text-sm font-semibold text-[#0B1F3A]">
                                <Database className="h-4 w-4 text-[#00C4A7]" />
                                Registered plates
                            </div>
                            <div className="mt-3 space-y-3">
                                {registry.length > 0 ? (
                                    registry.map((entry) => (
                                        <div key={entry.id} className="rounded-xl border border-[#E2E8F0] bg-white p-3">
                                            <div className="flex items-center justify-between gap-3">
                                                <div>
                                                    <p className="font-semibold text-[#0B1F3A]">{entry.full_name}</p>
                                                    <p className="text-xs text-[#64748B]">{entry.plate_number}</p>
                                                </div>
                                                <span className="rounded-full bg-[#00C4A7]/10 px-3 py-1 text-xs font-bold text-[#0B1F3A]">
                                                    {entry.resident_type}
                                                </span>
                                            </div>
                                            <p className="mt-2 text-xs text-[#64748B]">{entry.unit_number ?? "No unit listed"}</p>
                                        </div>
                                    ))
                                ) : (
                                    <p className="text-sm text-[#64748B]">No plates registered yet.</p>
                                )}
                            </div>
                        </div>

                        <div className="flex items-start gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-sm text-[#475569]">
                            <CalendarClock className="mt-0.5 h-4 w-4 text-[#00C4A7]" />
                            Matching is based on normalized plate numbers, so spacing and casing differences still resolve to the same vehicle.
                        </div>
                    </div>
                </section>
            </main>
        </div>
    );
}
