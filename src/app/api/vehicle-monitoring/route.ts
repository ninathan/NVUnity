import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireStaff } from "@/lib/auth/staff";
import { evidenceExtension } from "@/lib/workEvidence";
import { uuidPattern } from "@/lib/employees";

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
    movement_type: "entry" | "exit" | null;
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
    verification_status: "Pending" | "Approved" | "Rejected";
};

function normalizePlate(value: string) {
    return value.trim().toUpperCase().replace(/[\s-]+/g, "");
}

export async function GET(request: NextRequest) {
    try {
        const access = await requireStaff(["Admin", "Security"]);
        if (access.response) return access.response;
        const searchParams = request.nextUrl.searchParams;
        if (searchParams.get('resident_options') === 'true') {
            const residents = [];
            for (let offset = 0; ; offset += 500) {
                const { data, error } = await access.supabase.from('admin_users').select('auth_user_id,full_name,unit')
                    .eq('role', 'Resident').eq('status', 'Active').order('full_name').order('auth_user_id').range(offset, offset + 499);
                if (error) return NextResponse.json({ error: 'Unable to load resident accounts.' }, { status: 503 });
                residents.push(...(data || [])); if (!data || data.length < 500) break;
            }
            return NextResponse.json({ residents }, { headers: { 'Cache-Control': 'private, no-store' } });
        }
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
            .select("id, plate_number, plate_type, confidence, detected_at, camera_name, image_url, status, movement_type, retention_expires_at, retention_hold, archived_at")
            .order("detected_at", { ascending: false });
        plateLogsQuery = archived ? plateLogsQuery.not('archived_at', 'is', null) : plateLogsQuery.is('archived_at', null);

        if (fromDate && !Number.isNaN(fromDate.getTime())) {
            plateLogsQuery = plateLogsQuery.gte("detected_at", fromDate.toISOString());
        }

        if (toDate && !Number.isNaN(toDate.getTime())) {
            plateLogsQuery = plateLogsQuery.lt("detected_at", toDate.toISOString());
        }

        const [plateLogsResult, registryResult, approvedRegistryResult] = await Promise.all([
            plateLogsQuery.limit(fromDate || toDate ? 1000 : 100),
            supabase
                .from("vehicle_plate_registry")
                .select("id, full_name, resident_type, unit_number, plate_number, notes, created_at, updated_at, verification_status")
                .order("updated_at", { ascending: false }),
            supabase
                .from("vehicle_plate_registry")
                .select("id, full_name, resident_type, unit_number, plate_number, notes, created_at, updated_at, verification_status")
                .eq("verification_status", "Approved")
                .order("updated_at", { ascending: false }),
        ]);

        if (plateLogsResult.error) {
            return NextResponse.json({ error: plateLogsResult.error.message }, { status: 500 });
        }

        if (registryResult.error) {
            return NextResponse.json({ error: registryResult.error.message }, { status: 500 });
        }

        if (approvedRegistryResult.error) {
            return NextResponse.json({ error: approvedRegistryResult.error.message }, { status: 500 });
        }

        const registryByPlate = new Map(
            (approvedRegistryResult.data ?? []).map((entry) => [normalizePlate(entry.plate_number), entry as PlateRegistryRecord]),
        );

        const submissionsByPlate = new Map<string, PlateRegistryRecord>();
        // The query is newest first; retain the latest submission for unapproved plates.
        for (const entry of registryResult.data ?? []) {
            const plate = normalizePlate(entry.plate_number);
            if (!submissionsByPlate.has(plate)) submissionsByPlate.set(plate, entry as PlateRegistryRecord);
        }

        const logs = (plateLogsResult.data ?? []).map((log) => {
            const normalizedPlate = normalizePlate(log.plate_number);
            const registryEntry = registryByPlate.get(normalizedPlate);
            const submissionEntry = submissionsByPlate.get(normalizedPlate);
            const ownerEntry = registryEntry ?? submissionEntry;

            return {
                ...(log as PlateLogRecord),
                id: String(log.id),
                verification_status: ownerEntry?.verification_status ?? null,
                plate_owner: ownerEntry
                    ? {
                        full_name: ownerEntry.full_name,
                        resident_type: ownerEntry.resident_type,
                        unit_number: ownerEntry.unit_number,
                    }
                    : null,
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
            registry: approvedRegistryResult.data ?? [],
            pending_registry: (registryResult.data ?? []).filter(entry => entry.verification_status === "Pending"),
            can_remove: ['Admin', 'Super Admin'].includes(access.actor.role),
        });
    } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to load vehicle monitoring data.";
        return NextResponse.json({ error: message }, { status: 500 });
    }
}

