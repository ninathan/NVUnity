import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import type { WorkingHours } from '@/lib/employees';
import { employeeAccessError } from '@/lib/auth/employeeAccessError';
import { employeePortalAccess, type EmployeeSection } from '@/lib/employeePortal';

export type EmployeeProfile = {
    id: string; employee_number: number; full_name: string; employee_type: string;
    work_email: string; work_phone: string; specializations: string[]; working_hours: WorkingHours[];
};
export async function requireEmployee(section?: EmployeeSection) {
    const supabase = await createSupabaseServerClient();
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) return { response: NextResponse.json({ error: 'Please sign in.' }, { status: 401 }) };
    const { data, error: profileError } = await supabase.rpc('get_employee_portal_profile');
    if (profileError) return { response: NextResponse.json({ error: employeeAccessError(profileError.code) }, { status: 503 }) };
    if (!data) return { response: NextResponse.json({ error: 'An active employee account is required. Contact your administrator.' }, { status: 403 }) };
    if (section && !employeePortalAccess(data.specializations || [])[section]) return { response: NextResponse.json({ error: 'This section is not enabled for your employee account.' }, { status: 403 }) };
    return { supabase, userId: user.id, profile: data as EmployeeProfile };
}
