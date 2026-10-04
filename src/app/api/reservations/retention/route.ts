import { NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth/staff';

export async function GET() {
    const access = await requireStaff();
    if (access.response) return access.response;
    const [preview, policy] = await Promise.all([
        access.supabase.rpc('preview_booking_retention'),
        access.supabase.from('data_retention_policies').select('*').eq('module', 'facility_reservations').single(),
    ]);
    if (preview.error || policy.error) return NextResponse.json({ error: 'Booking retention is unavailable. Apply the booking retention migration.' }, { status: 503 });
    return NextResponse.json({ policy: policy.data, preview: preview.data });
}

export async function PATCH(request: Request) {
    const access = await requireStaff();
    if (access.response) return access.response;
    let body;
    try { body = await request.json(); }
    catch { return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 }); }
    if (!body || typeof body.id !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(body.id)
        || !['retention_hold', 'financial_settled'].includes(body.field) || typeof body.value !== 'boolean') {
        return NextResponse.json({ error: 'Provide a booking ID, retention field, and boolean value.' }, { status: 400 });
    }
    const { data, error } = await access.supabase.rpc('set_booking_retention_review', {
        p_id: body.id, p_field: body.field, p_value: body.value,
    });
    if (error) return NextResponse.json({ error: 'Could not save booking retention review. Refresh the booking and verify its status.' }, { status: 409 });
    return NextResponse.json(data);
}
