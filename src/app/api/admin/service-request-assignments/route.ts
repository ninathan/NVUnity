import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth/staff';
import { uuidPattern } from '@/lib/employees';
import { parseAssignment } from '@/lib/serviceRequestAssignment';

function failure(error: { code?: string; message: string }) {
    const missing = ['42P01', 'PGRST202', 'PGRST205'].includes(error.code || '');
    return NextResponse.json({ error: missing ? 'Assignment setup is incomplete. Apply the personnel and assignment migrations.' : error.message },
        { status: missing ? 503 : error.code === '40001' ? 409 : error.code === '42501' ? 403 : error.code === 'P0002' ? 404 : 400 });
}
export async function GET(request: NextRequest) {
    const staff = await requireStaff();
    if (staff.response) return staff.response;
    const id = request.nextUrl.searchParams.get('request_id');
    const source = request.nextUrl.searchParams.get('source');
    if (!id || !uuidPattern.test(id) || !source || !['public', 'nv_admin'].includes(source)) return NextResponse.json({ error: 'Invalid service request.' }, { status: 400 });
    const assignments: unknown[] = [];
    for (let offset = 0; ; offset += 500) {
        const { data, error } = await staff.supabase.from('service_request_assignments')
            .select('id,employee_id,assigned_at,ended_at,end_reason,scheduled_start,scheduled_end')
            .eq(source === 'public' ? 'service_request_id' : 'admin_service_request_id', id)
            .order('assigned_at', { ascending: false }).order('id').range(offset, offset + 499);
        if (error) return failure(error);
        assignments.push(...(data || []));
        if (!data || data.length < 500) break;
    }
    return NextResponse.json({ assignments }, { headers: { 'Cache-Control': 'private, no-store' } });
}
export async function POST(request: NextRequest) {
    const staff = await requireStaff();
    if (staff.response) return staff.response;
    let payload;
    try { payload = parseAssignment(await request.json()); }
    catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Invalid assignment.' }, { status: 400 }); }
    const { data, error } = await staff.supabase.rpc('assign_service_request_checked', payload);
    if (error) return failure(error);
    return NextResponse.json({ assignment_id: data });
}
