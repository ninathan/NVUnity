"use client";

import IncidentLinks from '@/components/IncidentLinks';
import EmployeeUpdateReviews from '@/components/EmployeeUpdateReviews';
import IncidentResponderAssignment from '@/components/IncidentResponderAssignment';
import IncidentReportPdfActions from "@/components/IncidentReportPdfActions";

import CancellationRequestsPanel from "@/components/CancellationRequestsPanel";
import CancellationReasonModal from "@/components/CancellationReasonModal";
import IncidentResolutionModal from "@/components/IncidentResolutionModal";
import { ServiceRequestRetention } from "@/components/ServiceRequestRetention";
import { IncidentRetentionDetails, type IncidentRetentionFields } from "@/components/IncidentRetentionDetails";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Search, Funnel, Download, MapPinned, X, LocateFixed, ClipboardList, AlertTriangle, RefreshCw } from "lucide-react";
import { Sidebar } from "@/components/sideBarAd";
import { searchBar as Searchbar } from "@/components/searchBar";

type IncidentStatus = "Received" | "In Progress" | "Completed" | "Cancelled";

interface IncidentReport extends IncidentRetentionFields {
    id: string;
    incident_code: string;
    incident_type: string;
    occurred_at: string;
    location: string;
    location_coordinates: string | null;
    description: string;
    photos: string[];
    status: IncidentStatus;
    cancellation_reason: string | null;
    created_by: string | null;
    is_anonymous?: boolean;
    reporter_label: string;
    created_at: string;
}

type ParsedCoordinates = { latitude: number; longitude: number };

const statusStyles: Record<IncidentStatus, { bg: string; text: string; dot: string }> = {
    Received: { bg: "bg-[#FFFBEB]", text: "text-[#B45309]", dot: "bg-[#D97706]" },
    "In Progress": { bg: "bg-[#E0F2FE]", text: "text-[#0369A1]", dot: "bg-[#0284C7]" },
    Completed: { bg: "bg-[#ECFDF5]", text: "text-[#047857]", dot: "bg-[#10B981]" },
    Cancelled: { bg: "bg-[#FEE2E2]", text: "text-[#B91C1C]", dot: "bg-[#EF4444]" },
};

const ITEMS_PER_PAGE = 5;

const statusFilters = [
    { label: "All", value: "" },
    { label: "Received", value: "Received" },
    { label: "In Progress", value: "In Progress" },
    { label: "Resolved", value: "Completed" },
    { label: "Cancelled", value: "Cancelled" },
]

const statusOptions: IncidentStatus[] = ["Received", "In Progress", "Completed", "Cancelled"];

function formatDateTime(value: string) {
    return new Date(value).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
    });
}

function parseCoordinates(value: string | null): ParsedCoordinates | null {
    if (!value) return null;

    const trimmed = value.trim();

    try {
        const parsed = JSON.parse(trimmed) as unknown;
        if (Array.isArray(parsed) && parsed.length >= 2) {
            const latitude = Number(parsed[0]);
            const longitude = Number(parsed[1]);
            if (Number.isFinite(latitude) && Number.isFinite(longitude)) return { latitude, longitude };
        }

        if (parsed && typeof parsed === "object") {
            const candidate = parsed as Record<string, unknown>;
            const latitude = Number(candidate.latitude ?? candidate.lat ?? candidate.y);
            const longitude = Number(candidate.longitude ?? candidate.lng ?? candidate.lon ?? candidate.x);
            if (Number.isFinite(latitude) && Number.isFinite(longitude)) return { latitude, longitude };
        }
    } catch {
        // fall through
    }

    const wktMatch = trimmed.match(/POINT\s*\(\s*([\d.-]+)\s+([\d.-]+)\s*\)/i);
    if (wktMatch) {
        const longitude = Number(wktMatch[1]);
        const latitude = Number(wktMatch[2]);
        if (Number.isFinite(latitude) && Number.isFinite(longitude)) return { latitude, longitude };
    }

    const commaParts = trimmed.replace(/[()]/g, "").split(",").map((part) => part.trim());
    if (commaParts.length >= 2) {
        const latitude = Number(commaParts[0]);
        const longitude = Number(commaParts[1]);
        if (Number.isFinite(latitude) && Number.isFinite(longitude)) return { latitude, longitude };
    }

    return null;
}

