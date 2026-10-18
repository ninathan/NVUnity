import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';

// Service-role queries bypass RLS; guard every report/form/PDF entry point.
export async function checkIncidentArchiveAccess(supabase: SupabaseClient, id: string, role: string) {
    const { data, error } = await supabase.from('incident_reports').select('id, archived_at').eq('id', id).maybeSingle();
    if (error) return NextResponse.json({ error: 'Unable to check incident access.' }, { status: 503 });
    if (!data) return NextResponse.json({ error: 'Incident not found.' }, { status: 404 });
    if (data.archived_at && !['Admin', 'Super Admin'].includes(role)) {
        return NextResponse.json({ error: 'Archived incidents require admin access.' }, { status: 403 });
    }
    return null;
}
