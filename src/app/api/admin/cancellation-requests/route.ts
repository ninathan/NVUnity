import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth/staff";
import { isCancellationType } from "@/lib/cancellation";

export async function GET(request: Request) {
    try {
        const access = await requireStaff(["Admin", "Security"]);
        if (access.response) return access.response;
        const params = new URL(request.url).searchParams;
        const type = params.get("type");
        const status = params.get("status") || "Pending";
        const page = Number(params.get("page") || "1");
        const targetId = params.get("target_id");
        if (!isCancellationType(type) || !["Pending", "Approved", "Rejected"].includes(status)
            || !Number.isSafeInteger(page) || page < 1 || page > 100000
            || (targetId !== null && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetId))) {
            return NextResponse.json({ error: "Invalid cancellation filters." }, { status: 400 });
        }
        if (access.actor.role === "Security" && type !== "incident") {
            return NextResponse.json({ error: "Security can review incident cancellations only." }, { status: 403 });
        }
        let query = access.supabase.from("cancellation_requests")
            .select("id,target_type,target_id,target_code,requested_by,reason,status,requested_at,reviewed_at,review_note", { count: "exact" })
            .eq("target_type", type).eq("status", status);
        if (targetId) query = query.eq("target_id", targetId);
        const { data, error, count } = await query
            .order("requested_at", { ascending: false }).order("id", { ascending: false })
            .range((page - 1) * 10, page * 10 - 1);
        if (error) throw error;
        const anonymousIncidentIds = new Set<string>();
        const incidentIds = (data ?? []).filter(row => row.target_type === "incident").map(row => row.target_id);
        if (incidentIds.length) {
            const incidents = await access.supabase.from("incident_reports").select("id,is_anonymous").in("id", incidentIds);
            if (incidents.error) throw incidents.error;
            for (const incident of incidents.data ?? []) if (incident.is_anonymous) anonymousIncidentIds.add(incident.id);
        }
        const hidesReporter = (row: {target_type: string; target_id: string}) => access.actor.role !== 'Super Admin' && row.target_type === "incident" && anonymousIncidentIds.has(row.target_id);
        const ids = [...new Set((data ?? []).filter(row => !hidesReporter(row)).map(row => row.requested_by))];
        const names = new Map<string, string>();
        if (ids.length) {
            const users = await access.supabase.from("admin_users").select("auth_user_id,full_name").in("auth_user_id", ids);
            if (users.error) throw users.error;
            for (const user of users.data ?? []) names.set(user.auth_user_id, user.full_name);
        }
        return NextResponse.json({
            requests: (data ?? []).map(row => ({ ...row, requested_by: hidesReporter(row) ? null : row.requested_by, requester_name: hidesReporter(row) ? "Anonymous resident" : names.get(row.requested_by) || "Resident" })),
            total: count ?? 0,
        }, { headers: { "Cache-Control": "private, no-store" } });
    } catch (error) {
        console.error("Cancellation list failed", error);
        return NextResponse.json({ error: "Unable to load cancellation requests. Please try again." }, { status: 500 });
    }
}
