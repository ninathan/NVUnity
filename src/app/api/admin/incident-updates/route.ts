import { withEvidence } from '@/lib/workEvidence';
import { uuidPattern } from '@/lib/employees';
import type { StatusUpdate } from '@/lib/employeeStatusUpdates';
import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth/staff';
import { parseStatusReview } from '@/lib/employeeStatusUpdates';
import { statusUpdateError } from '@/lib/statusUpdateResponse';
export async function GET(request: NextRequest) {
    const access = await requireStaff(['Admin', 'Security']);
    if (access.response) return access.response;
    const id = request.nextUrl.searchParams.get('request_id'), source = request.nextUrl.searchParams.get('source');
    if ((id || source) && (!id || !uuidPattern.test(id) || !source || source !== 'incident')) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
    const updates: StatusUpdate[] = [];
    for (let offset = 0; ; offset += 100) {
        let query = access.supabase.from('employee_incident_updates').select('*,employees(full_name)');
        if (id) query = query.eq('request_id', id).eq('request_source', source!);
        const { data, error } = await query.order('submitted_at', { ascending: false }).order('id').range(offset, offset + 99);
        if (error) return statusUpdateError(error);
        updates.push(...(data || [])); if (!id || !data || data.length < 100) break;
    }
    return NextResponse.json({ updates: await withEvidence(access.supabase, updates) }, { headers: { 'Cache-Control': 'private, no-store' } });
}
export async function PATCH(request: NextRequest) {
    const access = await requireStaff(['Admin', 'Security']);
    if (access.response) return access.response;
    let payload;
    try { payload = parseStatusReview(await request.json()); }
    catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Invalid review.' }, { status: 400 }); }
    if (payload.p_approve) return NextResponse.json({ error: 'Complete the incident resolution form to approve this update.' }, { status: 400 });
    const { data, error } = await access.supabase.rpc('review_incident_work', payload);
    if (error) return statusUpdateError(error);
    return NextResponse.json(data);
}
