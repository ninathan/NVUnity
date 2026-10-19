import { canRevealAnonymousReporter } from '@/lib/auth/roles';
import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth/staff";
import { resolveReporterLabels } from "@/lib/incidentReporter";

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

export async function GET(request: Request) {
    try {
        const archived = new URL(request.url).searchParams.get('archived') === 'true';
        const access = await requireStaff(archived ? ["Admin"] : ["Admin", "Security"]);
        if (access.response) return access.response;
        const supabase = access.supabase;
        const revealIdentity = canRevealAnonymousReporter(access.actor.role);
        const query = supabase
            .from("incident_reports")
            .select("id, incident_code, incident_type, occurred_at, location, location_coordinates, description, photos, status, cancellation_reason, created_by, is_anonymous, created_at, closed_at, retention_expires_at, retention_hold, archived_at");
        const { data, error } = await (archived ? query.not('archived_at', 'is', null) : query.is('archived_at', null))
            .order("created_at", { ascending: false });

        if (error) {
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        const rows = (data ?? []) as IncidentRow[];
        const uniqueCreatedBy = Array.from(new Set(rows.filter(row => !row.is_anonymous || revealIdentity).map((row) => row.created_by).filter((value): value is string => Boolean(value))));
        const reporterLabels = await resolveReporterLabels(supabase, uniqueCreatedBy);

        return NextResponse.json({
            incidents: rows.map((row) => formatIncident(row, row.created_by ? reporterLabels.get(row.created_by) ?? row.created_by.slice(0, 8) : "System / mobile app", revealIdentity)),
        }, { headers: { "Cache-Control": "private, no-store" } });
    } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to load incident reports.";
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
