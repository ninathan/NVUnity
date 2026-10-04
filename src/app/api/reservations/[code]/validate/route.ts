import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

// This is the public kiosk's explicit validation action, not a receipt page view.
export async function POST(_request: Request, { params }: { params: Promise<{ code: string }> }) {
    try {
        const { code } = await params;
        if (!code.trim() || code.length > 200) {
            return NextResponse.json({ error: "Invalid reservation code." }, { status: 400 });
        }
        const supabase = createSupabaseAdminClient();
        const { data, error } = await supabase.from("facility_reservations")
            .select("id, reservation_code, reservation_type, full_name, email, phone, unit_number, facility_name, reservation_date, reservation_time, reservation_end_time, price_per_hour, total_price, purpose, status, qr_payload, created_at")
            .eq("reservation_code", code.trim()).is('archived_at', null).maybeSingle();
        if (error) throw new Error("Unable to validate reservation.");
        const accepted = data?.status === "Confirmed";
        const { error: auditError } = await supabase.from("audit_logs").insert({
            actor_name: "Public kiosk",
            actor_role: "Public",
            action: "qr.validated",
            entity_type: "facility_reservations",
            entity_id: data?.id ? String(data.id) : "unknown",
            outcome: accepted ? "success" : "rejected",
            details: { reference: data?.reservation_code ?? null, status: data?.status ?? "Not found" },
        });
        if (auditError) {
            console.error("QR audit failed:", auditError);
            return NextResponse.json({ error: "Validation could not be recorded. Please contact an administrator." }, { status: 503 });
        }
        if (!data) return NextResponse.json({ error: "Reservation not found." }, { status: 404 });
        if (!accepted) return NextResponse.json({ error: "Only confirmed reservations can be validated." }, { status: 409 });
        return NextResponse.json({ reservation: data }, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
        console.error("QR validation failed:", error);
        return NextResponse.json({ error: "Unable to validate reservation." }, { status: 500 });
    }
}
