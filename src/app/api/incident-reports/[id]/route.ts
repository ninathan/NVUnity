import { canRevealAnonymousReporter } from '@/lib/auth/roles';
import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth/staff";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { resolveReporterLabel } from "@/lib/incidentReporter";
import { parseCancellationReason } from "@/lib/cancellationReason";
import { checkIncidentArchiveAccess } from "@/lib/incidentArchiveAccess";

type IncidentStatus = "Received" | "In Progress" | "Completed" | "Cancelled";

type IncidentRow = {
    closed_at: string | null;
    retention_expires_at: string | null;
    retention_hold: boolean;
    archived_at: string | null;
    id: string;
    incident_code: string;
    incident_type: string;
    occurred_at: string;
    location: string;
    location_coordinates: string | null;
    description: string;
    photos: unknown;
    status: IncidentStatus;
    cancellation_reason: string | null;
    created_by: string | null;
    is_anonymous: boolean;
    created_at: string;
};

function extractPhotos(value: unknown) {
    if (!Array.isArray(value)) return [] as string[];

    return value
        .map((entry) => {
            if (typeof entry === "string") return entry;
            if (entry && typeof entry === "object") {
                const candidate = entry as Record<string, unknown>;
                const url = candidate.url ?? candidate.path ?? candidate.name ?? candidate.filePath ?? candidate.filename;
                return typeof url === "string" ? url : "";
            }
            return "";
        })
        .filter(Boolean);
}

function formatIncident(row: IncidentRow, reporterLabel: string, revealIdentity = false) {
    return {
        closed_at: row.closed_at,
        retention_expires_at: row.retention_expires_at,
        retention_hold: row.retention_hold,
        archived_at: row.archived_at,
        id: row.id,
        incident_code: row.incident_code,
        incident_type: row.incident_type,
        occurred_at: row.occurred_at,
        location: row.location,
        location_coordinates: row.location_coordinates,
        description: row.description,
        photos: extractPhotos(row.photos),
        status: row.status,
        cancellation_reason: row.cancellation_reason,
        created_by: row.is_anonymous && !revealIdentity ? null : row.created_by,
        is_anonymous: row.is_anonymous,
        reporter_label: row.is_anonymous && !revealIdentity ? "Anonymous resident" : reporterLabel,
        created_at: row.created_at,
    };
}

async function loadIncidentById(id: string, revealIdentity: boolean) {
    const supabase = createSupabaseAdminClient();
    const { data, error } = await supabase
        .from("incident_reports")
        .select("id, incident_code, incident_type, occurred_at, location, location_coordinates, description, photos, status, cancellation_reason, created_by, is_anonymous, created_at, closed_at, retention_expires_at, retention_hold, archived_at")
        .eq("id", id)
        .single();

    if (error || !data) {
        return { error: error?.message ?? "Incident not found." };
    }

    const row = data as IncidentRow;
    const reporterLabel = row.is_anonymous && !revealIdentity ? "Anonymous resident" : await resolveReporterLabel(supabase, row.created_by);
    return { incident: formatIncident(row, reporterLabel, revealIdentity) };
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
    try {
        const access = await requireStaff(["Admin", "Security"]);
        if (access.response) return access.response;
        const params = await context.params;
        const id = params?.id;

        if (!id) {
            return NextResponse.json({ error: "Incident id is required." }, { status: 400 });
        }

        const archiveError = await checkIncidentArchiveAccess(access.supabase, id, access.actor.role);
        if (archiveError) return archiveError;
        const result = await loadIncidentById(id, canRevealAnonymousReporter(access.actor.role));
        if ("error" in result) {
            return NextResponse.json({ error: result.error }, { status: 404 });
        }

        return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
    } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to load incident report.";
        return NextResponse.json({ error: message }, { status: 500 });
    }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
    try {
        const params = await context.params;
        const id = params?.id;

        if (!id) {
            return NextResponse.json({ error: "Incident id is required." }, { status: 400 });
        }

        const body = (await request.json()) as { status?: IncidentStatus; cancellation_reason?: unknown };
        if (!body.status || !(["Received", "In Progress", "Completed", "Cancelled"] as string[]).includes(body.status)) {
            return NextResponse.json({ error: "Status is required." }, { status: 400 });
        }
        if (body.status === "Completed") {
            return NextResponse.json({ error: "Complete the incident report form before resolving this incident." }, { status: 400 });
        }

        let cancellationReason: string | null = null;
        if (body.status === "Cancelled") {
            try { cancellationReason = parseCancellationReason(body.cancellation_reason); }
            catch (error) { return NextResponse.json({ error: (error as Error).message }, { status: 400 }); }
        }

        const staff = await requireStaff(["Admin", "Security"]);
        if (staff.response) return staff.response;
        const supabase = staff.supabase;
        const revealIdentity = canRevealAnonymousReporter(staff.actor.role);
        const archiveError = await checkIncidentArchiveAccess(supabase, id, staff.actor.role);
        if (archiveError) return archiveError;
        const update = supabase
            .from("incident_reports")
            .update(body.status === "Cancelled" ? { status: body.status, cancellation_reason: cancellationReason } : { status: body.status })
            .eq("id", id);
        if (!['Admin', 'Super Admin'].includes(staff.actor.role)) update.is('archived_at', null);
        const { data, error } = await update
            .select("id, incident_code, incident_type, occurred_at, location, location_coordinates, description, photos, status, cancellation_reason, created_by, is_anonymous, created_at, closed_at, retention_expires_at, retention_hold, archived_at")
            .single();

        if (error || !data) {
            return NextResponse.json({ error: error?.message ?? "Unable to update incident report." }, { status: 500 });
        }

        const row = data as IncidentRow;
        const reporterLabel = row.is_anonymous && !revealIdentity ? "Anonymous resident" : await resolveReporterLabel(supabase, row.created_by);
        return NextResponse.json({ incident: formatIncident(row, reporterLabel, revealIdentity) }, { headers: { "Cache-Control": "private, no-store" } });
    } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to update incident report.";
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
