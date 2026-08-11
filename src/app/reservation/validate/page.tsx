import QRCode from "react-qr-code";
import { ArrowLeft, RefreshCw, Shield } from "lucide-react";
import Link from "next/link";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type ReservationRecord = {
    id: string;
    reservation_code: string;
    reservation_type: "Resident" | "Visitor";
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
    status: "Confirmed" | "Cancelled";
    qr_payload: string;
    created_at: string;
};

function formatReservationDate(dateValue: string) {
    return new Date(`${dateValue}T00:00:00`).toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
    });
}

function formatCurrencyValue(amount: number | string | null | undefined) {
    const numericAmount = typeof amount === "number" ? amount : Number(amount ?? 0);

    if (!Number.isFinite(numericAmount)) {
        return "PHP 0";
    }

    return new Intl.NumberFormat("en-PH", {
        style: "currency",
        currency: "PHP",
        maximumFractionDigits: 0,
    }).format(numericAmount);
}

export default async function ReservationValidationPage({
    searchParams,
}: {
    searchParams: Promise<{ code?: string }>;
}) {
    const { code = "" } = await searchParams;

    if (!code) {
        return <ReservationStatusView message="Reservation code is missing." />;
    }

    const supabase = createSupabaseAdminClient();
    const { data, error } = await supabase
        .from("facility_reservations")
        .select(
            "id, reservation_code, reservation_type, full_name, email, phone, unit_number, facility_name, reservation_date, reservation_time, reservation_end_time, price_per_hour, total_price, purpose, status, qr_payload, created_at",
        )
        .eq("reservation_code", code)
        .maybeSingle();

    if (error) {
        return <ReservationStatusView message={error.message} />;
    }

    if (!data) {
        return <ReservationStatusView message="Reservation not found." />;
    }

    const reservation = {
        ...(data as ReservationRecord),
        total_price: Number((data as { total_price?: number | string | null }).total_price ?? 0),
        price_per_hour: Number((data as { price_per_hour?: number | string | null }).price_per_hour ?? 0),
    } as ReservationRecord;

    return (
        <main className="min-h-screen bg-gradient-to-br from-[#081225] via-[#0a1e30] to-[#0d7364] px-6 py-10 text-white">
            <div className="mx-auto max-w-4xl">
                <Link
                    href="/"
                    className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/15"
                >
                    <ArrowLeft className="h-4 w-4" />
                    Back to kiosk
                </Link>

                <div className="mt-6 rounded-[2rem] border border-white/10 bg-slate-900/60 p-6 shadow-2xl backdrop-blur-md sm:p-8">
                    <div className="flex items-center gap-3 border-b border-white/10 pb-4">
                        <div className="rounded-2xl bg-white/10 p-3">
                            <Shield className="h-6 w-6 text-[#00C4A7]" />
                        </div>
                        <div>
                            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Reservation Receipt</h1>
                            <p className="text-sm text-slate-300">Validate the QR code or review the reservation details below.</p>
                        </div>
                    </div>

                    <div className="mt-6 grid gap-6 lg:grid-cols-[auto_1fr]">
                        <div className="flex items-center justify-center rounded-[2rem] bg-white p-5 text-slate-900 shadow-lg">
                            <QRCode value={reservation.qr_payload} size={220} />
                        </div>

                        <div className="space-y-4 rounded-[2rem] border border-white/10 bg-white/5 p-6">
                            <div className="flex flex-wrap items-center gap-3">
                                <span className="rounded-full bg-[#00C4A7]/20 px-3 py-1 text-xs font-bold text-[#00C4A7]">
                                    {reservation.status}
                                </span>
                                <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-white">
                                    {reservation.reservation_type}
                                </span>
                            </div>

                            <div className="grid gap-3 sm:grid-cols-2">
                                <Detail label="Reservation Code" value={reservation.reservation_code} />
                                <Detail label="Facility" value={reservation.facility_name} />
                                <Detail label="Date" value={formatReservationDate(reservation.reservation_date)} />
                                <Detail label="Time" value={reservation.reservation_end_time ? `${reservation.reservation_time} - ${reservation.reservation_end_time}` : reservation.reservation_time} />
                                <Detail label="Total" value={formatCurrencyValue(reservation.total_price)} />
                                <Detail label="Name" value={reservation.full_name} />
                                <Detail label="Email" value={reservation.email} />
                                <Detail label="Unit / Host Unit" value={reservation.unit_number || "N/A"} />
                                <Detail label="Purpose" value={reservation.purpose} />
                            </div>

                            <div className="rounded-2xl border border-white/10 bg-slate-950/40 p-4 text-sm text-slate-300">
                                Present this receipt or QR code to validate the reservation.
                            </div>
                        </div>
                    </div>
                </div>

                <div className="mt-6 flex items-center justify-between gap-4 text-sm text-slate-300">
                    <div className="flex items-center gap-2">
                        <RefreshCw className="h-4 w-4" />
                        If you need another copy, scan the QR again from the kiosk.
                    </div>
                    <span>NVUnity Reservations</span>
                </div>
            </div>
        </main>
    );
}

function Detail({ label, value }: { label: string; value: string }) {
    return (
        <div className="rounded-2xl border border-white/10 bg-slate-950/40 p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">{label}</p>
            <p className="mt-2 break-words text-sm font-semibold text-white">{value}</p>
        </div>
    );
}

function ReservationStatusView({ message }: { message: string }) {
    return (
        <main className="min-h-screen bg-gradient-to-br from-[#081225] via-[#0a1e30] to-[#0d7364] px-6 py-10 text-white">
            <div className="mx-auto max-w-4xl">
                <Link
                    href="/"
                    className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/15"
                >
                    <ArrowLeft className="h-4 w-4" />
                    Back to kiosk
                </Link>

                <div className="mt-6 rounded-[2rem] border border-white/10 bg-slate-900/60 p-6 shadow-2xl backdrop-blur-md sm:p-8">
                    <div className="rounded-2xl border border-white/10 bg-white/5 p-6 text-center text-slate-300">
                        {message}
                    </div>
                </div>
            </div>
        </main>
    );
}
