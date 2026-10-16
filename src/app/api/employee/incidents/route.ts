import { NextRequest, NextResponse } from 'next/server';
import { requireEmployee } from '@/lib/auth/employee';
import { uuidPattern } from '@/lib/employees';
import { incidentAccessError } from '@/lib/employeeIncidents';

export async function GET(request: NextRequest) {
    const access = await requireEmployee('incidents');
    if (access.response) return access.response;
    const id = request.nextUrl.searchParams.get('id');
    if (id !== null && !uuidPattern.test(id)) return NextResponse.json({ error: 'Invalid incident.' }, { status: 400 });
    const { data, error } = await access.supabase.rpc('get_employee_incidents', { p_incident_id: id });
    if (error) return NextResponse.json({ error: incidentAccessError }, { status: error.code === '42501' ? 403 : 503 });
    if (id && !data?.length) return NextResponse.json({ error: 'Incident not found or no longer assigned to you.' }, { status: 404 });
    return NextResponse.json({ incidents: data }, { headers: { 'Cache-Control': 'private, no-store' } });
}
