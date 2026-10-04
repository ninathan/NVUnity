import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireStaff } from "@/lib/auth/staff";

type OccupancyDeviceRecord = {
    id: string;
    device_id: string;
    facility_name: string;
    state: "occupied" | "vacant" | "pending" | string;
    status: "online" | "offline" | "pending" | string;
    signal_strength_dbm: number | null;
    last_seen: string | null;
    last_motion_at: string | null;
    trigger_count: number | null;
    api_key: string | null;
    metadata: Record<string, unknown> | null;
    created_at: string;
    updated_at: string;
};

type OccupancyEventRecord = {
    id: string;
    device_id: string | null;
    device_identifier: string;
    event_type: string;
    state: string;
    occurred_at: string;
    message: string | null;
    metadata: Record<string, unknown> | null;
};

const DEVICE_OFFLINE_TIMEOUT_MS = 90 * 1000; // 90 seconds

function normalizeState(value: string | null | undefined) {
    const normalized = (value ?? "pending").toString().trim().toLowerCase();
    if (normalized === "available") return "vacant";
    if (normalized === "in_use" || normalized === "busy") return "occupied";
    if (normalized === "occupied" || normalized === "vacant" || normalized === "pending") return normalized;
    return "pending";
}

function normalizeStatus(value: string | null | undefined) {
    const normalized = (value ?? "offline").toString().trim().toLowerCase();
    if (normalized === "online" || normalized === "offline" || normalized === "pending") return normalized;
    return "offline";
}

function getEffectiveStatus(
    status: string | null | undefined,
    lastSeen: string | null | undefined,
) {
    // No last_seen means the device cannot be considered online
    if (!lastSeen) {
        return "offline";
    }

    const lastSeenTime = new Date(lastSeen).getTime();

    // Invalid timestamp
    if (Number.isNaN(lastSeenTime)) {
        return "offline";
    }

    const elapsed = Date.now() - lastSeenTime;

    // Device hasn't communicated within the allowed timeout
    if (elapsed >= DEVICE_OFFLINE_TIMEOUT_MS) {
        return "offline";
    }

    // Device has recently communicated
    return normalizeStatus(status);
}

function formatRelativeTime(value: string | null | undefined) {
    if (!value) return "No activity";

    const timestamp = new Date(value).getTime();
    if (Number.isNaN(timestamp)) return "No activity";

    const diffMinutes = Math.max(0, Math.round((Date.now() - timestamp) / 60000));

    if (diffMinutes === 0) return "Just now";
    if (diffMinutes < 60) return `${diffMinutes} minute${diffMinutes === 1 ? "" : "s"} ago`;

    const diffHours = Math.round(diffMinutes / 60);
    if (diffHours < 24) return `${diffHours} hour${diffHours === 1 ? "" : "s"} ago`;

    const diffDays = Math.round(diffHours / 24);
    return `${diffDays} day${diffDays === 1 ? "" : "s"} ago`;
}

function isMissingTableError(message: string) {
    return /does not exist|relation .* not found|no such table/i.test(message);
}

export async function GET(request: Request) {
    try {
        const search = new URL(request.url).searchParams;
        const rawPage = search.get('event_page') ?? '1';
        if (!/^[1-9]\d{0,5}$/.test(rawPage)) return NextResponse.json({ error: 'Invalid event page.' }, { status: 400 });
        const eventPage = Number(rawPage);
        const pageSize = 10;
        const archived = search.get('events_archived') === 'true';
        if (archived) {
            const access = await requireStaff();
            if (access.response) return access.response;
        }
        const supabase = createSupabaseAdminClient();
        let eventQuery = supabase.from('occupancy_events')
            .select('id, device_id, device_identifier, event_type, state, occurred_at, message, metadata', { count: 'exact' });
        eventQuery = archived ? eventQuery.not('archived_at', 'is', null) : eventQuery.is('archived_at', null);

        const [devicesResult, eventsResult] = await Promise.all([
            supabase
                .from("occupancy_devices")
                .select(
                    "id, device_id, facility_name, state, status, signal_strength_dbm, last_seen, last_motion_at, trigger_count, api_key, metadata, created_at, updated_at",
                )
                .order("last_seen", { ascending: false })
                .limit(50),
            eventQuery.order('occurred_at', { ascending: false }).order('id', { ascending: false })
                .range((eventPage - 1) * pageSize, eventPage * pageSize - 1),
        ]);

        if (devicesResult.error) {
            if (isMissingTableError(devicesResult.error.message)) {
                return NextResponse.json({ devices: [], events: [] }, { status: 200 });
            }
            return NextResponse.json({ error: devicesResult.error.message }, { status: 500 });
        }

        const devices = (devicesResult.data ?? []) as OccupancyDeviceRecord[];
        const events = (eventsResult.data ?? []) as OccupancyEventRecord[];

        return NextResponse.json({
            // A cleanup can empty the last page between refreshes. Let the UI return to page one.
            events_error: eventsResult.error && eventsResult.error.code !== 'PGRST103' ? 'Sensor events are unavailable. Check the sensor-event retention migration.' : null,
            events_pagination: { page: eventPage, page_size: pageSize, total: eventsResult.count ?? 0,
                total_pages: Math.max(1, Math.ceil((eventsResult.count ?? 0) / pageSize)) },
            devices: devices.map((device) => ({
                id: device.id,
                device_id: device.device_id,
                facility_name: device.facility_name || "Unassigned Facility",
                state: normalizeState(device.state),

                status: getEffectiveStatus(
                    device.status,
                    device.last_seen,
                ),
                signal_strength_dbm: device.signal_strength_dbm,
                last_seen: device.last_seen,
                last_motion_at: device.last_motion_at,
                trigger_count: device.trigger_count ?? 0,
                last_trigger_label: formatRelativeTime(device.last_motion_at),
                last_seen_label: formatRelativeTime(device.last_seen),
                api_key: device.api_key,
                metadata: device.metadata ?? {},
                created_at: device.created_at,
                updated_at: device.updated_at,
            })),
            events: events.map((event) => ({
                id: event.id,
                device_id: event.device_id,
                device_identifier: event.device_identifier,
                event_type: event.event_type,
                state: normalizeState(event.state),
                occurred_at: event.occurred_at,
                message: event.message,
                metadata: event.metadata ?? {},
                occurred_at_label: formatRelativeTime(event.occurred_at),
            })),
        });
    } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to load occupancy data.";
        return NextResponse.json({ error: message }, { status: 500 });
    }
}

