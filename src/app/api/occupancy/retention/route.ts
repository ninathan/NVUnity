import { NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth/staff';

export async function GET() {
    const access = await requireStaff();
    if (access.response) return access.response;
    const [policy, preview] = await Promise.all([
        access.supabase.from('data_retention_policies').select('*').eq('module', 'occupancy_events').single(),
        access.supabase.rpc('preview_sensor_event_retention'),
    ]);
    if (policy.error || preview.error) return NextResponse.json({ error: 'Facility usage retention is unavailable. Apply the sensor-event retention migrations.' }, { status: 503 });
    return NextResponse.json({ policy: policy.data, preview: preview.data });
}
