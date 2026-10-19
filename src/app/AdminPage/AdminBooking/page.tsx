"use client";

import CancellationRequestsPanel from "@/components/CancellationRequestsPanel";
import CancellationReasonModal from "@/components/CancellationReasonModal";
import VisitorPaymentForm from "@/components/VisitorPaymentForm";
import VisitorBookingIds from "@/components/VisitorBookingIds";
import BookingCalendar from "@/components/BookingCalendar";
import { ServiceRequestRetention } from "@/components/ServiceRequestRetention";
import { BookingRetentionDetails, type BookingRetentionFields } from "@/components/BookingRetentionDetails";
import { isVisitorFullyPaid, visitorPaymentStatus, recordedBookingRevenue } from "@/lib/visitorPayment";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Funnel, RefreshCw, Search } from "lucide-react";
import { Sidebar } from "@/components/sideBarAd";
import { InfoCard } from "@/components/infoCard";

type ReservationType = "Resident" | "Visitor";
type ReservationStatus = "Pending" | "Confirmed" | "Cancelled";

type ReservationRecord = BookingRetentionFields & {
    id: string;
    reservation_code: string;
    reservation_type: ReservationType;
    full_name: string;
    email: string;
    phone: string | null;
    unit_number: string | null;
    facility_name: string;
    reservation_date: string;
    reservation_time: string;
    reservation_end_time: string | null;
    price_per_hour: number;
    total_price: number;
    purpose: string;
    status: ReservationStatus;
    cancellation_reason: string | null;
    qr_payload: string;
    created_at: string;
    payment_method: string | null;
    payment_status: string | null;
    downpayment_amount: number | null;
    proof_of_payment_uri: string | null;
};

const statusFilters: Array<ReservationStatus | "All"> = ["All", "Pending", "Confirmed", "Cancelled"];

function formatReservationDate(dateValue: string) {
    return new Date(`${dateValue}T00:00:00`).toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
    });
}

function formatCurrency(amount: number) {
    return new Intl.NumberFormat("en-PH", {
        style: "currency",
        currency: "PHP",
        maximumFractionDigits: 0,
    }).format(amount);
}

function formatReservationRange(startTime: string, endTime: string | null) {
    return endTime ? `${startTime} - ${endTime}` : startTime;
}

