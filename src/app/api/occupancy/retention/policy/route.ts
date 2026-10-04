import { NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth/staff';

export async function PATCH(request: Request) {
    const access = await requireStaff();
    if (access.response) return access.response;
    let body;
    try { body = await request.json(); }
    catch { return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 }); }
    const years = body?.retention_years;
    if (!Number.isInteger(years) || years < 1 || years > 10) {
        return NextResponse.json({ error: 'Enter a whole number from 1 to 10 years.' }, { status: 400 });
    }
    const { data, error } = await access.supabase.rpc('set_sensor_event_retention_years', { p_years: years });
    if (error) return NextResponse.json({ error: 'Could not save facility usage retention. Apply the sensor-event retention settings migration.' }, { status: 503 });
    return NextResponse.json({ policy: data });
}
