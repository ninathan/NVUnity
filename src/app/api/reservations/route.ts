import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendNotificationEmailSafely } from "@/lib/notifications/sendNotificationEmail";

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
    payment_method: string | null;
    payment_status: string | null;
    downpayment_amount: number | null;
    proof_of_payment_uri: string | null;
};

type ReservationPayload = {
    reservationType: ReservationType;
    fullName: string;
    email: string;
    phone?: string;
    unitNumber?: string;
    facilityName: string;
    reservationDate: string;
    reservationTime: string;
    reservationEndTime: string;
    purpose: string;
};

const FACILITY_SCHEDULES = {
    "Basketball Court": { openingTime: "06:00 AM", closingTime: "10:00 PM" },
    "Multipurpose Hall": { openingTime: "06:00 AM", closingTime: "11:00 PM" },
    "Second Floor Clubhouse": { openingTime: "07:00 AM", closingTime: "08:00 PM" },
} as const;

const FACILITY_RATES = {
    "Basketball Court": { Resident: 250, Visitor: 350 },
    "Multipurpose Hall": { Resident: 7500, Visitor: 7500 },
    "Second Floor Clubhouse": { Resident: 300, Visitor: 300 },
} as const;

const FACILITY_NAMES = new Set(Object.keys(FACILITY_SCHEDULES));

function generateTimeSlots(openingTime: string, closingTime: string) {
    const slots: string[] = [];
    const startMinutes = parseTimeToMinutes(openingTime);
    const endMinutes = parseTimeToMinutes(closingTime);

    for (let currentMinutes = startMinutes; currentMinutes < endMinutes; currentMinutes += 30) {
        const currentHour = Math.floor(currentMinutes / 60);
        const currentMinute = currentMinutes % 60;
        const period = currentHour >= 12 ? "PM" : "AM";
        const hour12 = currentHour % 12 === 0 ? 12 : currentHour % 12;

        slots.push(`${hour12.toString().padStart(2, "0")}:${currentMinute.toString().padStart(2, "0")} ${period}`);
    }

    return slots;
}

function parseTimeToMinutes(timeValue: string) {
    const [timePart, period] = timeValue.split(" ");
    const [hoursValue, minutesValue] = timePart.split(":");
    let hours = Number(hoursValue);
    const minutes = Number(minutesValue);

    if (period === "AM") {
        if (hours === 12) {
            hours = 0;
        }
    } else if (hours !== 12) {
        hours += 12;
    }

    return hours * 60 + minutes;
}