export default function AdminBookingPage() {
    const [reservations, setReservations] = useState<ReservationRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [searchQuery, setSearchQuery] = useState("");
    const [statusFilter, setStatusFilter] = useState<ReservationStatus | "All">("All");
    const [dateSort, setDateSort] = useState<"asc" | "desc">("asc");
    const [selectedReservation, setSelectedReservation] = useState<ReservationRecord | null>(null);
    const [detailsError, setDetailsError] = useState<{ code: string; message: string } | null>(null);
    const [proofLoading, setProofLoading] = useState(false);
    const [proofError, setProofError] = useState("");
    const [currentPage, setCurrentPage] = useState(1);
    const [pendingCancellation, setPendingCancellation] = useState<ReservationRecord | null>(null);
    const [cancellationError, setCancellationError] = useState("");
    const [archiveView, setArchiveView] = useState(false);
    const loadSequence = useRef({ value: 0 });

    const statusOptions: ReservationStatus[] = ["Pending", "Confirmed", "Cancelled"];
    const pageSize = 10;

    const [updatingId, setUpdatingId] = useState<string | null>(null);

    const updateReservationStatus = async (reservationCode: string, status: ReservationStatus, reason?: string) => {
        const booking = reservations.find(item => item.reservation_code === reservationCode);
        setDetailsError(null);
        if (status === "Confirmed" && booking?.reservation_type === "Visitor" && !isVisitorFullyPaid(booking.downpayment_amount, booking.total_price)) {
            setSelectedReservation(booking);
            setDetailsError({ code: reservationCode, message: `Cannot confirm this booking yet. Record the full payment of ${formatCurrency(booking.total_price)} below, then confirm the booking.` });
            return;
        }
        setUpdatingId(reservationCode);
        setCancellationError("");
        try {
            const response = await fetch(`/api/reservations/${reservationCode}/status`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status, cancellation_reason: reason }),
            });

            const payload = await response.json();
            if (!response.ok) {
                throw new Error(payload.error || "Unable to update status.");
            }

            setReservations((prev) =>
                prev.map((r) =>
                    r.reservation_code === reservationCode
                        ? { ...r, ...payload.reservation }
                        : r
                ),
            );
            setSelectedReservation(current => current?.reservation_code === reservationCode ? { ...current, ...payload.reservation } : current);
            setPendingCancellation(null);
        } catch (err) {
            const message = err instanceof Error ? err.message : "Unable to update status.";
            if (status === "Cancelled") {
                setCancellationError(message);
            } else {
                if (booking) setSelectedReservation(current => current?.reservation_code === reservationCode ? current : booking);
                setDetailsError({ code: reservationCode, message });
            }
        } finally {
            setUpdatingId(null);
        }
    };

    const loadReservations = useCallback(async () => {
        const sequence = ++loadSequence.current.value;

        try {
            const response = await fetch(`/api/reservations?archived=${archiveView}`, { cache: "no-store" });
            const payload = await response.json();

            if (!response.ok) {
                throw new Error(payload.error || "Unable to load bookings.");
            }

            if (sequence === loadSequence.current.value) {
                setReservations((payload.reservations ?? []) as ReservationRecord[]);
                setError('');
            }
        } catch (fetchError) {
            const message = fetchError instanceof Error ? fetchError.message : "Unable to load bookings.";
            if (sequence === loadSequence.current.value) setError(message);
        } finally {
            if (sequence === loadSequence.current.value) setLoading(false);
        }
    }, [archiveView]);

    useEffect(() => {
        const sequenceState = loadSequence.current;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- The loader sets state after asynchronous fetch completion.
        void loadReservations();

        const interval = window.setInterval(() => {
            void loadReservations();
        }, 15000);

        return () => { window.clearInterval(interval); sequenceState.value++; };
    }, [loadReservations]);

    const filteredReservations = useMemo(() => {
        const normalizedQuery = searchQuery.trim().toLowerCase();

        return [...reservations]
            .filter((reservation) => {
                if (statusFilter !== "All" && reservation.status !== statusFilter) {
                    return false;
                }

                if (!normalizedQuery) {
                    return true;
                }

                return [
                    reservation.reservation_code,
                    reservation.facility_name,
                    reservation.full_name,
                    reservation.email,
                    reservation.unit_number ?? "",
                    reservation.reservation_date,
                    reservation.reservation_time,
                    reservation.reservation_end_time ?? "",
                    reservation.reservation_type,
                    reservation.status,
                ]
                    .map((value) => String(value).toLowerCase())
                    .some((value) => value.includes(normalizedQuery));
            })
            .sort((left, right) => {
                const dateOrder = left.reservation_date.localeCompare(right.reservation_date);
                const timeOrder = (left.reservation_time || "00:00").localeCompare(right.reservation_time || "00:00");
                return (dateOrder || timeOrder) * (dateSort === "asc" ? 1 : -1);
            });
    }, [reservations, searchQuery, statusFilter, dateSort]);

    const totalPages = Math.max(1, Math.ceil(filteredReservations.length / pageSize));

    if (currentPage > totalPages) setCurrentPage(totalPages);

    const paginatedReservations = useMemo(() => {
        const start = (currentPage - 1) * pageSize;
        return filteredReservations.slice(start, start + pageSize);
    }, [currentPage, filteredReservations]);

    const totalBookings = reservations.length;
    const pendingBookings = reservations.filter((reservation) => reservation.status === "Pending").length;
    const confirmedBookings = reservations.filter((reservation) => reservation.status === "Confirmed").length;
    const cancelledBookings = reservations.filter((reservation) => reservation.status === "Cancelled").length;

    const mostBookedFacility = useMemo(() => {
        const facilityCounts = new Map<string, number>();

        reservations.forEach((reservation) => {
            facilityCounts.set(reservation.facility_name, (facilityCounts.get(reservation.facility_name) ?? 0) + 1);
        });

        return [...facilityCounts.entries()].sort((left, right) => right[1] - left[1])[0]?.[0] ?? "N/A";
    }, [reservations]);

    const totalRevenue = useMemo(() => {
        return recordedBookingRevenue(reservations);
    }, [reservations]);

    const openProofOfPayment = async (reservation: ReservationRecord) => {
        setProofError("");

        if (!reservation.proof_of_payment_uri) {
            setProofError("No proof of payment has been uploaded for this reservation.");
            return;
        }

        if (reservation.proof_of_payment_uri.startsWith("http://") || reservation.proof_of_payment_uri.startsWith("https://")) {
            window.open(reservation.proof_of_payment_uri, "_blank", "noopener,noreferrer");
            return;
        }

        setProofLoading(true);

        try {
            const response = await fetch(`/api/reservations/${reservation.reservation_code}/proof`);
            const payload = await response.json();

            if (!response.ok) {
                throw new Error(payload.error || "Unable to load payment proof.");
            }

            if (!payload.url) {
                throw new Error("Payment proof URL was not returned.");
            }

            window.open(payload.url, "_blank", "noopener,noreferrer");
        } catch (error) {
            const message = error instanceof Error ? error.message : "Unable to open payment proof.";
            setProofError(message);
        } finally {
            setProofLoading(false);
        }
    };

    return (
        <div className="flex min-h-screen bg-white">
            <Sidebar />

            <main className="flex-1 space-y-8 p-10">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                        <h1 className="text-4xl font-bold text-[#0B1F3A]">Facility Bookings</h1>
                        <p className="mt-2 text-xl text-slate-500">Live reservations from the kiosk and validation flow.</p>
                    </div>

                    <button
                        type="button"
                        onClick={() => void loadReservations()}
                        className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#00C4A7] px-4 py-2 font-semibold text-white transition-colors hover:bg-[#00A88E]"
                    >
                        <RefreshCw className="h-4 w-4" />
                        Refresh
                    </button>
                </div>

                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
                    <InfoCard
                        className="border border-[#E2E8F0] bg-[#F3F4F6] shadow-sm [&_p:first-of-type]:text-lg [&_p:first-of-type]:text-[#0B1F3A]"
                        title="Total Bookings"
                        value={totalBookings}
                        subtext="All facility reservations"
                    />
                    <InfoCard
                        className="border border-[#E2E8F0] bg-[#F3F4F6] shadow-sm [&_p:first-of-type]:text-lg [&_p:first-of-type]:text-[#0B1F3A]"
                        title="Pending"
                        value={pendingBookings}
                        subtext="Reservations awaiting confirmation"
                    />
                    <InfoCard
                        className="border border-[#E2E8F0] bg-[#F3F4F6] shadow-sm [&_p:first-of-type]:text-lg [&_p:first-of-type]:text-[#0B1F3A]"
                        title="Confirmed"
                        value={confirmedBookings}
                        subtext="Reservations currently confirmed"
                    />
                    <InfoCard
                        className="border border-[#E2E8F0] bg-[#F3F4F6] shadow-sm [&_p:first-of-type]:text-lg [&_p:first-of-type]:text-[#0B1F3A]"
                        title="Cancelled"
                        value={cancelledBookings}
                        subtext="Reservations removed from the schedule"
                    />
                    <InfoCard
                        className="border border-[#E2E8F0] bg-[#F3F4F6] shadow-sm [&_p:first-of-type]:text-lg [&_p:first-of-type]:text-[#0B1F3A]"
                        title="Revenue"
                        value={formatCurrency(totalRevenue)}
                        subtext="Recorded payments on non-cancelled bookings"
                    />
                    <InfoCard
                        className="border border-[#E2E8F0] bg-[#F3F4F6] shadow-sm [&_p:first-of-type]:text-lg [&_p:first-of-type]:text-[#0B1F3A]"
                        title="Most Booked"
                        value={mostBookedFacility}
                        subtext="Facility with the highest booking count"
                    />
                    <BookingCalendar reservations={reservations} loading={loading} error={error} onOpenBooking={id => {
                        const booking = reservations.find(item => item.id === id);
                        if (!booking) return;
                        setDetailsError(null);
                        setProofError("");
                        setSelectedReservation(booking);

                    }} />
                    {/* <InfoCard
                        className="border border-[#E2E8F0] bg-[#F3F4F6] shadow-sm [&_p:first-of-type]:text-lg [&_p:first-of-type]:text-[#0B1F3A]"
                        title="Search Results"
                        value={filteredReservations.length}
                        subtext="Bookings matching current filters"
                    /> */}
                </div>


                <ServiceRequestRetention module="reservations" archived={archiveView} onViewChange={value => {
                    if (value === archiveView) return;
                    setArchiveView(value); setReservations([]); setSelectedReservation(null); setCurrentPage(1); setLoading(true);
                }} />
                <CancellationRequestsPanel type="booking" onReviewed={request => {
                    if (request.status !== "Approved") return;
                    setReservations(current => current.map(item => item.id === request.target_id ? { ...item, status: "Cancelled", cancellation_reason: request.review_note || request.reason } : item));
                    setSelectedReservation(current => current?.id === request.target_id ? { ...current, status: "Cancelled", cancellation_reason: request.review_note || request.reason } : current);
                }} />

                <section className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
                    {/* top */}
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        {/* Search bar */}
                        <div className="relative w-full max-w-xl">
                            <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#94A3B8]" />
                            <input
                                value={searchQuery}
                                onChange={(event) => setSearchQuery(event.target.value)}
                                type="text"
                                placeholder="Search by code, name, unit, facility, or date"
                                className="w-full rounded-xl border border-[#E2E8F0] bg-white py-3 pl-11 pr-4 text-sm text-[#0B1F3A] outline-none transition focus:border-[#00C4A7]"
                            />
                        </div>
                        {/* Status filters */}
                        <div className="flex flex-wrap gap-2">
                            {statusFilters.map((filter) => {
                                const isActive = statusFilter === filter;

                                return (
                                    <button
                                        key={filter}
                                        type="button"
                                        onClick={() => setStatusFilter(filter)}
                                        className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition ${isActive
                                            ? "border-[#00C4A7] bg-[#00C4A7] text-[#0B1F3A]"
                                            : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#00C4A7]/50"
                                            }`}
                                    >
                                        <Funnel className="h-4 w-4" />
                                        {filter}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                    {/* bottom */}
                    {/* Table area */}
                    <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0]">
                        <table className="w-full border-collapse text-left">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] bg-[#E2E8F0]/30">
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Code</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Facility</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Reservee</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Unit</th>
                                    <th aria-sort={dateSort === "asc" ? "ascending" : "descending"} className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setDateSort(current => current === "asc" ? "desc" : "asc");
                                                setCurrentPage(1);
                                            }}
                                            aria-label={`Reservation date: ${dateSort === "asc" ? "earliest" : "latest"} first. Sort ${dateSort === "asc" ? "latest" : "earliest"} first`}
                                            className="inline-flex items-center gap-2 rounded uppercase tracking-wider hover:text-[#0B1F3A] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#00C4A7]"
                                        >
                                            Date
                                            {dateSort === "asc" ? <ArrowUp aria-hidden="true" className="h-4 w-4" /> : <ArrowDown aria-hidden="true" className="h-4 w-4" />}
                                        </button>
                                    </th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Time</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Rate</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Total</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F1F5F9]">
                                {loading ? (
                                    <tr>
                                        <td colSpan={9} className="py-12 text-center text-sm text-[#94A3B8]">
                                            Loading facility bookings...
                                        </td>
                                    </tr>
                                ) : error ? (
                                    <tr>
                                        <td colSpan={9} className="py-12 text-center text-sm text-red-600">
                                            {error}
                                        </td>
                                    </tr>
                                ) : paginatedReservations.length > 0 ? (
                                    paginatedReservations.map((reservation) => (
                                        <tr
                                            key={reservation.id}
                                            onClick={() => { setDetailsError(null); setProofError(""); setSelectedReservation(reservation); }}
                                            className="cursor-pointer transition-colors hover:bg-[#F8FAFC]/80"
                                        >
                                            <td className="px-6 py-4 text-sm font-semibold text-[#0B1F3A]">{reservation.reservation_code}</td>
                                            <td className="px-6 py-4 text-sm font-medium text-[#475569]">{reservation.facility_name}</td>
                                            <td className="px-6 py-4 text-sm font-medium text-[#475569]">{reservation.full_name}</td>
                                            <td className="px-6 py-4 text-sm font-semibold text-[#475569]">{reservation.unit_number || reservation.reservation_type}</td>
                                            <td className="px-6 py-4 text-sm font-medium text-[#475569]">{formatReservationDate(reservation.reservation_date)}</td>
                                            <td className="px-6 py-4 text-sm font-medium text-[#475569]">{formatReservationRange(reservation.reservation_time, reservation.reservation_end_time)}</td>
                                            <td className="px-6 py-4 text-sm font-medium text-[#475569]">{formatCurrency(reservation.price_per_hour)}/hr</td>
                                            <td className="px-6 py-4 text-sm font-semibold text-[#0B1F3A]">{formatCurrency(reservation.total_price)}</td>
                                            <td className="px-6 py-4 text-sm font-medium text-[#64748B]" onClick={(event) => event.stopPropagation()}>
                                                <select
                                                    value={reservation.status}
                                                    disabled={updatingId === reservation.reservation_code}
                                                    onChange={(e) => {
                                                        const nextStatus = e.target.value as ReservationStatus;
                                                        if (nextStatus === reservation.status) return;
                                                        if (nextStatus === "Cancelled") { setPendingCancellation(reservation); setCancellationError(""); return; }
                                                        void updateReservationStatus(reservation.reservation_code, nextStatus);
                                                    }}
                                                    className={`rounded-full border px-3 py-1 text-xs font-bold outline-none ${reservation.status === "Confirmed"
                                                        ? "border-emerald-200 bg-emerald-100 text-emerald-700"
                                                        : reservation.status === "Pending"
                                                            ? "border-amber-200 bg-amber-100 text-amber-700"
                                                            : "border-slate-300 bg-slate-200 text-slate-700"
                                                        }`}
                                                >
                                                    {statusOptions.map((status) => (
                                                        <option key={status} value={status}>
                                                            {status}
                                                        </option>
                                                    ))}
                                                </select>
                                            </td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan={9} className="py-12 text-center text-sm font-medium text-[#94A3B8]">
                                            No bookings match your filters.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    {!loading && !error && filteredReservations.length > 0 && (
                        <div className="flex flex-col gap-3 border-t border-[#E2E8F0] bg-[#F8FAFC] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                            <p className="text-sm text-slate-500">
                                Showing {(currentPage - 1) * pageSize + 1}-{Math.min(currentPage * pageSize, filteredReservations.length)} of {filteredReservations.length}
                            </p>

                            <div className="flex flex-wrap items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                                    disabled={currentPage === 1}
                                    className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-medium text-[#0B1F3A] disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    Previous
                                </button>

                                <span className="rounded-lg bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-700">
                                    Page {currentPage} of {totalPages}
                                </span>

                                <button
                                    type="button"
                                    onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
                                    disabled={currentPage === totalPages}
                                    className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-medium text-[#0B1F3A] transition enabled:hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    Next
                                </button>
                            </div>
                        </div>
                    )}
                </section>

                {/* <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                    <InfoCard
                        className="border border-[#E2E8F0] bg-[#F3F4F6] shadow-sm [&_p:first-of-type]:text-lg [&_p:first-of-type]:text-[#0B1F3A]"
                        title="Most Booked"
                        value={mostBookedFacility}
                        subtext="Facility with the highest booking count"
                    />
                    <InfoCard
                        className="border border-[#E2E8F0] bg-[#F3F4F6] shadow-sm [&_p:first-of-type]:text-lg [&_p:first-of-type]:text-[#0B1F3A]"
                        title="Search Results"
                        value={filteredReservations.length}
                        subtext="Bookings matching current filters"
                    />
                </div> */}
            </main>

            {/* Details modal */}
            {selectedReservation && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
                    <div role="dialog" aria-modal="true" aria-labelledby="booking-details-heading" className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[2rem] border border-slate-200 bg-white p-6 shadow-2xl">
                        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
                            <div>
                                <p className="text-xs font-bold uppercase tracking-[0.2em] text-slate-500">Reservation Details</p>
                                <h2 id="booking-details-heading" className="mt-2 text-2xl font-bold text-[#0B1F3A]">{selectedReservation.reservation_code}</h2>
                            </div>
                            <button
                                type="button"
                                onClick={() => { setDetailsError(null); setSelectedReservation(null); }}
                                className="rounded-full border border-slate-200 px-3 py-1 text-sm font-semibold text-slate-600 hover:bg-slate-100"
                            >
                                Close
                            </button>
                        </div>

                        {detailsError?.code === selectedReservation.reservation_code && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{detailsError.message}</p>}
                        <BookingRetentionDetails key={selectedReservation.id} booking={selectedReservation} onChange={fields => {
                            setReservations(current => current.map(item => item.id === fields.id ? { ...item, ...fields } : item));
                            setSelectedReservation(current => current?.id === fields.id ? { ...current, ...fields } : current);
                        }} />

                        <div className="mt-6 grid gap-4 sm:grid-cols-2 text-sm text-slate-700">
                            <div className="rounded-2xl bg-slate-50 p-4"><span className="block text-xs font-bold uppercase tracking-[0.15em] text-slate-500">Facility</span><span className="mt-2 block font-semibold text-[#0B1F3A]">{selectedReservation.facility_name}</span></div>
                            <div className="rounded-2xl bg-slate-50 p-4"><span className="block text-xs font-bold uppercase tracking-[0.15em] text-slate-500">Reservee</span><span className="mt-2 block font-semibold text-[#0B1F3A]">{selectedReservation.full_name}</span></div>
                            <div className="rounded-2xl bg-slate-50 p-4"><span className="block text-xs font-bold uppercase tracking-[0.15em] text-slate-500">Date</span><span className="mt-2 block font-semibold text-[#0B1F3A]">{formatReservationDate(selectedReservation.reservation_date)}</span></div>
                            <div className="rounded-2xl bg-slate-50 p-4"><span className="block text-xs font-bold uppercase tracking-[0.15em] text-slate-500">Time</span><span className="mt-2 block font-semibold text-[#0B1F3A]">{formatReservationRange(selectedReservation.reservation_time, selectedReservation.reservation_end_time)}</span></div>
                            <div className="rounded-2xl bg-slate-50 p-4"><span className="block text-xs font-bold uppercase tracking-[0.15em] text-slate-500">Total Price</span><span className="mt-2 block font-semibold text-[#0B1F3A]">{formatCurrency(selectedReservation.total_price)}</span></div>
                            <div className="rounded-2xl bg-slate-50 p-4"><span className="block text-xs font-bold uppercase tracking-[0.15em] text-slate-500">Amount Paid</span><span className="mt-2 block font-semibold text-[#0B1F3A]">{formatCurrency(selectedReservation.downpayment_amount ?? 0)}</span></div>
                            <div className="rounded-2xl bg-slate-50 p-4"><span className="block text-xs font-bold uppercase tracking-[0.15em] text-slate-500">Payment Method</span><span className="mt-2 block font-semibold text-[#0B1F3A]">{selectedReservation.payment_method || "Not set"}</span></div>
                            <div className="rounded-2xl bg-slate-50 p-4"><span className="block text-xs font-bold uppercase tracking-[0.15em] text-slate-500">Payment Status</span><span className="mt-2 block font-semibold text-[#0B1F3A]">{visitorPaymentStatus(selectedReservation.downpayment_amount, selectedReservation.total_price)}</span></div>
                            <div className="rounded-2xl bg-slate-50 p-4 sm:col-span-2"><span className="block text-xs font-bold uppercase tracking-[0.15em] text-slate-500">Purpose</span><span className="mt-2 block font-semibold text-[#0B1F3A]">{selectedReservation.purpose || "No purpose provided"}</span></div>
                            <div className="rounded-2xl bg-slate-50 p-4 sm:col-span-2"><span className="block text-xs font-bold uppercase tracking-[0.15em] text-slate-500">Contact</span><span className="mt-2 block font-semibold text-[#0B1F3A]">{selectedReservation.email}{selectedReservation.phone ? ` • ${selectedReservation.phone}` : ""}</span></div>
                        </div>

                        {selectedReservation.reservation_type === "Visitor" && <VisitorBookingIds
                            key={`visitor-ids:${selectedReservation.id}`}
                            code={selectedReservation.reservation_code}
                            readOnly={selectedReservation.status === "Cancelled" || !!selectedReservation.archived_at}
                        />}

                        {selectedReservation.status !== "Cancelled" && !selectedReservation.archived_at && <VisitorPaymentForm
                            key={`payment:${selectedReservation.id}`}
                            code={selectedReservation.reservation_code}
                            reservationType={selectedReservation.reservation_type}
                            total={selectedReservation.total_price}
                            amountPaid={selectedReservation.downpayment_amount}
                            confirmed={selectedReservation.status === "Confirmed"}
                            onSaved={payment => {
                                const code = selectedReservation.reservation_code;
                                setDetailsError(null);
                                setReservations(current => current.map(item => item.reservation_code === code ? { ...item, ...payment } : item));
                                setSelectedReservation(current => current?.reservation_code === code ? { ...current, ...payment } : current);
                            }}
                        />}

                        {/* Cancellation Information */}
                        {selectedReservation.status === "Cancelled" && selectedReservation.cancellation_reason && <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"><strong>Cancellation reason:</strong> {selectedReservation.cancellation_reason}</div>}
                        <div className="mt-5"><CancellationRequestsPanel type="booking" targetId={selectedReservation.id} onReviewed={request => {
                            if (request.status !== "Approved") return;
                            setReservations(current => current.map(item => item.id === request.target_id ? { ...item, status: "Cancelled", cancellation_reason: request.review_note || request.reason } : item));
                            setSelectedReservation(current => current?.id === request.target_id ? { ...current, status: "Cancelled", cancellation_reason: request.review_note || request.reason } : current);
                        }} /></div>
                        <div className="mt-6 flex flex-wrap gap-3">
                            {selectedReservation.status === "Pending" && <button type="button" onClick={() => void updateReservationStatus(selectedReservation.reservation_code, "Confirmed")} disabled={updatingId === selectedReservation.reservation_code} className="rounded-xl bg-[#00C4A7] px-4 py-2 font-semibold text-[#0B1F3A] disabled:opacity-50">{updatingId === selectedReservation.reservation_code ? "Confirming…" : "Confirm booking"}</button>}
                            {selectedReservation.status !== "Cancelled" && <button type="button" onClick={() => { setPendingCancellation(selectedReservation); setCancellationError(""); }} disabled={updatingId === selectedReservation.reservation_code} className="rounded-xl border border-red-200 bg-red-50 px-4 py-2 font-semibold text-red-700 disabled:opacity-50">Cancel booking</button>}
                            <button
                                type="button"
                                onClick={() => void openProofOfPayment(selectedReservation)}
                                disabled={proofLoading || !selectedReservation.proof_of_payment_uri}
                                className="rounded-xl bg-[#00C4A7] px-4 py-2 font-semibold text-[#0B1F3A] transition hover:bg-[#00A88E] disabled:cursor-not-allowed disabled:bg-slate-300"
                            >
                                {proofLoading ? "Loading Proof..." : "View Proof of Payment"}
                            </button>
                            <button
                                type="button"
                                onClick={() => { setDetailsError(null); setSelectedReservation(null); }}
                                className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-700 transition hover:bg-slate-100"
                            >
                                Close
                            </button>
                        </div>

                        {proofError && (
                            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
                                {proofError}
                            </div>
                        )}
                    </div>
                </div>
            )}
            {pendingCancellation && <CancellationReasonModal reference={pendingCancellation.reservation_code} saving={updatingId === pendingCancellation.reservation_code} error={cancellationError} onClose={() => setPendingCancellation(null)} onConfirm={reason => void updateReservationStatus(pendingCancellation.reservation_code, "Cancelled", reason)} />}
        </div>
    );
}
