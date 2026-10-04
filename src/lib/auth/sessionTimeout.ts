import type { SupabaseClient } from '@supabase/supabase-js';

export async function checkStaffSession(client: SupabaseClient, activity = false) {
    const { data, error } = await client.rpc('check_staff_session', { p_activity: activity });
    if (error) return { status: 503, error: 'Session verification unavailable. Check the staff session timeout migration.' };
    if (!data?.valid) return { status: 401, error: 'Your session has expired. Please sign in again.' };
    return { status: 200, expires_at: data.expires_at as string, timeout_minutes: data.timeout_minutes as number };
}
