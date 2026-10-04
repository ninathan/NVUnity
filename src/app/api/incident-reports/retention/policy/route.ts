import { NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth/staff';

export async function PATCH(req: Request) {
    const auth = await requireStaff();
    if (auth.response) return auth.response;
    let body;
    try { body = await req.json(); }
    catch { return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 }); }
    const years = body?.retention_years;
    if (!Number.isInteger(years) || years < 1 || years > 10) {
        return NextResponse.json({ error: 'Enter a whole number from 1 to 10 years.' }, { status: 400 });
    }
    const { data, error } = await auth.supabase.rpc('set_incident_report_retention_years', { p_years: years });
    if (error) return NextResponse.json({ error: 'Could not save retention duration. Check that the retention settings migration is installed.' }, { status: 503 });
    return NextResponse.json({ policy: data });
}

