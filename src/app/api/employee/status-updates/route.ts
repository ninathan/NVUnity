import { withEvidence } from '@/lib/workEvidence';
import type { StatusUpdate } from '@/lib/employeeStatusUpdates';
import { NextRequest, NextResponse } from 'next/server';
import { requireEmployee } from '@/lib/auth/employee';
import { uuidPattern } from '@/lib/employees';
import { parseEmployeeStatusUpdate } from '@/lib/employeeStatusUpdates';
import { statusUpdateError } from '@/lib/statusUpdateResponse';
export async function GET(request: NextRequest) {
    const access = await requireEmployee('requests');
    if (access.response) return access.response;
    const id = request.nextUrl.searchParams.get('request_id'), source = request.nextUrl.searchParams.get('source');
    if (!id || !uuidPattern.test(id) || !source || !['public', 'nv_admin'].includes(source)) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
    const updates: StatusUpdate[] = [];
    for (let offset = 0; ; offset += 100) {
        const { data, error } = await access.supabase.from('employee_request_updates').select('*').eq('employee_id', access.profile.id)
            .eq('request_id', id).eq('request_source', source).order('submitted_at', { ascending: false }).order('id').range(offset, offset + 99);
        if (error) return statusUpdateError(error);
        updates.push(...(data || [])); if (!data || data.length < 100) break;
    }
    const { data: work, error: workError } = await access.supabase.rpc('get_employee_work', { p_request_id: id, p_source: source });
    if (workError) return statusUpdateError(workError);
    return NextResponse.json({ work, updates: await withEvidence(access.supabase, updates) }, { headers: { 'Cache-Control': 'private, no-store' } });
}
export async function POST(request: NextRequest) {
    const access = await requireEmployee('requests');
    if (access.response) return access.response;
    let payload;
    try { payload = parseEmployeeStatusUpdate(await request.json()); }
    catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Invalid update.' }, { status: 400 }); }
    const { data, error } = await access.supabase.rpc('record_employee_work', payload);
    if (error) return statusUpdateError(error);
    return NextResponse.json({ id: data }, { status: 201 });
}
