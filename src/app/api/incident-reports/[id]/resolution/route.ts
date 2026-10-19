import { checkIncidentArchiveAccess } from "@/lib/incidentArchiveAccess";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth/staff";
import { createIncidentResolutionPdf } from "@/lib/incidentResolutionPdf";
import { resolveReporterLabel } from "@/lib/incidentReporter";
import { parseIncidentResolution } from "@/lib/incidentResolution";
import { sendNotificationEmailSafely } from "@/lib/notifications/sendNotificationEmail";

export const runtime = "nodejs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function escapeHtml(value: string) {
    return value.replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] || character);
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
    try {
        const access = await requireStaff(["Admin", "Security"]);
        if (access.response) return access.response;
        const { id } = await context.params;
        if (!UUID.test(id)) return NextResponse.json({ error: "Invalid incident ID." }, { status: 400 });
        const archiveError = await checkIncidentArchiveAccess(access.supabase, id, access.actor.role);
        if (archiveError) return archiveError;
        const { data, error } = await access.supabase.from("notification_logs")
            .select("status,created_at,sent_at,metadata,error_message")
            .eq("category", "incident-resolution-report")
            .contains("metadata", { incident_id: id })
            .order("created_at", { ascending: false }).limit(1).maybeSingle();
        if (error) throw error;
        const metadata = data?.metadata && typeof data.metadata === "object" ? data.metadata as Record<string, unknown> : {};
        const incident = await access.supabase.from('incident_reports').select('is_anonymous').eq('id', id).single();
        if (incident.error) throw incident.error;
        const form = metadata.form && typeof metadata.form === 'object' ? metadata.form as Record<string, unknown> : null;
        const safeForm = incident.data.is_anonymous && form ? { ...form, reporterContact: '', reporterAddress: '', relationship: '' } : form;
        return NextResponse.json({ report: data ? {
            status: data.status, createdAt: data.created_at, sentAt: data.sent_at,
            controlNumber: metadata.control_number,
            form: safeForm,
            error: data.status === "failed" ? 'Delivery failed. Please retry.' : null,
        } : null }, { headers: { "Cache-Control": "private, no-store" } });
    } catch (error) {
        console.error("Unable to load incident resolution report", error);
        return NextResponse.json({ error: "Unable to load the incident report." }, { status: 500 });
    }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
    try {
        const access = await requireStaff(["Admin", "Security"]);
        if (access.response) return access.response;
        const { id } = await context.params;
        if (!UUID.test(id)) return NextResponse.json({ error: "Invalid incident ID." }, { status: 400 });
        const archiveError = await checkIncidentArchiveAccess(access.supabase, id, access.actor.role);
        if (archiveError) return archiveError;

        let form;
        let responderUpdateId: string | undefined;
        try {
            const body = await request.json();
            form = parseIncidentResolution(body.form);
            if (body.responder_update_id != null) {
                if (typeof body.responder_update_id !== 'string' || !UUID.test(body.responder_update_id)) throw new Error('Invalid responder update.');
                responderUpdateId = body.responder_update_id;
            }
        }
        catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid incident report form." }, { status: 400 }); }


        const { data: incident, error: incidentError } = await access.supabase.from("incident_reports")
            .select("id,incident_code,incident_type,occurred_at,location,description,created_at,created_by,is_anonymous,status")
            .eq("id", id).single();
        if (incidentError || !incident) return NextResponse.json({ error: "Incident not found." }, { status: 404 });
        if (incident.status === "Cancelled") return NextResponse.json({ error: "A cancelled incident cannot be resolved." }, { status: 409 });
        if (!incident.created_by) return NextResponse.json({ error: "This incident has no reporter account to email." }, { status: 422 });

        const { data: reporter, error: reporterError } = await access.supabase.auth.admin.getUserById(incident.created_by);
        const recipientEmail = reporter?.user?.email;
        if (reporterError || !recipientEmail) return NextResponse.json({ error: "The reporter has no email address on their account." }, { status: 422 });

        // Keep an anonymous reporter's name and contact out of the PDF and log metadata.
        const safeForm = incident.is_anonymous ? {
            ...form, reporterContact: "", reporterAddress: "", relationship: "", reporterSignature: "", dateSigned: "",
        } : form;
        const reporterName = incident.is_anonymous ? "Anonymous resident"
            : await resolveReporterLabel(access.supabase, incident.created_by);
        const reportYear = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", year: "numeric" }).format(new Date(incident.created_at));
        const controlNumber = `INTR-HOA-${reportYear}-${id.slice(0, 8).toUpperCase()}`;
        const reportHash = createHash("sha256").update(JSON.stringify({ id, form: safeForm })).digest("hex");

        const resolutionClient = access.supabase;
        async function finalizeIncident() {
            if (responderUpdateId) {
                const { error } = await resolutionClient.rpc('review_incident_work', {
                    p_update_id: responderUpdateId, p_approve: true, p_note: 'Verified through the incident resolution report.', p_incident_id: id,
                });
                if (error) return NextResponse.json({ error: error.message }, { status: error.code === '42501' ? 403 : 409 });
            } else if (incident!.status !== 'Completed') {
                const { data: updated, error } = await resolutionClient.from('incident_reports').update({ status: 'Completed' }).eq('id', id)
                    .in('status', ['Received', 'In Progress']).select('id').maybeSingle();
                if (error || !updated) return NextResponse.json({ error: 'Incident status changed. Refresh and try again.' }, { status: 409 });
            }
            return null;
        }

        const { data: alreadySent, error: sentError } = await access.supabase.from("notification_logs")
            .select("id")
            .eq("category", "incident-resolution-report").eq("status", "sent")
            .contains("metadata", { incident_id: id, report_hash: reportHash })
            .limit(1).maybeSingle();
        if (sentError) throw sentError;
        if (alreadySent) {
            const finalizeError = await finalizeIncident();
            if (finalizeError) return finalizeError;
            return NextResponse.json({ status: "Completed", sent: true, alreadySent: true, controlNumber });
        }

        const preparedAt = new Date().toISOString();
        const pdf = await createIncidentResolutionPdf({ incident, form: safeForm, reporterName, reportControlNumber: controlNumber, preparedAt });

        const finalizeError = await finalizeIncident();
        if (finalizeError) return finalizeError;

        try {
            await sendNotificationEmailSafely({
                to: recipientEmail,
                subject: `Resolved incident report ${incident.incident_code} - ${controlNumber}`,
                html: `<p>Your incident report <strong>${escapeHtml(incident.incident_code)}</strong> has been resolved.</p><p>The completed Northview 2 HOA incident report is attached as a PDF.</p><p><strong>Report control number:</strong> ${escapeHtml(controlNumber)}</p>`,
                text: `Your incident report ${incident.incident_code} has been resolved. The completed Northview 2 HOA incident report is attached as a PDF. Report control number: ${controlNumber}.`,
                attachments: [{ filename: `${controlNumber}.pdf`, content: pdf }],
                idempotencyKey: `incident-resolution-${reportHash}`,
                category: "incident-resolution-report",
                metadata: { incident_id: id, report_hash: reportHash, control_number: controlNumber, prepared_at: preparedAt, form: safeForm, pdf_base64: pdf.toString("base64") },
            });
        } catch (error) {
            console.error("Incident resolution email failed", error);
            return NextResponse.json({ error: "Incident marked resolved, but the PDF email was not sent. Retry from this report form.", status: "Completed" }, { status: 502 });
        }

        return NextResponse.json({ status: "Completed", sent: true, controlNumber });
    } catch (error) {
        console.error("Unable to resolve incident", error);
        return NextResponse.json({ error: "Unable to prepare the incident report. Please try again." }, { status: 500 });
    }
}