function createReservationCode() {
    return `RF-${new Date().getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

function formatReservation(row: Record<string, unknown>): ReservationRecord {
    const rawStatus = String(row.status ?? "Pending");
    const status: ReservationStatus =
        rawStatus === "Cancelled"
            ? "Cancelled"
            : rawStatus === "Confirmed"
              ? "Confirmed"
              : "Pending";

    return {
        id: String(row.id),
        reservation_code: String(row.reservation_code),
        reservation_type: row.reservation_type === "Visitor" ? "Visitor" : "Resident",
        full_name: String(row.full_name),
        email: String(row.email),
        phone: (row.phone as string | null) ?? null,
        unit_number: (row.unit_number as string | null) ?? null,
        facility_name: String(row.facility_name),
        reservation_date: String(row.reservation_date),
        reservation_time: String(row.reservation_time),
        reservation_end_time: (row.reservation_end_time as string | null) ?? null,
        price_per_hour: Number(row.price_per_hour ?? 0),
        total_price: Number(row.total_price ?? 0),
        purpose: String(row.purpose),
        status,
        qr_payload: String(row.qr_payload),
        created_at: String(row.created_at),
        payment_method: (row.payment_method as string | null) ?? null,
        payment_status: (row.payment_status as string | null) ?? null,
        downpayment_amount: row.downpayment_amount == null ? null : Number(row.downpayment_amount),
        proof_of_payment_uri: (row.proof_of_payment_uri as string | null) ?? null,
    };
}

function buildValidationUrl(request: NextRequest, code: string) {
    return new URL(`/reservation/validate?code=${encodeURIComponent(code)}`, request.url).toString();
}

export async function GET() {
    try {
        const supabase = createSupabaseAdminClient();
        const { data, error } = await supabase
            .from("facility_reservations")
            .select(
                "id, reservation_code, reservation_type, full_name, email, phone, unit_number, facility_name, reservation_date, reservation_time, reservation_end_time, price_per_hour, total_price, purpose, status, qr_payload, created_at, payment_method, payment_status, downpayment_amount, proof_of_payment_uri, payment_method, payment_status, downpayment_amount, proof_of_payment_uri",
            )
            .order("reservation_date", { ascending: true })
            .order("reservation_time", { ascending: true });

        if (error) {
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        return NextResponse.json({ reservations: (data ?? []).map((row) => formatReservation(row as Record<string, unknown>)) });
    } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to load reservations.";
        return NextResponse.json({ error: message }, { status: 500 });
    }
}

export async function POST(request: NextRequest) {
    try {
        const body = (await request.json()) as Partial<ReservationPayload>;
        const reservationType = body.reservationType;
        const fullName = body.fullName?.trim();
        const email = body.email?.trim().toLowerCase();
        const phone = body.phone?.trim() || null;
        const unitNumber = body.unitNumber?.trim() || null;
        const facilityName = body.facilityName?.trim();
        const reservationDate = body.reservationDate?.trim();
        const reservationTime = body.reservationTime?.trim();
        const reservationEndTime = body.reservationEndTime?.trim();
        const purpose = body.purpose?.trim();

        if (!reservationType || !fullName || !email || !facilityName || !reservationDate || !reservationTime || !reservationEndTime || !purpose) {
            return NextResponse.json({ error: "Please complete all required reservation fields." }, { status: 400 });
        }

        if (!FACILITY_NAMES.has(facilityName)) {
            return NextResponse.json({ error: "Selected facility is not available." }, { status: 400 });
        }

        const facilitySchedule = FACILITY_SCHEDULES[facilityName as keyof typeof FACILITY_SCHEDULES];
        const facilityRates = FACILITY_RATES[facilityName as keyof typeof FACILITY_RATES];
        const durationMinutes = parseTimeToMinutes(reservationEndTime) - parseTimeToMinutes(reservationTime);
        const baseRate = facilityRates[reservationType as keyof typeof facilityRates];
        const extensionRate = facilityName === "Multipurpose Hall" ? 1000 : baseRate;
        const pricePerHour = facilityName === "Multipurpose Hall" ? 7500 : baseRate;
        const totalPrice = facilityName === "Multipurpose Hall"
            ? durationMinutes > 180
                ? 7500 + Math.ceil((durationMinutes - 180) / 60) * 1000
                : 7500
            : Math.round((baseRate * durationMinutes) / 60);

        if (!generateTimeSlots(facilitySchedule.openingTime, facilitySchedule.closingTime).includes(reservationTime)) {
            return NextResponse.json({ error: "Please choose a valid start time within the facility hours." }, { status: 400 });
        }

        if (!generateTimeSlots(facilitySchedule.openingTime, facilitySchedule.closingTime).includes(reservationEndTime)) {
            return NextResponse.json({ error: "Please choose a valid end time within the facility hours." }, { status: 400 });
        }

        if (parseTimeToMinutes(reservationEndTime) <= parseTimeToMinutes(reservationTime)) {
            return NextResponse.json({ error: "The end time must be after the start time." }, { status: 400 });
        }

        if (reservationType === "Resident" && !unitNumber) {
            return NextResponse.json({ error: "Resident reservations require a unit number." }, { status: 400 });
        }

        const supabase = createSupabaseAdminClient();
        const { data: existingReservation, error: existingError } = await supabase
            .from("facility_reservations")
            .select("id, reservation_time, reservation_end_time")
            .eq("facility_name", facilityName)
            .eq("reservation_date", reservationDate)
            .neq("status", "Cancelled")
            .order("reservation_time", { ascending: true });

        if (existingError) {
            return NextResponse.json({ error: existingError.message }, { status: 400 });
        }

        const requestedStart = parseTimeToMinutes(reservationTime);
        const requestedEnd = parseTimeToMinutes(reservationEndTime);

        const hasConflict = (existingReservation ?? []).some((reservation) => {
            const existingStart = parseTimeToMinutes(String(reservation.reservation_time));
            const existingEnd = parseTimeToMinutes(String(reservation.reservation_end_time ?? reservation.reservation_time));

            return requestedStart < existingEnd && requestedEnd > existingStart;
        });

        if (hasConflict) {
            return NextResponse.json({ error: "That facility and time range are already reserved for the selected date." }, { status: 409 });
        }

        const reservationCode = createReservationCode();
        const validationUrl = buildValidationUrl(request, reservationCode);

        const { data: insertedReservation, error: insertError } = await supabase
            .from("facility_reservations")
            .insert({
                reservation_code: reservationCode,
                reservation_type: reservationType,
                full_name: fullName,
                email,
                phone,
                unit_number: unitNumber,
                facility_name: facilityName,
                reservation_date: reservationDate,
                reservation_time: reservationTime,
                reservation_end_time: reservationEndTime,
                price_per_hour: pricePerHour,
                total_price: totalPrice,
                purpose,
                status: "Pending",
                qr_payload: validationUrl,
            })
            .select(
                "id, reservation_code, reservation_type, full_name, email, phone, unit_number, facility_name, reservation_date, reservation_time, reservation_end_time, price_per_hour, total_price, purpose, status, qr_payload, created_at",
            )
            .single();

        if (insertError || !insertedReservation) {
            return NextResponse.json({ error: insertError?.message ?? "Unable to save reservation." }, { status: 400 });
        }

        let emailWarning: string | null = null;

        try {
            await sendNotificationEmailSafely({
                to: email,
                subject: "Your NVUnity reservation is pending approval",
                html: `
                    <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #0B1F3A;">
                        <h2 style="margin: 0 0 12px;">Reservation submitted</h2>
                        <p style="margin: 0 0 12px;">Your NVUnity facility reservation has been submitted and is now pending approval.</p>
                        <table style="border-collapse: collapse; margin: 0 0 16px;">
                            <tr><td style="padding: 4px 12px 4px 0; font-weight: 700;">Code</td><td style="padding: 4px 0;">${reservationCode}</td></tr>
                            <tr><td style="padding: 4px 12px 4px 0; font-weight: 700;">Facility</td><td style="padding: 4px 0;">${facilityName}</td></tr>
                            <tr><td style="padding: 4px 12px 4px 0; font-weight: 700;">Date</td><td style="padding: 4px 0;">${reservationDate}</td></tr>
                            <tr><td style="padding: 4px 12px 4px 0; font-weight: 700;">Time</td><td style="padding: 4px 0;">${reservationTime} - ${reservationEndTime}</td></tr>
                            <tr><td style="padding: 4px 12px 4px 0; font-weight: 700;">Rate</td><td style="padding: 4px 0;">${pricePerHour}/hr</td></tr>
                            <tr><td style="padding: 4px 12px 4px 0; font-weight: 700;">Total</td><td style="padding: 4px 0;">${totalPrice}</td></tr>
                            <tr><td style="padding: 4px 12px 4px 0; font-weight: 700;">Status</td><td style="padding: 4px 0;">Pending</td></tr>
                        </table>
                        <p style="margin: 0 0 12px; color: #64748B;">Keep this validation link for checking reservation details:</p>
                        <p style="margin: 0; word-break: break-all;">${validationUrl}</p>
                    </div>
                `,
                text: `Your NVUnity reservation has been submitted and is pending approval. Code: ${reservationCode}. Facility: ${facilityName}. Date: ${reservationDate}. Time: ${reservationTime} - ${reservationEndTime}. Rate: ${pricePerHour}/hr. Total: ${totalPrice}. Validation link: ${validationUrl}`,
                category: "reservation-pending",
                metadata: {
                    reservationCode,
                    facilityName,
                    reservationDate,
                    reservationTime,
                    reservationEndTime,
                    pricePerHour,
                    totalPrice,
                    reservationType,
                    status: "Pending",
                },
            });
        } catch (error) {
            emailWarning = error instanceof Error ? error.message : "Unable to send reservation status email.";
        }

        return NextResponse.json(
            {
                reservation: formatReservation(insertedReservation as Record<string, unknown>),
                validationUrl,
                ...(emailWarning ? { warning: emailWarning } : {}),
            },
            { status: 201 },
        );
    } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to create reservation.";
        return NextResponse.json({ error: message }, { status: 500 });
    }
}