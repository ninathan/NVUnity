import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth/staff";

export async function POST(request: Request) {
    try {
        const access = await requireStaff(["Admin"]);
        if (access.response) return access.response;

        let body: unknown;
        try {
            body = await request.json();
        } catch {
            return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
        }
        if (!body || typeof body !== "object" || Array.isArray(body)) {
            return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
        }

        const payload = body as Record<string, unknown>;
        const facilityName = typeof payload.facility_name === "string" ? payload.facility_name.trim() : "";
        const deviceId = typeof payload.device_id === "string" ? payload.device_id.trim() : "";
        if (!facilityName || facilityName.length > 120) {
            return NextResponse.json({ error: "Enter a facility name of 1 to 120 characters." }, { status: 400 });
        }
        if (!/^[A-Za-z0-9_-]{1,100}$/.test(deviceId)) {
            return NextResponse.json({ error: "Device ID must contain 1 to 100 letters, numbers, hyphens, or underscores." }, { status: 400 });
        }

        // Insert only: the unique device_id constraint prevents overwriting an existing facility.
        const { data, error } = await access.supabase.from("occupancy_devices")
            .insert({ facility_name: facilityName, device_id: deviceId, state: "pending", status: "offline" })
            .select("id, device_id, facility_name")
            .single();
        if (error?.code === "23505") {
            return NextResponse.json({ error: "This device ID is already registered. Use a different device ID." }, { status: 409 });
        }
        if (error || !data) {
            console.error("Unable to create facility:", error);
            return NextResponse.json({ error: "Unable to add the facility. Please try again." }, { status: 500 });
        }
        return NextResponse.json({ facility: data }, { status: 201 });
    } catch (error) {
        console.error("Facility creation failed:", error);
        return NextResponse.json({ error: "Unable to add the facility. Please try again." }, { status: 500 });
    }
}
