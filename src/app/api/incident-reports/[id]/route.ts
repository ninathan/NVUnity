import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth/staff";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type IncidentStatus = "Received" | "In Progress" | "Completed" | "Cancelled";

type IncidentRow = {
    id: string;
    incident_code: string;
    incident_type: string;
    occurred_at: string;
    location: string;
    location_coordinates: string | null;
    description: string;
    photos: unknown;
    status: IncidentStatus;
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

async function resolveReporterLabel(supabase: ReturnType<typeof createSupabaseAdminClient>, createdBy: string | null) {
    if (!createdBy) return "System / mobile app";

    try {
        const { data, error } = await supabase.auth.admin.getUserById(createdBy);
        if (error || !data.user) return createdBy.slice(0, 8);

        const fullName = data.user.user_metadata?.full_name;
        if (typeof fullName === "string" && fullName.trim()) return fullName.trim();
        if (data.user.email) return data.user.email;
        return createdBy.slice(0, 8);
    } catch {
        return createdBy.slice(0, 8);
    }
}

function formatIncident(row: IncidentRow, reporterLabel: string) {
    return {
        id: row.id,
        incident_code: row.incident_code,
        incident_type: row.incident_type,
        occurred_at: row.occurred_at,
        location: row.location,
        location_coordinates: row.location_coordinates,
        description: row.description,
        photos: extractPhotos(row.photos),
        status: row.status,
        created_by: row.is_anonymous ? null : row.created_by,
        is_anonymous: row.is_anonymous,
        reporter_label: row.is_anonymous ? "Anonymous resident" : reporterLabel,
        created_at: row.created_at,
    };
}

async function loadIncidentById(id: string) {
    const supabase = createSupabaseAdminClient();
    const { data, error } = await supabase
        .from("incident_reports")
        .select("id, incident_code, incident_type, occurred_at, location, location_coordinates, description, photos, status, created_by, is_anonymous, created_at")
        .eq("id", id)
        .single();

    if (error || !data) {
        return { error: error?.message ?? "Incident not found." };
    }

    const row = data as IncidentRow;
    const reporterLabel = row.is_anonymous ? "Anonymous resident" : await resolveReporterLabel(supabase, row.created_by);
    return { incident: formatIncident(row, reporterLabel) };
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

        const result = await loadIncidentById(id);
        if ("error" in result) {
            return NextResponse.json({ error: result.error }, { status: 404 });
        }

        return NextResponse.json(result);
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

        const body = (await request.json()) as { status?: IncidentStatus };
        if (!body.status) {
            return NextResponse.json({ error: "Status is required." }, { status: 400 });
        }

        const staff = await requireStaff(["Admin", "Security"]);
        if (staff.response) return staff.response;
        const supabase = staff.supabase;
        const { data, error } = await supabase
            .from("incident_reports")
            .update({ status: body.status })
            .eq("id", id)
            .select("id, incident_code, incident_type, occurred_at, location, location_coordinates, description, photos, status, created_by, is_anonymous, created_at")
            .single();

        if (error || !data) {
            return NextResponse.json({ error: error?.message ?? "Unable to update incident report." }, { status: 500 });
        }

        const row = data as IncidentRow;
        const reporterLabel = row.is_anonymous ? "Anonymous resident" : await resolveReporterLabel(supabase, row.created_by);
        return NextResponse.json({ incident: formatIncident(row, reporterLabel) });
    } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to update incident report.";
        return NextResponse.json({ error: message }, { status: 500 });
    }
}