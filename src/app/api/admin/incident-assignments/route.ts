import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth/staff';
import { uuidPattern } from '@/lib/employees';
import { parseIncidentAssignment } from '@/lib/incidentResponders';

function failure(error: { code?: string; message: string }) {
    const missing = ['42P01', 'PGRST202', 'PGRST205'].includes(error.code || '');
    return NextResponse.json({ error: missing ? 'Apply the incident responders migration to enable assignments.' : error.message },
        { status: missing ? 503 : error.code === '42501' ? 403 : error.code === '40001' ? 409 : error.code === 'P0002' ? 404 : 400 });
}
export async function GET(request: NextRequest) {
    const access = await requireStaff(['Admin', 'Security']);
    if (access.response) return access.response;
    const id = request.nextUrl.searchParams.get('incident_id');
    if (!id || !uuidPattern.test(id)) return NextResponse.json({ error: 'Invalid incident.' }, { status: 400 });
    const { data: incident, error } = await access.supabase.from('incident_reports').select('id').eq('id', id).maybeSingle();
    if (error) return failure(error);
    if (!incident) return NextResponse.json({ error: 'Incident not found.' }, { status: 404 });
    const assignments: unknown[] = [];
    for (let offset = 0; ; offset += 500) {
        const { data, error } = await access.supabase.from('incident_responder_assignments').select('id,employee_id,assigned_at,ended_at,assignment_note,end_reason')
            .eq('incident_id', id).order('assigned_at', { ascending: false }).order('id').range(offset, offset + 499);
        if (error) return failure(error);
        assignments.push(...(data || []));
        if (!data || data.length < 500) break;
    }
    return NextResponse.json({ assignments }, { headers: { 'Cache-Control': 'private, no-store' } });
}
export async function POST(request: NextRequest) {
    const access = await requireStaff(['Admin', 'Security']);
    if (access.response) return access.response;
    let payload;
    try { payload = parseIncidentAssignment(await request.json()); }
    catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Invalid assignment.' }, { status: 400 }); }
    const { data, error } = await access.supabase.rpc('assign_incident_responder', payload);
    if (error) return failure(error);
    return NextResponse.json({ assignment_id: data });
}
