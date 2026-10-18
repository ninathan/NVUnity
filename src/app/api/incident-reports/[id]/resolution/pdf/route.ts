import { checkIncidentArchiveAccess } from "@/lib/incidentArchiveAccess";
import { resolveReporterLabel } from "@/lib/incidentReporter";
import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth/staff";
import { createIncidentResolutionPdf } from "@/lib/incidentResolutionPdf";
import { parseIncidentResolution } from "@/lib/incidentResolution";

export const runtime = "nodejs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const access = await requireStaff(["Admin", "Security"]);
        if (access.response) return access.response;
        const { id } = await params;
        if (!UUID.test(id)) return NextResponse.json({ error: "Invalid incident ID." }, { status: 400 });
        const archiveError = await checkIncidentArchiveAccess(access.supabase, id, access.actor.role);
        if (archiveError) return archiveError;
        const { data: report, error } = await access.supabase.from("notification_logs")
            .select("metadata,created_at").eq("category", "incident-resolution-report")
            .contains("metadata", { incident_id: id }).order("created_at", { ascending: false })
            .limit(1).maybeSingle();
        if (error) throw error;
        if (!report?.metadata?.form) return NextResponse.json({ error: "No completed report is available yet. Prepare the resolution report first." }, { status: 404 });
        const metadata = report.metadata as Record<string, unknown>;
        const controlNumber = typeof metadata.control_number === "string" ? metadata.control_number : `incident-${id}`;
        const identity = await access.supabase.from('incident_reports').select('is_anonymous').eq('id', id).single();
        if (identity.error) throw identity.error;
        let pdf: Buffer;
        if (!identity.data.is_anonymous && typeof metadata.pdf_base64 === "string") {
            pdf = Buffer.from(metadata.pdf_base64, "base64");
            if (pdf.subarray(0, 5).toString() !== "%PDF-") throw new Error("Invalid saved PDF.");
        } else {
            // Older reports saved the form but not the attachment bytes.
            const { data: incident, error: incidentError } = await access.supabase.from("incident_reports")
                .select("id,incident_code,incident_type,occurred_at,location,created_at,created_by,is_anonymous")
                .eq("id", id).maybeSingle();
            if (incidentError) throw incidentError;
            if (!incident) return NextResponse.json({ error: "Incident not found." }, { status: 404 });
            let reporterName = incident.is_anonymous ? "Anonymous resident" : "Resident";
            if (!incident.is_anonymous && incident.created_by) {
                reporterName = await resolveReporterLabel(access.supabase, incident.created_by);
            }
            const form = parseIncidentResolution(metadata.form);
            const safeForm = incident.is_anonymous ? { ...form, reporterContact: "", reporterAddress: "", relationship: "" } : form;
            pdf = await createIncidentResolutionPdf({ incident, form: safeForm, reporterName,
                reportControlNumber: controlNumber,
                preparedAt: typeof metadata.prepared_at === "string" ? metadata.prepared_at : report.created_at });
        }
        const disposition = new URL(request.url).searchParams.get("download") === "1" ? "attachment" : "inline";
        const filename = controlNumber.replace(/[^a-zA-Z0-9_-]/g, "_");
        return new Response(new Uint8Array(pdf), { headers: {
            "Content-Type": "application/pdf",
            "Content-Disposition": `${disposition}; filename="${filename}.pdf"`,
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        } });
    } catch (error) {
        console.error("Unable to load incident PDF:", error);
        return NextResponse.json({ error: "Unable to load the saved PDF. Please try again." }, { status: 500 });
    }
}
