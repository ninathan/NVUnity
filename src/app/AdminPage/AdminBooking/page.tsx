"use client";

import { useEffect, useMemo, useState } from "react";
import { Funnel, RefreshCw, Search } from "lucide-react";
import { Sidebar } from "@/components/sideBar";
import { InfoCard } from "@/components/infoCard";

type ReservationType = "Resident" | "Visitor";
type ReservationStatus = "Pending" | "Confirmed" | "Cancelled";

type ReservationRecord = {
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
    qr_payload: string;
    created_at: string;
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

    const statusOptions: ReservationStatus[] = ["Pending", "Confirmed", "Cancelled"];

    const [updatingId, setUpdatingId] = useState<string | null>(null);

    const updateReservationStatus = async (reservationCode: string, status: ReservationStatus) => {
        setUpdatingId(reservationCode);
        try {
            const response = await fetch(`/api/reservations/${reservationCode}/status`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status }),
            });

            const payload = await response.json();
            if (!response.ok) {
                throw new Error(payload.error || "Unable to update status.");
            }

            setReservations((prev) =>
                prev.map((r) =>
                    r.reservation_code === reservationCode
                        ? { ...r, status: payload.reservation.status as ReservationStatus }
                        : r
                ),
            );
        } catch (err) {
            const message = err instanceof Error ? err.message : "Unable to update status.";
            setError(message);
        } finally {
            setUpdatingId(null);
        }
    };

    const loadReservations = async () => {
        setLoading(true);
        setError("");

        try {
            const response = await fetch("/api/reservations", { cache: "no-store" });
            const payload = await response.json();

            if (!response.ok) {
                throw new Error(payload.error || "Unable to load bookings.");
            }

            setReservations((payload.reservations ?? []) as ReservationRecord[]);
        } catch (fetchError) {
            const message = fetchError instanceof Error ? fetchError.message : "Unable to load bookings.";
            setError(message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        void loadReservations();
    }, []);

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
                const leftStamp = `${left.reservation_date}T${left.reservation_time}`;
                const rightStamp = `${right.reservation_date}T${right.reservation_time}`;
                return leftStamp.localeCompare(rightStamp);
            });
    }, [reservations, searchQuery, statusFilter]);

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
        return reservations.reduce((sum, reservation) => sum + reservation.total_price, 0);
    }, [reservations]);

    return (
        <div className="flex min-h-screen bg-white">
            <Sidebar />

            <main className="flex-1 space-y-8 p-10">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                        <h1 className="text-4xl font-bold text-[#0B1F3A]">Facility Bookings</h1>
                        <p className="mt-2 text-sm text-slate-500">Live reservations from the kiosk and validation flow.</p>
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
                        subtext="Total value across reservations"
                    />
                </div>

                <section className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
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

                    <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0]">
                        <table className="w-full border-collapse text-left">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] bg-[#E2E8F0]/30">
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Code</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Facility</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Reservee</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Unit</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Date</th>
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
                                ) : filteredReservations.length > 0 ? (
                                    filteredReservations.map((reservation) => (
                                        <tr key={reservation.id} className="transition-colors hover:bg-[#F8FAFC]/80">
                                            <td className="px-6 py-4 text-sm font-semibold text-[#0B1F3A]">{reservation.reservation_code}</td>
                                            <td className="px-6 py-4 text-sm font-medium text-[#475569]">{reservation.facility_name}</td>
                                            <td className="px-6 py-4 text-sm font-medium text-[#475569]">{reservation.full_name}</td>
                                            <td className="px-6 py-4 text-sm font-semibold text-[#475569]">{reservation.unit_number || reservation.reservation_type}</td>
                                            <td className="px-6 py-4 text-sm font-medium text-[#475569]">{formatReservationDate(reservation.reservation_date)}</td>
                                            <td className="px-6 py-4 text-sm font-medium text-[#475569]">{formatReservationRange(reservation.reservation_time, reservation.reservation_end_time)}</td>
                                            <td className="px-6 py-4 text-sm font-medium text-[#475569]">{formatCurrency(reservation.price_per_hour)}/hr</td>
                                            <td className="px-6 py-4 text-sm font-semibold text-[#0B1F3A]">{formatCurrency(reservation.total_price)}</td>
                                            <td className="px-6 py-4 text-sm font-medium text-[#64748B]">
                                                <select
                                                    value={reservation.status}
                                                    disabled={updatingId === reservation.id}
                                                    onChange={(e) =>
                                                        void updateReservationStatus(reservation.reservation_code, e.target.value as ReservationStatus)
                                                    }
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
                </section>

                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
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
                    <InfoCard
                        className="border border-[#E2E8F0] bg-[#F3F4F6] shadow-sm [&_p:first-of-type]:text-lg [&_p:first-of-type]:text-[#0B1F3A]"
                        title="Source"
                        value="/api/reservations"
                        subtext="Live reservation records"
                    />
                </div>
            </main>
        </div>
    );
}