import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth/staff';
import { uuidPattern } from '@/lib/employees';

function failure(error: { code?: string; message: string }) {
    const missing = ['42703', '42P01', 'PGRST202', 'PGRST205'].includes(error.code || '');
    return NextResponse.json({ error: missing ? 'Apply the resident vehicle registration and verification migrations first.' : error.message },
        { status: missing ? 503 : error.code === '42501' ? 403 : error.code === '40001' ? 409 : error.code === 'P0002' ? 404 : 400 });
}
export async function GET(request: NextRequest) {
    const access = await requireStaff();
    if (access.response) return access.response;
    const owner = request.nextUrl.searchParams.get('resident_user_id');
    if (!owner || !uuidPattern.test(owner)) return NextResponse.json({ error: 'Invalid resident account.' }, { status: 400 });
    const vehicles = [];
    for (let offset = 0; ; offset += 100) {
        const { data, error } = await access.supabase.from('vehicle_plate_registry')
            .select('id,resident_user_id,plate_number,full_name,unit_number,created_at,updated_at,verification_status,review_note,reviewed_at,or_document_path,cr_document_path')
            .eq('resident_user_id', owner).order('created_at', { ascending: false }).order('id').range(offset, offset + 99);
        if (error) return failure(error);
        vehicles.push(...(data || []));
        if (!data || data.length < 100) break;
    }
    const paths = [...new Set(vehicles.flatMap(v => [v.or_document_path, v.cr_document_path])
        .filter((path): path is string => typeof path === 'string' && path.startsWith(`${owner}/`)))];
    const urls = new Map<string, string>();
    for (let offset = 0; offset < paths.length; offset += 100) {
        const batch = paths.slice(offset, offset + 100);
        const { data } = await access.supabase.storage.from('vehicle-registration-documents').createSignedUrls(batch, 300);
        for (const row of data || []) if (row.path && row.signedUrl && !row.error) urls.set(row.path, row.signedUrl);
    }
    return NextResponse.json({ vehicles: vehicles.map(({ or_document_path, cr_document_path, ...vehicle }) => ({ ...vehicle,
        or_url: urls.get(or_document_path) || null, cr_url: urls.get(cr_document_path) || null })) },
    { headers: { 'Cache-Control': 'private, no-store' } });
}
export async function PATCH(request: NextRequest) {
    const access = await requireStaff();
    if (access.response) return access.response;
    let body;
    try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid review.' }, { status: 400 }); }
    if (!body || typeof body.id !== 'string' || !uuidPattern.test(body.id)
        || typeof body.resident_user_id !== 'string' || !uuidPattern.test(body.resident_user_id)
        || typeof body.approve !== 'boolean' || typeof body.updated_at !== 'string' || !Number.isFinite(Date.parse(body.updated_at))
        || typeof body.note !== 'string' || body.note.length > 2000 || (!body.approve && !body.note.trim())) {
        return NextResponse.json({ error: 'Reload the registration and provide a reason when rejecting (up to 2000 characters).' }, { status: 400 });
    }
    const { data: vehicle, error: lookupError } = await access.supabase.from('vehicle_plate_registry').select('id')
        .eq('id', body.id).eq('resident_user_id', body.resident_user_id).maybeSingle();
    if (lookupError) return failure(lookupError);
    if (!vehicle) return NextResponse.json({ error: 'Registration not found for this resident.' }, { status: 404 });
    const { error } = await access.supabase.rpc('review_resident_vehicle', {
        p_id: body.id, p_approve: body.approve, p_expected_updated_at: body.updated_at, p_note: body.note.trim() || null,
    });
    if (error) return failure(error);
    return NextResponse.json({ success: true });
}
