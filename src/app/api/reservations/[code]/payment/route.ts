import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth/staff";
import { isVisitorFullyPaid, visitorPaymentStatus, MAX_VISITOR_PROOF_BYTES, parsePaymentAmount, proofExtension, VISITOR_PROOF_BUCKET } from "@/lib/visitorPayment";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
    try {
        const staff = await requireStaff(["Admin"]);
        if (staff.response) return staff.response;
        const { code } = await params;
        const { data: booking, error: bookingError } = await staff.supabase.from("facility_reservations")
            .select("id, reservation_type, status, total_price, downpayment_amount, payment_method, proof_of_payment_uri, archived_at")
            .eq("reservation_code", code).maybeSingle();
        if (bookingError) throw bookingError;
        if (!booking) return NextResponse.json({ error: "Reservation not found." }, { status: 404 });
        if (booking.archived_at) return NextResponse.json({ error: "Reopen this archived booking before editing payment details." }, { status: 409 });
        if (!['Visitor', 'Resident'].includes(booking.reservation_type)) return NextResponse.json({ error: "Unsupported reservation type." }, { status: 400 });
        if (booking.status === "Cancelled") return NextResponse.json({ error: "Cannot record payment for a cancelled booking." }, { status: 409 });
        if (Number(request.headers.get("content-length")) > MAX_VISITOR_PROOF_BYTES + 65536) {
            return NextResponse.json({ error: "Receipt image must be 3 MB or smaller." }, { status: 413 });
        }
        const form = await request.formData();
        let amount: number;
        try { amount = parsePaymentAmount(form.get("amount")); }
        catch (error) { return NextResponse.json({ error: (error as Error).message }, { status: 400 }); }
        const total = Number(booking.total_price);
        if (!Number.isFinite(total) || amount > total) {
            return NextResponse.json({ error: "Amount paid cannot exceed the booking total." }, { status: 400 });
        }
        if (booking.reservation_type === 'Visitor' && booking.status === "Confirmed" && !isVisitorFullyPaid(amount, total)) {
            return NextResponse.json({ error: "A confirmed visitor booking must remain fully paid. Amount paid must equal the booking total." }, { status: 409 });
        }
        // Amount is the total received, not an increment; repeated saves do not add it twice.
        let proofPath: string | null = booking.proof_of_payment_uri;
        let uploadedPath: string | null = null;
        const bucket = staff.supabase.storage.from(VISITOR_PROOF_BUCKET);
        const proof = form.get("proof");
        if (proof instanceof File && proof.size > 0) {
            if (proof.size > MAX_VISITOR_PROOF_BYTES) return NextResponse.json({ error: "Receipt image must be 3 MB or smaller." }, { status: 400 });
            const bytes = new Uint8Array(await proof.arrayBuffer());
            let extension: string;
            try { extension = proofExtension(bytes, proof.type); }
            catch (error) { return NextResponse.json({ error: (error as Error).message }, { status: 400 }); }
            uploadedPath = `${booking.reservation_type.toLowerCase()}/${booking.id}/${randomUUID()}.${extension}`;
            const { error } = await bucket.upload(uploadedPath, bytes, { contentType: proof.type, upsert: false });
            if (error) {
                console.error("Visitor receipt upload failed:", error);
                return NextResponse.json({ error: "Receipt upload failed. Payment details were not changed." }, { status: 503 });
            }
            proofPath = uploadedPath;
        }
        let update = staff.supabase.from("facility_reservations").update({
            downpayment_amount: amount,
            payment_method: booking.reservation_type === 'Resident' && booking.payment_method ? booking.payment_method : "Northview 2 Clubhouse Cashier",
            proof_of_payment_uri: proofPath,
        }).eq("id", booking.id).eq("reservation_type", booking.reservation_type).eq("status", booking.status)
            .eq("total_price", booking.total_price).is('archived_at', null);
        update = booking.downpayment_amount == null ? update.is("downpayment_amount", null) : update.eq("downpayment_amount", booking.downpayment_amount);
        update = booking.proof_of_payment_uri == null ? update.is("proof_of_payment_uri", null) : update.eq("proof_of_payment_uri", booking.proof_of_payment_uri);
        update = booking.payment_method == null ? update.is('payment_method', null) : update.eq('payment_method', booking.payment_method);
        const { data: reservation, error } = await update
            .select("downpayment_amount, payment_method, payment_status, proof_of_payment_uri, closed_at, retention_expires_at, retention_financial_settled_at").maybeSingle();
        if (error) {
            // Keep the uploaded file on an uncertain failure; the update may have committed.
            console.error("Visitor payment update failed:", JSON.stringify({ code: error.code, message: error.message, hint: error.hint }));
            return NextResponse.json({ error: `Unable to save payment: ${error.message}`, code: error.code }, {
                status: error.code === "23514" || error.code === "22P02" ? 400 : 500,
                headers: { "Cache-Control": "private, no-store" },
            });
        }
        if (!reservation) {
            if (uploadedPath) await bucket.remove([uploadedPath]);
            return NextResponse.json({ error: "This booking changed. Reopen its details and try again." }, { status: 409 });
        }
        return NextResponse.json({ payment: { ...reservation, downpayment_amount: Number(reservation.downpayment_amount),
            payment_status: visitorPaymentStatus(Number(reservation.downpayment_amount), total),
        } }, { headers: { "Cache-Control": "private, no-store" } });
    } catch (error) {
        console.error("Visitor payment failed:", error);
        return NextResponse.json({ error: "Unable to record payment." }, { status: 500 });
    }
}
