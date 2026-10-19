"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ServiceRequestRetention } from "@/components/ServiceRequestRetention";
import { VehicleLogRetention, type VehicleLogRetentionFields } from "@/components/VehicleLogRetention";
import { AlertTriangle, CalendarClock, Car, Database, Radio, RefreshCw, Search, Trash2, UserRoundPlus } from "lucide-react";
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
    movement_type: "entry" | "exit" | null;
    verification_status: "Pending" | "Approved" | "Rejected" | null;
    plate_owner: {
        full_name: string;
        resident_type: ResidentType;
        unit_number: string | null;
    } | null;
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
    verification_status: "Pending" | "Approved" | "Rejected";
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
    return value.trim().toUpperCase().replace(/[\s-]+/g, "");
}

function RegistrationErrorDialog({ title, message, onClose }: { title: string; message: string; onClose: () => void }) {
    const dialogRef = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        const dialog = dialogRef.current;
        dialog?.showModal();
        return () => dialog?.close();
    }, []);

    return (
        <dialog ref={dialogRef} onCancel={onClose} role="alertdialog" aria-labelledby="registration-error-title" aria-describedby="registration-error-message" className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl backdrop:bg-slate-950/50">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
                <AlertTriangle aria-hidden="true" size={24} />
            </div>
            <h2 id="registration-error-title" className="text-xl font-bold text-[#0B1F3A]">{title}</h2>
            <p id="registration-error-message" className="mt-3 break-words text-sm leading-6 text-slate-600">{message}</p>
            <p className="mt-3 text-sm text-slate-500">Your entered details have been kept so you can review and correct them.</p>
            <button autoFocus type="button" onClick={onClose} className="mt-6 w-full rounded-xl bg-[#0B1F3A] px-4 py-3 text-sm font-semibold text-white hover:bg-[#09162A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600">Back to registration</button>
        </dialog>
    );
}