export async function POST(request: NextRequest) {
    try {
        const payload = (await request.json()) as {
            device_id?: string;
            facility_name?: string;
            api_key?: string;
            state?: string;
            status?: string;
            motion_detected?: boolean;
            signal_strength_dbm?: number | null;
            last_seen?: string | null;
            metadata?: Record<string, unknown>;
        };

        const deviceId = (payload.device_id ?? "").trim();
        const facilityName = (payload.facility_name ?? "Unassigned Facility").trim() || "Unassigned Facility";
        const apiKey = payload.api_key?.trim() || null;

        if (!deviceId) {
            return NextResponse.json({ error: "A device_id is required." }, { status: 400 });
        }

        const supabase = createSupabaseAdminClient();
        const normalizedState = normalizeState(payload.state ?? (payload.motion_detected ? "occupied" : "vacant"));
        const normalizedStatus = normalizeStatus(payload.status ?? "online");
        const timestamp = payload.last_seen ?? new Date().toISOString();
        const signalStrength = typeof payload.signal_strength_dbm === "number" ? payload.signal_strength_dbm : null;

        const { data: existingDevice, error: existingDeviceError } = await supabase
            .from("occupancy_devices")
            .select("id, device_id, api_key, trigger_count")
            .eq("device_id", deviceId)
            .maybeSingle();

        if (existingDeviceError) {
            if (isMissingTableError(existingDeviceError.message)) {
                return NextResponse.json({ error: "Occupancy monitoring tables have not been created yet." }, { status: 503 });
            }
            return NextResponse.json({ error: existingDeviceError.message }, { status: 500 });
        }

        if (apiKey && existingDevice && existingDevice.api_key && existingDevice.api_key !== apiKey) {
            return NextResponse.json({ error: "Invalid device API key." }, { status: 401 });
        }

        const nextTriggerCount = existingDevice?.trigger_count ?? 0;
        const isMotionEvent = Boolean(payload.motion_detected ?? normalizedState === "occupied");

        const { data: savedDevice, error: saveDeviceError } = await supabase
            .from("occupancy_devices")
            .upsert(
                {
                    device_id: deviceId,
                    facility_name: facilityName,
                    state: normalizedState,
                    status: normalizedStatus,
                    signal_strength_dbm: signalStrength,
                    last_seen: timestamp,
                    last_motion_at: isMotionEvent ? timestamp : existingDevice?.device_id ? undefined : null,
                    trigger_count: isMotionEvent ? nextTriggerCount + 1 : nextTriggerCount,
                    api_key: apiKey ?? existingDevice?.api_key ?? null,
                    metadata: payload.metadata ?? {},
                    updated_at: new Date().toISOString(),
                },
                { onConflict: "device_id" },
            )
            .select("id, device_id, facility_name, state, status, signal_strength_dbm, last_seen, last_motion_at, trigger_count")
            .single();

        if (saveDeviceError || !savedDevice) {
            return NextResponse.json({ error: saveDeviceError?.message ?? "Unable to save occupancy device." }, { status: 500 });
        }

        const { error: eventError } = await supabase.from("occupancy_events").insert({
            device_id: savedDevice.id,
            device_identifier: deviceId,
            event_type: isMotionEvent ? "motion_detected" : "heartbeat",
            state: normalizedState,
            occurred_at: timestamp,
            message: isMotionEvent ? "PIR motion detected" : "Heartbeat received",
            metadata: {
                facility_name: facilityName,
                signal_strength_dbm: signalStrength,
                status: normalizedStatus,
                motion_detected: isMotionEvent,
            },
        });

        if (eventError) {
            if (isMissingTableError(eventError.message)) {
                return NextResponse.json({ error: "Occupancy monitoring tables have not been created yet." }, { status: 503 });
            }
            return NextResponse.json({ error: eventError.message }, { status: 500 });
        }

        return NextResponse.json(
            {
                ok: true,
                device: savedDevice,
                event_type: isMotionEvent ? "motion_detected" : "heartbeat",
            },
            { status: 200 },
        );
    } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to update occupancy status.";
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