export async function DELETE(request: NextRequest) {
    const access = await requireStaff();
    if (access.response) return access.response;
    let body;
    try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid removal request.' }, { status: 400 }); }
    if (!body || typeof body.id !== 'string' || !uuidPattern.test(body.id)
        || typeof body.updated_at !== 'string' || !Number.isFinite(Date.parse(body.updated_at))) {
        return NextResponse.json({ error: 'Reload the registration before removing it.' }, { status: 400 });
    }
    const { error } = await access.supabase.rpc('remove_registered_vehicle', { p_id: body.id, p_expected_updated_at: body.updated_at });
    if (error) return NextResponse.json({ error: error.code === 'PGRST202' ? 'Apply the registered vehicle removal migration first.' : error.message },
        { status: error.code === 'PGRST202' ? 503 : error.code === '40001' ? 409 : error.code === '42501' ? 403 : error.code === 'P0002' ? 404 : 400 });
    return NextResponse.json({ success: true });
}

export async function POST(request: NextRequest) {
    const access = await requireStaff(["Admin", "Security"]);
    if (access.response) return access.response;
    try {
        const multipart = request.headers?.get('content-type')?.includes('multipart/form-data');
        const form = multipart ? await request.formData() : null;
        const body = form ? Object.fromEntries(form.entries()) : await request.json();
        const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : '';
        const residentType = body.resident_type;
        const plateNumber = typeof body.plate_number === 'string' ? normalizePlate(body.plate_number) : '';
        const unit = typeof body.unit_number === 'string' ? body.unit_number.trim() : '';
        const notes = typeof body.notes === 'string' ? body.notes.trim() : '';
        if (!['Resident','Visitor'].includes(residentType) || fullName.length < 2 || fullName.length > 150
            || !/^[A-Z0-9]{4,10}$/.test(plateNumber) || unit.length > 100 || notes.length > 2000) {
            return NextResponse.json({ error: 'Enter a valid name, type and plate number (4?10 letters or numbers).' }, { status: 400 });
        }
        let owner: string | null = null;
        const documents: { kind: string; bytes: Uint8Array; extension: string }[] = [];
        if (residentType === 'Resident') {
            if (typeof body.resident_user_id !== 'string' || !uuidPattern.test(body.resident_user_id) || !unit) return NextResponse.json({ error: 'Select a resident account and enter their unit/address.' }, { status: 400 });
            owner = body.resident_user_id;
            const { data, error } = await access.supabase.from('admin_users').select('auth_user_id').eq('auth_user_id', owner).eq('role','Resident').eq('status','Active').maybeSingle();
            if (error || !data) return NextResponse.json({ error: 'Select an active resident account.' }, { status: 400 });
            for (const kind of ['or','cr']) {
                const file = form?.get(kind);
                if (!(file instanceof File) || !file.size || file.size > 5242880) return NextResponse.json({ error: 'Upload OR and CR photos, up to 5 MB each.' }, { status: 400 });
                const bytes = new Uint8Array(await file.arrayBuffer());
                const extension = evidenceExtension(bytes);
                if (extension !== 'jpg' && extension !== 'png') return NextResponse.json({ error: 'OR and CR must be JPG or PNG images.' }, { status: 400 });
                documents.push({ kind, bytes, extension });
            }
        }
        const paths: Record<string,string> = {};
        const folder = crypto.randomUUID();
        for (const doc of documents) {
            const path = `${owner}/${folder}/${doc.kind}.${doc.extension}`;
            const { error } = await access.supabase.storage.from('vehicle-registration-documents').upload(path,doc.bytes,
                { contentType: doc.extension === 'jpg' ? 'image/jpeg' : 'image/png', upsert: false });
            if (error) return NextResponse.json({ error: 'Unable to upload registration documents. Please retry.' }, { status: 503 });
            paths[doc.kind] = path;
        }
        const { data, error } = await access.supabase.rpc('register_staff_vehicle', {
            p_type: residentType, p_plate: plateNumber, p_name: fullName, p_unit: unit, p_notes: notes || null,
            p_resident_id: owner, p_or_path: paths.or || null, p_cr_path: paths.cr || null,
        });
        if (error) return NextResponse.json({ error: error.code === 'PGRST202' ? 'Apply the staff vehicle registration migration first.' : error.message },
            { status: error.code === 'PGRST202' ? 503 : error.code === '42501' ? 403 : error.code === '23505' ? 409 : 400 });
        return NextResponse.json({ id: data, verification_status: residentType === 'Visitor' ? 'Approved' : 'Pending' }, { status: 201 });
    } catch {
        return NextResponse.json({ error: 'Unable to read or save vehicle registration. Please check your entry and retry.' }, { status: 400 });
    }
}
