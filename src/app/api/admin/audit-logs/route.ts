import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth/staff";

export async function GET(request: NextRequest) {
    try {
        const staff = await requireStaff();
        if (staff.response) return staff.response;
        const params = request.nextUrl.searchParams;
        const requestedPage = Number(params.get("page") || 1);
        if (!Number.isSafeInteger(requestedPage) || requestedPage < 1 || requestedPage > 100000) {
            return NextResponse.json({ error: "Invalid page." }, { status: 400 });
        }
        const action = params.get("action") || "";
        const from = params.get("from") || "";
        const to = params.get("to") || "";
        const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) &&
            !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
        if ((from && !isDate(from)) || (to && !isDate(to)) || (from && to && from > to)) {
            return NextResponse.json({ error: "Choose a valid date range." }, { status: 400 });
        }
        let query = staff.supabase.from("audit_logs")
            .select("id, occurred_at, actor_name, actor_role, action, entity_type, entity_id, outcome, details", { count: "exact" })
            .order("occurred_at", { ascending: false }).order("id", { ascending: false });
        if (action) query = query.eq("action", action);
        // Calendar filters use Philippine time to match the page labels.
        if (from) query = query.gte("occurred_at", from + "T00:00:00+08:00");
        if (to) {
            const exclusiveEnd = new Date(Date.parse(to + "T00:00:00+08:00") + 86400000);
            query = query.lt("occurred_at", exclusiveEnd.toISOString());
        }
        const pageSize = 20;
        const { data, count, error } = await query.range((requestedPage - 1) * pageSize, requestedPage * pageSize - 1);
        if (error) {
            console.error("Audit log query failed:", error);
            return NextResponse.json({ error: "Unable to load audit logs. Verify that the audit-log migration has been applied." }, { status: 500 });
        }
        let logs = data ?? [];
        if (staff.actor.role !== 'Super Admin') {
            const incidentIds = logs.filter(row => row.entity_type === 'incident_reports').map(row => row.entity_id);
            if (incidentIds.length) {
                const incidents = await staff.supabase.from('incident_reports').select('id,is_anonymous').in('id', incidentIds);
                if (incidents.error) throw incidents.error;
                const anonymousIds = new Set((incidents.data ?? []).filter(row => row.is_anonymous).map(row => row.id));
                logs = logs.map(row => row.entity_type === 'incident_reports' && anonymousIds.has(row.entity_id)
                    && !['Admin', 'Super Admin', 'Security', 'Employee', 'System'].includes(row.actor_role)
                    ? { ...row, actor_name: 'Anonymous resident', details: {} } : row);
            }
        }
        return NextResponse.json({ logs, total: count || 0, pageSize }, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
        console.error("Audit log request failed:", error);
        return NextResponse.json({ error: "Unable to load audit logs." }, { status: 500 });
    }
}
