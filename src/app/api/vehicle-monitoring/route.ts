import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireStaff } from "@/lib/auth/staff";

type PlateLogRecord = {
    retention_expires_at: string | null;
    retention_hold: boolean;
    archived_at: string | null;
    id: string;
    plate_number: string;
    plate_type: string | null;
    confidence: number | null;
    detected_at: string;
    camera_name: string | null;
    image_url: string | null;
    status: string | null;
};

type PlateRegistryRecord = {
    id: string;
    full_name: string;
    resident_type: "Resident" | "Visitor";
    unit_number: string | null;
    plate_number: string;
    notes: string | null;
    created_at: string;
    updated_at: string;
};

function normalizePlate(value: string) {
    return value.trim().toUpperCase().replace(/\s+/g, "");
}

export async function GET(request: NextRequest) {
    try {
        const searchParams = request.nextUrl.searchParams;
        const archived = searchParams.get('archived') === 'true';
        if (archived) {
            const access = await requireStaff();
            if (access.response) return access.response;
        }
        const supabase = createSupabaseAdminClient();
        const query = searchParams.get("query")?.trim().toLowerCase() ?? "";
        const from = searchParams.get("from");
        const to = searchParams.get("to");
        const fromDate = from ? new Date(from) : null;
        const toDate = to ? new Date(to) : null;

        let plateLogsQuery = supabase
            .from("plate_logs")
            .select("id, plate_number, plate_type, confidence, detected_at, camera_name, image_url, status, retention_expires_at, retention_hold, archived_at")
            .order("detected_at", { ascending: false });
        plateLogsQuery = archived ? plateLogsQuery.not('archived_at', 'is', null) : plateLogsQuery.is('archived_at', null);

        if (fromDate && !Number.isNaN(fromDate.getTime())) {
            plateLogsQuery = plateLogsQuery.gte("detected_at", fromDate.toISOString());
        }

        if (toDate && !Number.isNaN(toDate.getTime())) {
            plateLogsQuery = plateLogsQuery.lt("detected_at", toDate.toISOString());
        }

        const [plateLogsResult, registryResult] = await Promise.all([
            plateLogsQuery.limit(fromDate || toDate ? 1000 : 100),
            supabase
                .from("vehicle_plate_registry")
                .select("id, full_name, resident_type, unit_number, plate_number, notes, created_at, updated_at")
                .order("updated_at", { ascending: false }),
        ]);

        if (plateLogsResult.error) {
            return NextResponse.json({ error: plateLogsResult.error.message }, { status: 500 });
        }

        if (registryResult.error) {
            return NextResponse.json({ error: registryResult.error.message }, { status: 500 });
        }

        const registryByPlate = new Map(
            (registryResult.data ?? []).map((entry) => [normalizePlate(entry.plate_number), entry as PlateRegistryRecord]),
        );

        const logs = (plateLogsResult.data ?? []).map((log) => {
            const registryEntry = registryByPlate.get(normalizePlate(log.plate_number));

            return {
                ...(log as PlateLogRecord),
                id: String(log.id),
                matched_owner: registryEntry
                    ? {
                        full_name: registryEntry.full_name,
                        resident_type: registryEntry.resident_type,
                        unit_number: registryEntry.unit_number,
                        notes: registryEntry.notes,
                    }
                    : null,
            };
        });

        const filteredLogs = query
            ? logs.filter((log) => {
                return [
                    log.plate_number,
                    log.plate_type ?? "",
                    log.camera_name ?? "",
                    log.status ?? "",
                    log.matched_owner?.full_name ?? "",
                    log.matched_owner?.resident_type ?? "",
                    log.matched_owner?.unit_number ?? "",
                ]
                    .map((value) => String(value).toLowerCase())
                    .some((value) => value.includes(query));
            })
            : logs;

        return NextResponse.json({
            logs: filteredLogs,
            registry: registryResult.data ?? [],
        });
    } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to load vehicle monitoring data.";
        return NextResponse.json({ error: message }, { status: 500 });
    }
}

export async function POST(request: NextRequest) {
    try {
        const body = (await request.json()) as Partial<PlateRegistryRecord>;
        const fullName = body.full_name?.trim();
        const residentType = body.resident_type;
        const plateNumber = body.plate_number ? normalizePlate(body.plate_number) : "";
        const unitNumber = body.unit_number?.trim() || null;
        const notes = body.notes?.trim() || null;

        if (!fullName || !residentType || !plateNumber) {
            return NextResponse.json({ error: "Full name, resident type, and plate number are required." }, { status: 400 });
        }

        const supabase = createSupabaseAdminClient();
        const { data: existingEntry, error: lookupError } = await supabase
            .from("vehicle_plate_registry")
            .select("id")
            .eq("plate_number", plateNumber)
            .maybeSingle();

        if (lookupError) {
            return NextResponse.json({ error: lookupError.message }, { status: 500 });
        }

        const savePayload = {
            full_name: fullName,
            resident_type: residentType,
            unit_number: unitNumber,
            plate_number: plateNumber,
            notes,
        };

        const mutation = existingEntry
            ? supabase
                .from("vehicle_plate_registry")
                .update(savePayload)
                .eq("id", existingEntry.id)
                .select("id, full_name, resident_type, unit_number, plate_number, notes, created_at, updated_at")
                .single()
            : supabase
                .from("vehicle_plate_registry")
                .insert(savePayload)
                .select("id, full_name, resident_type, unit_number, plate_number, notes, created_at, updated_at")
                .single();

        const { data, error } = await mutation;

        if (error || !data) {
            return NextResponse.json({ error: error?.message ?? "Unable to save vehicle registry entry." }, { status: 500 });
        }

        return NextResponse.json({ registryEntry: data }, { status: 201 });
    } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to save vehicle registry entry.";
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
