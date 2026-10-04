import { NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth/staff';

export async function GET() {
    const auth = await requireStaff();
    if (auth.response) return auth.response;
    const [preview, policy] = await Promise.all([
        auth.supabase.rpc('preview_service_request_retention'),
        auth.supabase.from('data_retention_policies').select('*').eq('module', 'service_requests').single(),
    ]);
    if (preview.error || policy.error) {
        return NextResponse.json({ error: 'Retention is unavailable. Apply the service-request retention migration.' }, { status: 503 });
    }
    return NextResponse.json({ policy: policy.data, preview: preview.data });
}

export async function PATCH(req: Request) {
    const auth = await requireStaff();
    if (auth.response) return auth.response;
    let body;
    try { body = await req.json(); }
    catch { return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 }); }
    if (!body || typeof body.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.id)
        || !['public', 'nv_admin'].includes(body.source) || typeof body.retention_hold !== 'boolean') {
        return NextResponse.json({ error: 'Provide a request ID, source, and retention_hold boolean.' }, { status: 400 });
    }
    const { data, error } = await auth.supabase.schema(body.source).from('service_requests')
        .update({ retention_hold: body.retention_hold }).eq('id', body.id)
        .select('id, retention_hold, closed_at, retention_expires_at, archived_at').single();
    if (error) return NextResponse.json({ error: 'Could not update retention hold.' }, { status: 400 });
    return NextResponse.json(data);
}