function mapPosition(coordinates: ParsedCoordinates | null) {
    if (!coordinates) {
        return { x: 50, y: 50, label: "No coordinates stored" };
    }

    const x = Math.max(10, Math.min(90, ((coordinates.longitude + 180) / 360) * 100));
    const y = Math.max(10, Math.min(90, (1 - (coordinates.latitude + 90) / 180) * 100));

    return { x, y, label: `${coordinates.latitude.toFixed(6)}, ${coordinates.longitude.toFixed(6)}` };
}

function extractPhotos(value: unknown) {
    if (!Array.isArray(value)) return [] as string[];

    return value
        .map((entry) => {
            if (typeof entry === "string") return entry;
            if (entry && typeof entry === "object") {
                const candidate = entry as Record<string, unknown>;
                const url = candidate.url ?? candidate.path ?? candidate.name ?? candidate.filePath ?? candidate.filename;
                return typeof url === "string" ? url : "";
            }
            return "";
        })
        .filter(Boolean);
}

export default function Page() {
    const [searchQuery, setSearchQuery] = useState("");
    const [incidents, setIncidents] = useState<IncidentReport[]>([]);
    const [selectedIncident, setSelectedIncident] = useState<IncidentReport | null>(null);
    const [mapIncident, setMapIncident] = useState<IncidentReport | null>(null);
    const [loading, setLoading] = useState(true);
    const [savingId, setSavingId] = useState<string | null>(null);
    const [error, setError] = useState("");
    const [statusFilter, setStatusFilter] = useState<string>("");
    const [currentPage, setCurrentPage] = useState(1);
    const [pendingCancellation, setPendingCancellation] = useState<IncidentReport | null>(null);
    const [cancellationError, setCancellationError] = useState("");
    const [resolutionIncident, setResolutionIncident] = useState<(IncidentReport & { responderUpdateId?: string }) | null>(null);
    const [archiveView, setArchiveView] = useState(false);
    const loadSequence = useRef({ value: 0 });

    const loadIncidents = useCallback(async () => {
        const sequence = ++loadSequence.current.value;

        try {
            const response = await fetch(`/api/incident-reports?archived=${archiveView}`, { cache: "no-store" });
            const payload = await response.json();

            if (!response.ok) {
                throw new Error(payload.error || "Unable to load incident reports.");
            }

            if (sequence === loadSequence.current.value) {
                setIncidents(Array.isArray(payload.incidents) ? payload.incidents : []);
                setError('');
            }
        } catch (fetchError) {
            const message = fetchError instanceof Error ? fetchError.message : "Unable to load incident reports.";
            if (sequence === loadSequence.current.value) setError(message);
        } finally {
            if (sequence === loadSequence.current.value) setLoading(false);
        }
    }, [archiveView]);

    useEffect(() => {
        const sequenceState = loadSequence.current;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- The loader updates state only after the asynchronous fetch finishes.
        void loadIncidents();

        const interval = window.setInterval(() => {
            void loadIncidents();
        }, 15000);

        return () => { window.clearInterval(interval); sequenceState.value++; };
    }, [loadIncidents]);

    const filteredIncidents = useMemo(() => {
        const query = searchQuery.trim().toLowerCase();

        return incidents.filter((incident) => {
            const matchesStatus = !statusFilter || incident.status === statusFilter;
            const matchesSearch = !query || [
                incident.incident_code,
                incident.incident_type,
                incident.reporter_label,
                incident.location,
                incident.status,
                incident.description,
                incident.location_coordinates ?? "",
            ]
                .map((value) => String(value).toLowerCase())
                .some((value) => value.includes(query));

            return matchesStatus && matchesSearch;
        });
    }, [incidents, searchQuery, statusFilter]);

    const totals = useMemo(() => ({
        total: incidents.length,
        received: incidents.filter((incident) => incident.status === "Received").length,
        active: incidents.filter((incident) => incident.status === "In Progress").length,
        resolved: incidents.filter((incident) => incident.status === "Completed").length,
    }), [incidents]);

    const totalPages = Math.max(1, Math.ceil(filteredIncidents.length / ITEMS_PER_PAGE));
    const safeCurrentPage = Math.min(currentPage, totalPages);
    const paginatedIncidents = filteredIncidents.slice((safeCurrentPage - 1) * ITEMS_PER_PAGE, safeCurrentPage * ITEMS_PER_PAGE);

    if (currentPage !== safeCurrentPage) {
        setCurrentPage(safeCurrentPage);
    }

    const updateStatus = async (incidentId: string, nextStatus: IncidentStatus, reason?: string) => {
        if (nextStatus === "Completed") {
            const incident = incidents.find(item => item.id === incidentId);
            if (incident) setResolutionIncident(incident);
            return;
        }
        if (nextStatus === "Cancelled" && !reason) {
            const incident = incidents.find(item => item.id === incidentId);
            if (incident && incident.status !== "Cancelled") { setPendingCancellation(incident); setCancellationError(""); }
            return;
        }
        const previous = incidents;
        const optimistic = incidents.map((incident) => incident.id === incidentId ? { ...incident, status: nextStatus } : incident);
        if (nextStatus !== "Cancelled") {
            setIncidents(optimistic);
            setSelectedIncident((current) => (current?.id === incidentId ? { ...current, status: nextStatus } : current));
            setMapIncident((current) => (current?.id === incidentId ? { ...current, status: nextStatus } : current));
        }
        setSavingId(incidentId);
        setError("");

        try {
            const response = await fetch(`/api/incident-reports/${incidentId}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status: nextStatus, cancellation_reason: reason }),
            });

            const payload = await response.json();

            if (!response.ok) {
                throw new Error(payload.error || "Unable to update incident status.");
            }

            if (payload.incident) {
                setIncidents((current) => current.map((incident) => incident.id === incidentId ? payload.incident : incident));
                setSelectedIncident((current) => (current?.id === incidentId ? payload.incident : current));
                setMapIncident((current) => (current?.id === incidentId ? payload.incident : current));
            }
            setPendingCancellation(null);
            setCancellationError("");
        } catch (updateError) {
            setIncidents(previous);
            const message = updateError instanceof Error ? updateError.message : "Unable to update incident status.";
            setError(message);
            if (nextStatus === "Cancelled") setCancellationError(message);
        } finally {
            setSavingId(null);
        }
    };

    return (
        <div className="flex min-h-screen bg-white">
            <Sidebar />

            <main className="flex-1 space-y-8 p-10">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="space-y-1">
                        <h1 className="text-4xl font-bold text-[#0B1F3A]">Incident Reports</h1>
                        <p className="text-xl text-[#64748B]">Synced from Supabase. Update status, inspect details, and review the mobile-app coordinates used for geofencing.</p>
                    </div>

                    <div className="flex gap-4">
                        <button type="button" onClick={() => void loadIncidents()} className="flex items-center gap-2 rounded-lg bg-[#00C4A7] px-4 py-2 text-white transition-colors hover:bg-[#00A88E]">
                            <RefreshCw className="h-5 w-5" />
                            <span>Refresh</span>
                        </button>
                        <button className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F3F4F6] px-4 py-2 text-[#0B1F3A] transition-colors hover:bg-[#E2E8F0]">
                            <Funnel className="h-5 w-5" />
                            <span>Filter</span>
                        </button>
                        <button className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F3F4F6] px-4 py-2 text-[#0B1F3A] transition-colors hover:bg-[#E2E8F0]">
                            <Download className="h-5 w-5" />
                            <span>Export</span>
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
                    <MetricCard label="Total Incidents" value={totals.total} />
                    <MetricCard label="Received" value={totals.received} />
                    <MetricCard label="In Progress" value={totals.active} />
                    <MetricCard label="Completed" value={totals.resolved} />
                </div>

                <ServiceRequestRetention module="incident-reports" archived={archiveView} onViewChange={value => {
                    if (value === archiveView) return;
                    setArchiveView(value); setCurrentPage(1); setLoading(true); setIncidents([]); setSelectedIncident(null); setMapIncident(null);
                }} />
                {/* {!archiveView && <EmployeeUpdateReviews source="incident" onReviewed={() => {}} onApprove={update => {
                    const incident = incidents.find(item => item.id === update.request_id);
                    if (incident) setResolutionIncident({ ...incident, responderUpdateId: update.id });
                }} />} */}
                <CancellationRequestsPanel type="incident" onReviewed={request => {
                    if (request.status !== "Approved") return;
                    setIncidents(current => current.map(item => item.id === request.target_id ? { ...item, status: "Cancelled", cancellation_reason: request.review_note || request.reason } : item));
                    setSelectedIncident(current => current?.id === request.target_id ? { ...current, status: "Cancelled", cancellation_reason: request.review_note || request.reason } : current);
                    setMapIncident(current => current?.id === request.target_id ? { ...current, status: "Cancelled", cancellation_reason: request.review_note || request.reason } : current);
                }} />

                <section className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
                    {/* top */}
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        {/* Search bar */}
                        <div className="relative w-full max-w-xl">
                            <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#94A3B8]" />
                            <input
                                value={searchQuery}
                                onChange={(event) => { setSearchQuery(event.target.value); setCurrentPage(1); }}
                                type="text"
                                placeholder="Search by code, name, unit, facility, or date"
                                className="w-full rounded-xl border border-[#E2E8F0] bg-white py-3 pl-11 pr-4 text-sm text-[#0B1F3A] outline-none transition focus:border-[#00C4A7]"
                            />
                        </div>
                        {/* Status filter */}
                        <div className="flex flex-wrap gap-2">
                            {statusFilters.map((filter) => (
                                <button
                                    key={filter.value}
                                    onClick={() => { setStatusFilter(filter.value); setCurrentPage(1); }}
                                    className={`rounded-lg border px-4 py-2 text-sm font-medium transition-colors ${statusFilter === filter.value
                                            ? 'border-[#00C4A7] bg-[#00C4A7] text-white'
                                            : 'border-[#E2E8F0] bg-[#F3F4F6] text-[#0B1F3A] hover:bg-[#E2E8F0]'
                                        }`}
                                >
                                    <Funnel className="inline-block h-4 w-4 mr-1" />
                                    {filter.label}
                                </button>
                            ))}
                        </div>
                    </div>
                    {/* bottom */}
                    <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-sm">
                        <div className="overflow-x-auto">
                            <table className="w-full border-collapse text-left">
                                <thead>
                                    <tr className="border-b border-[#E2E8F0] bg-[#E2E8F0]/30">
                                        <th className="px-6 py-4 text-sm font-semibold text-[#0B1F3A]">Incident ID</th>
                                        <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Type</th>
                                        <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Reported By</th>
                                        <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Location</th>
                                        <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Occurred</th>
                                        <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Status</th>
                                        <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#F1F5F9]">
                                    {loading ? (
                                        <tr>
                                            <td colSpan={7} className="py-12 text-center text-sm text-[#94A3B8]">Loading incident reports...</td>
                                        </tr>
                                    ) : paginatedIncidents.length > 0 ? (
                                        paginatedIncidents.map((incident) => {
                                            const statusStyle = statusStyles[incident.status];

                                            return (
                                                <tr key={incident.id} className="transition-colors hover:bg-[#F8FAFC]/80">
                                                    <td className="px-6 py-4.5 text-sm font-semibold text-[#0B1F3A]">{incident.incident_code}</td>
                                                    <td className="px-6 py-4.5 text-sm font-medium text-[#475569]">
                                                        <button type="button" onClick={() => setSelectedIncident(incident)} className="text-left font-medium text-[#0B1F3A] hover:text-[#00A88E]">
                                                            {incident.incident_type}
                                                        </button>
                                                        <p className="text-xs text-[#64748B]">Created {formatDateTime(incident.created_at)}</p>
                                                    </td>
                                                    <td className="px-6 py-4.5 text-sm font-medium text-[#475569]">{incident.reporter_label}</td>
                                                    <td className="px-6 py-4.5 text-sm font-semibold text-[#475569]">{incident.location}</td>
                                                    <td className="px-6 py-4.5 text-sm font-medium text-[#64748B]">{formatDateTime(incident.occurred_at)}</td>
                                                    <td className="px-6 py-4.5">
                                                        <select
                                                            value={incident.status}
                                                            onChange={(event) => void updateStatus(incident.id, event.target.value as IncidentStatus)}
                                                            disabled={savingId === incident.id}
                                                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold outline-none ${statusStyle.bg} ${statusStyle.text}`}
                                                        >
                                                            {statusOptions.map((statusOption) => <option key={statusOption} value={statusOption}>{statusOption === "Completed" ? incident.status === "Completed" ? "Resolved" : "Resolve" : statusOption}</option>)}
                                                        </select>
                                                    </td>
                                                    <td className="px-6 py-4.5">
                                                        <div className="flex flex-wrap gap-2">
                                                            <button type="button" onClick={() => setSelectedIncident(incident)} className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0B1F3A] transition-colors hover:bg-[#F8FAFC]">
                                                                <ClipboardList className="h-3.5 w-3.5" />
                                                                Details
                                                            </button>
                                                            <button type="button" onClick={() => setMapIncident(incident)} className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0B1F3A] transition-colors hover:bg-[#F8FAFC]">
                                                                <MapPinned className="h-3.5 w-3.5" />
                                                                Geofence
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    ) : (
                                        <tr>
                                            <td colSpan={7} className="py-12 text-center text-sm font-medium text-[#94A3B8]">No matching incident reports found.</td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {filteredIncidents.length > 0 && (
                            <div className="flex flex-col gap-3 border-t border-[#E2E8F0] bg-[#F8FAFC] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                                <p className="text-sm text-[#64748B]">
                                    Showing {(safeCurrentPage - 1) * ITEMS_PER_PAGE + 1} to {Math.min(safeCurrentPage * ITEMS_PER_PAGE, filteredIncidents.length)} of {filteredIncidents.length}
                                </p>

                                <div className="flex flex-wrap items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                                        disabled={safeCurrentPage === 1}
                                        className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-medium text-[#0B1F3A] disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                        Previous
                                    </button>

                                    {Array.from({ length: totalPages }, (_, index) => index + 1).map((page) => (
                                        <button
                                            key={page}
                                            type="button"
                                            onClick={() => setCurrentPage(page)}
                                            className={`h-9 w-9 rounded-lg border text-sm font-semibold ${safeCurrentPage === page ? 'border-[#00C4A7] bg-[#00C4A7] text-white' : 'border-[#E2E8F0] bg-white text-[#0B1F3A]'}`}
                                        >
                                            {page}
                                        </button>
                                    ))}

                                    <button
                                        type="button"
                                        onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
                                        disabled={safeCurrentPage === totalPages}
                                        className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-medium text-[#0B1F3A] disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                        Next
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </section>


                {error && <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
                {/* table area */}

            </main>

            {selectedIncident && (
                <DetailsModal key={selectedIncident.id}
                    onOpenRelated={async id => {
                        try {
                            const response = await fetch(`/api/incident-reports/${id}`, { cache: 'no-store' });
                            const result = await response.json(); if (!response.ok) throw new Error(result.error);
                            setSelectedIncident(result.incident);
                        } catch (e) { setError(e instanceof Error ? e.message : 'Unable to open incident.'); }
                    }}
                    onLinksChanged={() => {
                        void loadIncidents();
                        const id = selectedIncident.id;
                        void (async () => {
                            try {
                                const response = await fetch(`/api/incident-reports/${id}`, { cache: 'no-store' });
                                const result = await response.json(); if (!response.ok) throw new Error(result.error);
                                setSelectedIncident(current => current?.id === id ? result.incident : current);
                            } catch (e) { setError(e instanceof Error ? e.message : 'Refresh incident details to see the latest status.'); }
                        })();
                    }}
                    incident={selectedIncident}
                    onClose={() => setSelectedIncident(null)}
                    onChangeStatus={updateStatus}
                    onOpenGeofence={setMapIncident}
                    onOpenResolution={(incident, responderUpdateId) => setResolutionIncident({ ...incident, responderUpdateId })}
                    savingId={savingId}
                    onRetentionChange={fields => {
                        setIncidents(current => current.map(item => item.id === fields.id ? { ...item, ...fields } : item));
                        setSelectedIncident(current => current?.id === fields.id ? { ...current, ...fields } : current);
                    }}
                    onReviewed={request => {
                        if (request.status !== "Approved") return;
                        setIncidents(current => current.map(item => item.id === request.target_id ? { ...item, status: "Cancelled", cancellation_reason: request.review_note || request.reason } : item));
                        setSelectedIncident(current => current?.id === request.target_id ? { ...current, status: "Cancelled", cancellation_reason: request.review_note || request.reason } : current);
                    }}
                />
            )}

            {mapIncident && !selectedIncident && (
                <GeofenceModal incident={mapIncident} onClose={() => setMapIncident(null)} onOpenDetails={setSelectedIncident} />
            )}
            {pendingCancellation && <CancellationReasonModal reference={pendingCancellation.incident_code} saving={savingId === pendingCancellation.id} error={cancellationError} onClose={() => setPendingCancellation(null)} onConfirm={reason => void updateStatus(pendingCancellation.id, "Cancelled", reason)} />}
            {resolutionIncident && <IncidentResolutionModal key={`${resolutionIncident.id}:${resolutionIncident.responderUpdateId || "manual"}`} responderUpdateId={resolutionIncident.responderUpdateId} incident={resolutionIncident} onClose={() => setResolutionIncident(null)} onResolved={() => {
                setIncidents(current => current.map(item => item.id === resolutionIncident.id ? { ...item, status: "Completed" } : item));
                setSelectedIncident(current => current?.id === resolutionIncident.id ? { ...current, status: "Completed" } : current);
                setMapIncident(current => current?.id === resolutionIncident.id ? { ...current, status: "Completed" } : current);
                setResolutionIncident(current => current ? { ...current, status: "Completed" } : current);
                void loadIncidents();
            }} />}
        </div>
    );
}

function MetricCard({ label, value }: { label: string; value: number }) {
    return (
        <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-6 shadow-sm">
            <p className="text-sm font-medium text-[#94A3B8]">{label}</p>
            <h3 className="mt-1 text-2xl font-bold text-[#0B1F3A]">{value}</h3>
        </div>
    );
}

function DetailsModal({ incident, onClose, onChangeStatus, onOpenGeofence, onOpenResolution, savingId, onReviewed, onRetentionChange, onOpenRelated, onLinksChanged }: {
    onOpenRelated: (id: string) => void;
    onLinksChanged: () => void;
    onRetentionChange: (fields: IncidentRetentionFields) => void;
    incident: IncidentReport;
    onClose: () => void;
    onChangeStatus: (id: string, status: IncidentStatus) => Promise<void>;
    onOpenGeofence: (incident: IncidentReport) => void;
    onOpenResolution: (incident: IncidentReport, responderUpdateId?: string) => void;
    savingId: string | null;
    onReviewed: (request: import("@/lib/cancellation").CancellationRequest) => void;
}) {
    const [primaryLink, setPrimaryLink] = useState<string | null>(null);
    const coordinates = parseCoordinates(incident.location_coordinates);
    const position = mapPosition(coordinates);
    const statusStyle = statusStyles[incident.status];

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4" onClick={onClose}>
            <div className="max-h-[90vh] w-full max-w-6xl overflow-y-auto rounded-3xl bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
                <div className="flex items-start justify-between border-b border-[#E2E8F0] p-6">
                    <div>
                        <div className="flex items-center gap-3">
                            <h2 className="text-2xl font-bold text-[#0B1F3A]">{incident.incident_code}</h2>
                            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${statusStyle.bg} ${statusStyle.text}`}>
                                <span className={`h-1.5 w-1.5 rounded-full ${statusStyle.dot}`} />
                                {incident.status}
                            </span>
                        </div>
                        <p className="mt-1 text-sm text-[#64748B]">{incident.incident_type}</p>
                    </div>
                    <button type="button" onClick={onClose} className="rounded-full border border-[#E2E8F0] p-2 text-[#64748B] transition-colors hover:bg-[#F8FAFC] hover:text-[#0B1F3A]">
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <div className="grid gap-6 p-6 lg:grid-cols-[1.15fr_0.85fr]">
                    <div className="space-y-6">
                        <IncidentLinks incidentId={incident.id} status={incident.status} archived={!!incident.archived_at} onOpen={onOpenRelated} onChanged={onLinksChanged} onGroupLoaded={setPrimaryLink} />
                        {!primaryLink && <><EmployeeUpdateReviews key={`updates:${incident.id}:${incident.status}`} requestId={incident.id} source="incident" onReviewed={() => {}} onApprove={update => onOpenResolution(incident, update.id)} />
                        <IncidentResponderAssignment key={`responder:${incident.id}`} incidentId={incident.id} status={incident.status} archived={!!incident.archived_at} /></>}
                        <IncidentRetentionDetails key={incident.id} incident={incident} onChange={onRetentionChange} />
                        <div className="grid gap-4 sm:grid-cols-2">
                            <InfoCard label={incident.is_anonymous && incident.created_by ? "Anonymous reporter · Super Admin only" : "Reported By"} value={incident.reporter_label} />
                            <InfoCard label="Created By" value={incident.created_by ?? (incident.is_anonymous ? "Anonymous resident" : "System / mobile app")} />
                            <InfoCard label="Occurred At" value={formatDateTime(incident.occurred_at)} />
                            <InfoCard label="Location" value={incident.location} />
                        </div>

                        <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                            <h3 className="text-sm font-semibold uppercase tracking-wider text-[#64748B]">Description</h3>
                            <p className="mt-2 text-sm leading-6 text-[#0B1F3A]">{incident.description}</p>
                        </div>


                        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
                            <div className="flex flex-wrap gap-2">
                                {statusOptions.map((statusOption) => (
                                    <button
                                        key={statusOption}
                                        type="button"
                                        onClick={() => void onChangeStatus(incident.id, statusOption)}
                                        disabled={!!primaryLink || (savingId === incident.id && statusOption === incident.status)}
                                        className={`rounded-full border px-3 py-2 text-xs font-bold transition-colors ${statusOption === incident.status ? `${statusStyles[statusOption].bg} ${statusStyles[statusOption].text}` : "border-[#E2E8F0] bg-white text-[#0B1F3A] hover:bg-[#F8FAFC]"}`}
                                    >
                                        {statusOption === "Completed" ? incident.status === "Completed" ? "Resolved" : "Resolve" : statusOption}
                                    </button>
                                ))}
                            </div>
                            <div className="mt-3 text-sm text-[#64748B]">Choosing Resolve opens the incident report form before the status changes.</div>
                        </div>

                        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
                            <h3 className="text-sm font-semibold uppercase tracking-wider text-[#64748B]">HOA Incident Report</h3>
                            <p className="mt-2 text-sm text-slate-600">Complete the separate report form, generate its PDF, and email it to the reporter.</p>
                            <button type="button" disabled={!!primaryLink} onClick={() => onOpenResolution(incident)} className="mt-3 rounded-lg bg-[#0B1F3A] px-4 py-2 text-sm font-semibold text-white">
                                {incident.status === "Completed" ? "View or email report" : "Prepare resolution report"}
                            </button>
                            <IncidentReportPdfActions key={incident.id} incidentId={incident.id} />
                        </div>

                        <div className="rounded-2xl border border-[#E2E8F0] bg-[#0B1F3A] p-5 text-white shadow-sm">
                            <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-white/70">
                                <AlertTriangle className="h-4 w-4" />
                                Geofencing View
                            </div>
                            <div className="mt-3 flex items-center justify-between text-sm text-white/80">
                                <span>{incident.location}</span>
                                <button type="button" onClick={() => onOpenGeofence(incident)} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-bold hover:bg-white/15">
                                    <MapPinned className="h-3.5 w-3.5" />
                                    Open View
                                </button>
                            </div>

                            <div className="relative mt-4 h-80 overflow-hidden rounded-3xl border border-white/10 bg-[radial-gradient(circle_at_top,rgba(0,196,167,0.25),transparent_45%),linear-gradient(180deg,#123153,#07111D)]">
                                <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.06)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.06)_1px,transparent_1px)] bg-size-[36px_36px] opacity-30" />
                                <div className="absolute rounded-full border border-dashed border-cyan-300/40 bg-cyan-400/10" style={{ left: `calc(${position.x}% - 60px)`, top: `calc(${position.y}% - 60px)`, width: "120px", height: "120px" }} />
                                <div className="absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#00C4A7] shadow-[0_0_0_8px_rgba(0,196,167,0.2)]" style={{ left: `${position.x}%`, top: `${position.y}%` }} />
                                <div className="absolute left-4 top-4 rounded-xl bg-black/30 px-3 py-2 text-xs text-white/85 backdrop-blur">
                                    <p className="font-semibold">Mobile app location</p>
                                    <p>{coordinates ? position.label : "Awaiting coordinate payload"}</p>
                                </div>
                            </div>

                            <div className="mt-4 flex items-start gap-3 rounded-2xl bg-white/10 p-4 text-sm text-white/80">
                                <LocateFixed className="mt-0.5 h-5 w-5 text-[#00C4A7]" />
                                The marker is centered from the mobile app location payload stored in Supabase.
                            </div>
                        </div>
                    </div>

                    <div className="space-y-6">
                        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
                            <h3 className="text-sm font-semibold uppercase tracking-wider text-[#64748B]">Photos</h3>
                            <div className="mt-3 grid gap-3 sm:grid-cols-2">
                                {incident.photos.length > 0 ? incident.photos.map((photo, index) => (
                                    <a key={`${photo}-${index}`} href={photo} target="_blank" rel="noopener noreferrer" aria-label={`Open incident photo ${index + 1} in a new tab`} className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-600">
                                        <img src={photo} alt={`${incident.incident_type} photo ${index + 1}`} className="h-44 w-full cursor-zoom-in rounded-xl object-cover transition group-hover:opacity-90" />
                                        <span className="mt-1 block text-xs font-semibold text-teal-700">View full image ↗</span>
                                    </a>
                                )) : (
                                    <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] text-sm text-[#94A3B8]">No photos attached</div>
                                )}
                            </div>
                        </div>

                        <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 shadow-sm">
                            <h3 className="text-sm font-semibold uppercase tracking-wider text-[#64748B]">Location Details</h3>
                            <div className="mt-3 space-y-2 text-sm text-[#0B1F3A]">
                                <p><strong>Location:</strong> {incident.location}</p>
                                <p><strong>Coordinates:</strong> {coordinates ? position.label : incident.location_coordinates ?? "Not provided"}</p>
                                <p><strong>Database row:</strong> {incident.id}</p>
                            </div>
                        </div>
                        {incident.status === "Cancelled" && incident.cancellation_reason && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"><strong>Cancellation reason:</strong> {incident.cancellation_reason}</div>}
                        <CancellationRequestsPanel type="incident" targetId={incident.id} onReviewed={onReviewed} />
                    </div>
                </div>
            </div>
        </div>
    );
}

function GeofenceModal({ incident, onClose, onOpenDetails }: {
    incident: IncidentReport;
    onClose: () => void;
    onOpenDetails: (incident: IncidentReport) => void;
}) {
    const coordinates = parseCoordinates(incident.location_coordinates);
    const position = mapPosition(coordinates);
    const mapSrc = coordinates
        ? `https://www.openstreetmap.org/export/embed.html?layer=mapnik&marker=${coordinates.latitude}%2C${coordinates.longitude}&bbox=${coordinates.longitude - 0.004}%2C${coordinates.latitude - 0.004}%2C${coordinates.longitude + 0.004}%2C${coordinates.latitude + 0.004}`
        : null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4" onClick={onClose}>
            <div className="w-full max-w-4xl rounded-3xl bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
                <div className="flex items-start justify-between border-b border-[#E2E8F0] p-6">
                    <div>
                        <h2 className="text-2xl font-bold text-[#0B1F3A]">Geofencing View</h2>
                        <p className="mt-1 text-sm text-[#64748B]">Live map for {incident.incident_code}</p>
                    </div>
                    <button type="button" onClick={onClose} className="rounded-full border border-[#E2E8F0] p-2 text-[#64748B] transition-colors hover:bg-[#F8FAFC] hover:text-[#0B1F3A]">
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <div className="p-6">
                    <div className="relative h-[520px] overflow-hidden rounded-3xl border border-[#E2E8F0] bg-[#F8FAFC]">
                        {mapSrc ? (
                            <iframe
                                title={`Geofence map for ${incident.incident_code}`}
                                src={mapSrc}
                                className="h-full w-full"
                                loading="lazy"
                                referrerPolicy="no-referrer-when-downgrade"
                            />
                        ) : (
                            <div className="flex h-full w-full items-center justify-center px-6 text-center text-sm text-[#64748B]">
                                No coordinates stored for this incident yet.
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

function InfoCard({ label, value }: { label: string; value: string }) {
    return (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">{label}</p>
            <p className="mt-2 text-sm font-semibold text-[#0B1F3A]">{value}</p>
        </div>
    );
}
