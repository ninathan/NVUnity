import { NextRequest, NextResponse } from 'next/server';
import { requireEmployee } from '@/lib/auth/employee';
import { uuidPattern } from '@/lib/employees';

export async function GET(request: NextRequest) {
    const access = await requireEmployee('requests');
    if (access.response) return access.response;
    const id = request.nextUrl.searchParams.get('id');
    const source = request.nextUrl.searchParams.get('source');
    if ((id && (!uuidPattern.test(id) || !source)) || (source && !['public', 'nv_admin'].includes(source))) {
        return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
    }
    const { data, error } = await access.supabase.rpc('get_employee_requests', { p_request_id: id, p_source: source });
    if (error) return NextResponse.json({ error: 'Unable to access assigned requests.' }, { status: error.code === '42501' ? 403 : 503 });
    if (id && !data?.length) return NextResponse.json({ error: 'Request not found or no longer assigned to you.' }, { status: 404 });
    return NextResponse.json({ requests: data }, { headers: { 'Cache-Control': 'private, no-store' } });
}
