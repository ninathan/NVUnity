import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth/staff";
import { parseCancellationReason } from "@/lib/cancellationReason";
import { isVisitorFullyPaid } from "@/lib/visitorPayment";

type ReservationStatus = "Pending" | "Confirmed" | "Cancelled";
const VALID_STATUSES: ReservationStatus[] = ["Pending", "Confirmed", "Cancelled"];

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await params;
    const reservationCode = code?.trim();

    const body = (await request.json()) as { status?: string; cancellation_reason?: unknown };
    const status = body.status as ReservationStatus;

    if (!reservationCode) {
      return NextResponse.json({ error: "Reservation code is required." }, { status: 400 });
    }

    if (!status || !VALID_STATUSES.includes(status)) {
      return NextResponse.json({ error: "Invalid status value." }, { status: 400 });
    }

    let cancellationReason: string | null = null;
    if (status === "Cancelled") {
      try { cancellationReason = parseCancellationReason(body.cancellation_reason); }
      catch (error) { return NextResponse.json({ error: (error as Error).message }, { status: 400 }); }
    }

    const staff = await requireStaff();
    if (staff.response) return staff.response;
    const supabase = staff.supabase;

    let visitorPayment: { amount: number; total: number } | null = null;
    if (status === "Confirmed") {
      const { data: booking, error: bookingError } = await supabase.from("facility_reservations")
        .select("reservation_type, total_price, downpayment_amount").eq("reservation_code", reservationCode).maybeSingle();
      if (bookingError) return NextResponse.json({ error: "Unable to check booking payment." }, { status: 500 });
      if (!booking) return NextResponse.json({ error: "Reservation not found." }, { status: 404 });
      if (booking.reservation_type === "Visitor") {
        const amount = booking.downpayment_amount == null ? null : Number(booking.downpayment_amount);
        const total = Number(booking.total_price);
        if (!isVisitorFullyPaid(amount, total)) {
          return NextResponse.json({ error: "Visitor booking must be fully paid before confirmation. Open its details and record the full amount received." }, { status: 409 });
        }
        visitorPayment = { amount: amount!, total };
      }
    }

    let update = supabase.from("facility_reservations")
      .update(status === "Cancelled" ? { status, cancellation_reason: cancellationReason } : { status })
      .eq("reservation_code", reservationCode);
    if (visitorPayment) {
      // Recheck the values when writing so a concurrent payment edit cannot confirm an unpaid booking.
      update = update.eq("reservation_type", "Visitor")
        .eq("downpayment_amount", visitorPayment.amount).eq("total_price", visitorPayment.total);
    }
    const { data, error } = await update
      .select(
        "id, reservation_code, reservation_type, full_name, email, phone, unit_number, facility_name, reservation_date, reservation_time, reservation_end_time, price_per_hour, total_price, purpose, status, cancellation_reason, qr_payload, created_at, closed_at, retention_expires_at, retention_hold, archived_at, retention_financial_settled_at, retention_cancelled_at",
      )
      .single();

    if (error) return NextResponse.json({ error: error.code === "PGRST116" ? "Booking details changed. Refresh and check the payment before confirming." : error.message }, { status: error.code === "PGRST116" ? 409 : 400 });

    return NextResponse.json({ reservation: data }, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to update reservation status.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
