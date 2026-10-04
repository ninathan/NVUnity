import { NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth/staff';

export async function GET() {
    const access = await requireStaff();
    if (access.response) return access.response;
    const [policy, preview] = await Promise.all([
        access.supabase.from('data_retention_policies').select('*').eq('module', 'plate_logs').single(),
        access.supabase.rpc('preview_vehicle_retention'),
    ]);
    if (policy.error || preview.error) return NextResponse.json({ error: 'Vehicle retention is unavailable. Apply the vehicle retention migration.' }, { status: 503 });
    return NextResponse.json({ policy: policy.data, preview: preview.data });
}

export async function PATCH(request: Request) {
    const access = await requireStaff();
    if (access.response) return access.response;
    let body;
    try { body = await request.json(); }
    catch { return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 }); }
    // Existing deployments may use either numeric or UUID log IDs.
    if (!body || typeof body.id !== 'string' || !/^(?:\d{1,20}|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i.test(body.id)
        || typeof body.retention_hold !== 'boolean') {
        return NextResponse.json({ error: 'Provide a log ID and a retention_hold boolean.' }, { status: 400 });
    }
    const { data, error } = await access.supabase.from('plate_logs').update({ retention_hold: body.retention_hold })
        .eq('id', body.id).select('id, retention_hold, retention_expires_at, archived_at').single();
    if (error) return NextResponse.json({ error: 'Could not update the log hold.' }, { status: 400 });
    return NextResponse.json({ ...data, id: String(data.id) });
}
