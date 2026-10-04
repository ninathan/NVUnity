import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireStaff } from "@/lib/auth/staff";

export async function GET(_request: Request, { params }: { params: Promise<{ code: string }> }) {
    try {
        const { code } = await params;
        const reservationCode = code?.trim();

        if (!reservationCode) {
            return NextResponse.json({ error: "Reservation code is required." }, { status: 400 });
        }

        const supabase = createSupabaseAdminClient();
        const { data, error } = await supabase
            .from("facility_reservations")
            .select(
                "id, reservation_code, reservation_type, full_name, email, phone, unit_number, facility_name, reservation_date, reservation_time, reservation_end_time, price_per_hour, total_price, purpose, status, qr_payload, created_at, archived_at",
            )
            .eq("reservation_code", reservationCode)
            .maybeSingle();

        if (error) {
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        if (!data) {
            return NextResponse.json({ error: "Reservation not found." }, { status: 404 });
        }

        if (data.archived_at) {
            const access = await requireStaff();
            if (access.response) return access.response;
        }
        return NextResponse.json({ reservation: data }, { headers: { 'Cache-Control': 'private, no-store' } });
    } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to load reservation.";
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
