import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth/staff";

type ReservationStatus = "Pending" | "Confirmed" | "Cancelled";
const VALID_STATUSES: ReservationStatus[] = ["Pending", "Confirmed", "Cancelled"];

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await params;
    const reservationCode = code?.trim();

    const body = (await request.json()) as { status?: string };
    const status = body.status as ReservationStatus;

    if (!reservationCode) {
      return NextResponse.json({ error: "Reservation code is required." }, { status: 400 });
    }

    if (!status || !VALID_STATUSES.includes(status)) {
      return NextResponse.json({ error: "Invalid status value." }, { status: 400 });
    }

    const staff = await requireStaff();
    if (staff.response) return staff.response;
    const supabase = staff.supabase;

    const { data, error } = await supabase
      .from("facility_reservations")
      .update({ status })
      .eq("reservation_code", reservationCode)
      .select(
        "id, reservation_code, reservation_type, full_name, email, phone, unit_number, facility_name, reservation_date, reservation_time, reservation_end_time, price_per_hour, total_price, purpose, status, qr_payload, created_at",
      )
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    return NextResponse.json({ reservation: data }, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to update reservation status.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}