export default function VehicleMonitoringPage() {
    const [logs, setLogs] = useState<PlateLogRecord[]>([]);
    const [registry, setRegistry] = useState<PlateRegistryRecord[]>([]);
    const [pendingRegistry, setPendingRegistry] = useState<PlateRegistryRecord[]>([]);
    const [registryTab, setRegistryTab] = useState<"residents" | "visitors" | "pending">("residents");
    const [loading, setLoading] = useState(true);
    const [canRemove, setCanRemove] = useState(false);
    const [removingId, setRemovingId] = useState<string | null>(null);
    const [notice, setNotice] = useState("");
    const [saving, setSaving] = useState(false);
    const [registrationError, setRegistrationError] = useState<{ title: string; message: string } | null>(null);
    const [error, setError] = useState("");
    const [searchQuery, setSearchQuery] = useState("");
    const [logsPage, setLogsPage] = useState(1);
    const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
    const [archiveView, setArchiveView] = useState(false);
    const loadSequence = useRef({ value: 0 });
    const [residents, setResidents] = useState<{ auth_user_id: string; full_name: string; unit: string }[]>([]);
    const [residentId, setResidentId] = useState("");
    const [residentError, setResidentError] = useState("");
    const [orPhoto, setOrPhoto] = useState<File | null>(null);
    const [crPhoto, setCrPhoto] = useState<File | null>(null);
    const [fileInputKey, setFileInputKey] = useState(0);
    useEffect(() => {
        let active = true;
        void (async () => {
            try {
                const response = await fetch('/api/vehicle-monitoring?resident_options=true', { cache: 'no-store' });
                const data = await response.json(); if (!response.ok) throw new Error(data.error);
                if (active) setResidents(data.residents || []);
            } catch { if (active) setResidentError('Resident accounts could not be loaded. Refresh the page to retry.'); }
        })();
        return () => { active = false; };
    }, []);
    const [formState, setFormState] = useState({
        fullName: "",
        residentType: "Visitor" as ResidentType,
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
                setRegistry((payload.registry ?? []).filter((entry: PlateRegistryRecord) => entry.verification_status === "Approved"));
                setPendingRegistry((payload.pending_registry ?? []).filter((entry: PlateRegistryRecord) => entry.verification_status === "Pending"));
                setCanRemove(payload.can_remove === true);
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
                log.movement_type ?? "",
                log.plate_owner?.full_name ?? "",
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
    const residentPlates = registry.filter(entry => entry.resident_type === "Resident");
    const visitorPlates = registry.filter(entry => entry.resident_type === "Visitor");
    const pendingResidentPlates = pendingRegistry.filter(entry => entry.resident_type === "Resident");
    const visibleRegistry = registryTab === "residents" ? residentPlates : registryTab === "visitors" ? visitorPlates : pendingResidentPlates;

    async function removePlate(entry: PlateRegistryRecord) {
        if (removingId || !window.confirm(`Remove ${entry.plate_number} from registered plates? It will stop matching this owner. Camera logs will be retained. The resident will need to submit again if it should be registered later.`)) return;
        const isPending = entry.verification_status === "Pending";
        setRemovingId(entry.id); setError(""); setNotice(`Removing ${entry.plate_number}...`);
        if (isPending) {
            setPendingRegistry(current => current.filter(row => row.id !== entry.id));
        } else {
            setRegistry(current => current.filter(row => row.id !== entry.id));
        }
        try {
            const controller = new AbortController();
            const timeoutId = window.setTimeout(() => controller.abort(), 10000);
            let response: Response;
            try {
                response = await fetch('/api/vehicle-monitoring', {
                    method: 'DELETE',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ id: entry.id, updated_at: entry.updated_at }),
                    signal: controller.signal,
                });
            } finally {
                window.clearTimeout(timeoutId);
            }
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Unable to remove registration.');
            setNotice(`${entry.plate_number} removed from registered plates.`);
        } catch (e) {
            if (isPending) {
                setPendingRegistry(current => [...current, entry]);
            } else {
                setRegistry(current => [...current, entry]);
            }
            setNotice("");
            setError(e instanceof DOMException && e.name === "AbortError"
                ? "Removing the registration timed out. Check that the database migration is applied, then try again."
                : e instanceof Error ? e.message : 'Unable to remove registration.');
        }
        finally { setRemovingId(null); }
    }

    const handleSavePlate = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setSaving(true);
        setRegistrationError(null);
        setNotice("");
        let duplicatePlate = false;

        try {
            const form = new FormData();
            form.set('full_name', formState.fullName); form.set('resident_type', formState.residentType);
            form.set('unit_number', formState.unitNumber); form.set('plate_number', normalizePlate(formState.plateNumber));
            form.set('notes', formState.notes);
            if (formState.residentType === 'Resident') {
                if (!residentId || !orPhoto || !crPhoto) throw new Error('Select a resident and attach both OR and CR photos.');
                form.set('resident_user_id', residentId); form.set('or', orPhoto); form.set('cr', crPhoto);
            }
            const response = await fetch("/api/vehicle-monitoring", { method: 'POST', body: form });

            const payload = await response.json();

            if (!response.ok) {
                duplicatePlate = response.status === 409;
                throw new Error(payload.error || "Unable to save plate registry entry.");
            }

            setNotice(formState.residentType === "Visitor" ? "Visitor plate saved and ready for camera matching." : "Resident registration submitted. Review it in User Management > Verify vehicles.");
            setRegistryTab(formState.residentType === "Visitor" ? "visitors" : "pending");
            setResidentId(""); setOrPhoto(null); setCrPhoto(null); setFileInputKey(value => value + 1);
            setFormState({ fullName: "", residentType: "Visitor", unitNumber: "", plateNumber: "", notes: "" });
            setBrokenImages({});
            await loadData();
        } catch (saveError) {
            const message = saveError instanceof Error ? saveError.message : "Unable to save plate registry entry.";
            setRegistrationError({ title: duplicatePlate ? "Plate already registered" : "Unable to register plate", message });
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
                                <p className="text-sm text-[#64748B]">Snapshot kept for future development, with registered owner details.</p>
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
                                        <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Name</th>
                                        <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Timestamp</th>
                                        <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Movement</th>
                                        <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Camera</th>
                                        <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Match</th>
                                        <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Retention</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#F1F5F9]">
                                    {loading ? (
                                        <tr>
                                            <td colSpan={8} className="py-12 text-center text-sm text-[#94A3B8]">
                                                Loading vehicle logs...
                                            </td>
                                        </tr>
                                    ) : error ? (
                                        <tr>
                                            <td colSpan={8} className="py-12 text-center text-sm text-red-600">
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
                                                <td className="px-6 py-4 text-sm font-medium text-[#475569]">{log.plate_owner?.full_name ?? "—"}</td>
                                                <td className="px-6 py-4 text-sm font-medium text-[#475569]">{formatDetectedAt(log.detected_at)}</td>
                                                <td className="px-6 py-4 text-sm font-semibold">
                                                    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${log.movement_type === "exit" ? "bg-amber-100 text-amber-700" : "bg-blue-100 text-blue-700"}`}>
                                                        {log.movement_type ? log.movement_type[0].toUpperCase() + log.movement_type.slice(1) : "Not recorded"}
                                                    </span>
                                                </td>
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
                                                        <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${log.verification_status === "Pending" ? "bg-amber-50 text-amber-800" : log.verification_status === "Rejected" ? "bg-red-50 text-red-700" : "bg-slate-100 text-slate-600"}`}>
                                                            {log.verification_status === "Pending" ? "Pending verification" : log.verification_status === "Rejected" ? "Registration rejected" : "Unregistered"}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-6 py-4"><VehicleLogRetention log={log} onChange={fields => {
                                                    setLogs(current => current.map(item => item.id === fields.id ? { ...item, ...fields } : item));
                                                }} /></td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr>
                                            <td colSpan={8} className="py-12 text-center text-sm font-medium text-[#94A3B8]">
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
                            <p className="text-sm text-[#64748B]">Visitors are saved immediately. Resident plates require an account, OR/CR and Admin verification.</p>
                        </div>

                        <form onSubmit={handleSavePlate} className="space-y-4">
                            {/* <p className="rounded-xl bg-teal-50 p-3 text-xs leading-5 text-teal-900">{formState.residentType === 'Visitor' ? 'Visitor records have no verification step or expiration. Enter the visitor name, plate and host/unit.' : 'Resident submissions stay Pending until Admin verifies their OR/CR.'}</p> */}
                            {formState.residentType === 'Resident' && <div className="space-y-2"><label htmlFor="plate-resident-account" className="text-sm font-semibold text-[#0B1F3A]">Resident account</label>
                                {residentError && <p role="alert" className="text-sm text-red-700">{residentError}</p>}
                                <select id="plate-resident-account" required value={residentId} disabled={saving} onChange={event => {
                                    const id = event.target.value; setResidentId(id); const resident = residents.find(row => row.auth_user_id === id);
                                    setFormState(current => ({ ...current, fullName: resident?.full_name || '', unitNumber: resident?.unit || '' }));
                                }} className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900"><option value="">Select a resident</option>{residents.map(row => <option key={row.auth_user_id} value={row.auth_user_id}>{row.full_name}{row.unit ? ` - ${row.unit}` : ''}</option>)}</select>
                            </div>}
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
                                    <label className="text-sm font-semibold text-[#0B1F3A]">{formState.residentType === "Visitor" ? "Host / unit" : "Unit / address"}</label>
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

                            {formState.residentType === 'Resident' && <div key={fileInputKey} className="space-y-3 rounded-xl border border-slate-200 p-3">
                                <p className="text-xs text-slate-500">Private OR/CR photos - JPG or PNG, up to 5 MB each.</p>
                                {[{ label: 'Official Receipt (OR)', setter: setOrPhoto }, { label: 'Certificate of Registration (CR)', setter: setCrPhoto }].map(field => <label key={field.label} className="block text-sm font-semibold text-slate-700">{field.label}<input required disabled={saving} type="file" accept="image/jpeg,image/png" onChange={event => field.setter(event.target.files?.[0] || null)} className="mt-2 block w-full text-xs file:mr-2 file:rounded-lg file:border-0 file:bg-teal-50 file:p-2 file:text-teal-800" /></label>)}
                            </div>}

                            <button
                                type="submit"
                                disabled={saving}
                                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B1F3A] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#09162A] disabled:cursor-not-allowed disabled:opacity-70"
                            >
                                <UserRoundPlus className="h-4 w-4" />
                                {saving ? "Saving..." : formState.residentType === "Visitor" ? "Save visitor plate" : "Submit resident for verification"}
                            </button>
                        </form>

                        <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                            <div className="flex items-center gap-2 text-sm font-semibold text-[#0B1F3A]">
                                <Database className="h-4 w-4 text-[#00C4A7]" />
                                Registered plates
                            </div>
                            <p className="mt-2 text-xs leading-5 text-slate-500">Approved resident plates and saved visitor plates are used for owner matching. Resident submissions remain Pending until reviewed.</p>
                            <div className="mt-3 flex flex-wrap gap-1 rounded-xl bg-white p-1" role="tablist" aria-label="Plate registration category">
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={registryTab === "residents"}
                                    onClick={() => setRegistryTab("residents")}
                                    className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${registryTab === "residents" ? "bg-[#0B1F3A] text-white" : "text-[#64748B] hover:bg-[#F1F5F9]"}`}
                                >
                                    Residents ({residentPlates.length})
                                </button>
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={registryTab === "visitors"}
                                    onClick={() => setRegistryTab("visitors")}
                                    className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${registryTab === "visitors" ? "bg-[#0B1F3A] text-white" : "text-[#64748B] hover:bg-[#F1F5F9]"}`}
                                >
                                    Visitors ({visitorPlates.length})
                                </button>
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={registryTab === "pending"}
                                    onClick={() => setRegistryTab("pending")}
                                    className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${registryTab === "pending" ? "bg-amber-500 text-white" : "text-[#64748B] hover:bg-[#F1F5F9]"}`}
                                >
                                    Pending ({pendingResidentPlates.length})
                                </button>
                            </div>
                            {notice && <p role="status" className="mt-3 rounded-lg bg-teal-50 p-3 text-sm text-teal-800">{notice}</p>}
                            <div className="mt-3 space-y-3">
                                {visibleRegistry.length > 0 ? (
                                    visibleRegistry.map((entry) => (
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
                                            {canRemove && <button type="button" disabled={removingId !== null} onClick={() => void removePlate(entry)} aria-label={`Remove ${registryTab === "pending" ? "pending " : ""}registered plate ${entry.plate_number}`} className="mt-3 inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-40"><Trash2 size={14} />{removingId === entry.id ? "Removing..." : "Remove"}</button>}
                                            <span className={`mt-2 inline-flex rounded-full px-3 py-1 text-xs font-semibold ${entry.verification_status === "Approved" ? "bg-emerald-50 text-emerald-800" : entry.verification_status === "Rejected" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800"}`}>
                                                {entry.resident_type === "Visitor" ? "Visitor - saved" : entry.verification_status === "Approved" ? "Approved" : entry.verification_status === "Rejected" ? "Rejected" : "Pending verification"}
                                            </span>
                                        </div>
                                    ))
                                ) : (
                                    <p className="text-sm text-[#64748B]">{registryTab === "residents" ? "No approved resident plates yet." : registryTab === "visitors" ? "No visitor plates saved yet." : "No resident plates awaiting verification."}</p>
                                )}
                            </div>
                        </div>

                        <div className="flex items-start gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-sm text-[#475569]">
                            <CalendarClock className="mt-0.5 h-4 w-4 text-[#00C4A7]" />
                            Owner matching uses approved registrations and ignores plate spacing, hyphens and letter casing.
                        </div>
                    </div>
                </section>
            </main>
            {registrationError && <RegistrationErrorDialog {...registrationError} onClose={() => setRegistrationError(null)} />}
        </div>
    );
}
