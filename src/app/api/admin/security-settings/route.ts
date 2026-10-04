import { NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth/staff';

export async function GET() {
    const access = await requireStaff();
    if (access.response) return access.response;
    const { data, error } = await access.supabase.from('staff_security_settings')
        .select('session_timeout_minutes').eq('id', true).single();
    if (error) return NextResponse.json({ error: 'Security settings unavailable. Apply the staff session timeout migration.' }, { status: 503 });
    return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PATCH(request: Request) {
    const access = await requireStaff();
    if (access.response) return access.response;
    let body;
    try { body = await request.json(); }
    catch { return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 }); }
    if (![15, 30, 60].includes(body?.session_timeout_minutes)) {
        return NextResponse.json({ error: 'Choose 15, 30, or 60 minutes.' }, { status: 400 });
    }
    const { data, error } = await access.supabase.from('staff_security_settings')
        .update({ session_timeout_minutes: body.session_timeout_minutes }).eq('id', true)
        .select('session_timeout_minutes').single();
    if (error) return NextResponse.json({ error: 'Could not save session timeout.' }, { status: 503 });
    return NextResponse.json(data);
}
