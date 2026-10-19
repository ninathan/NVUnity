import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth/staff';
import { parseEmployeeInput, uuidPattern, type EmployeeInput } from '@/lib/employees';

type RawEmployee = Omit<EmployeeInput, 'notes' | 'specializations' | 'working_hours' | 'unavailable_periods'> & {
    id: string; employee_number: number; created_at: string; updated_at: string;
    employee_admin_notes: { notes: string } | null;
    employee_specialization_links: { employee_specializations: { name: string } }[];
    employee_working_hours: EmployeeInput['working_hours'];
    employee_unavailable_periods: EmployeeInput['unavailable_periods'];
};
function failure(error: { code?: string; message: string }) {
    const missing = ['42P01', 'PGRST202', 'PGRST205'].includes(error.code || '');
    return NextResponse.json({ error: missing ? 'Employee management is not set up yet. Apply the employee database migrations first.'
        : error.code === '23505' ? 'This Auth account is already linked to an employee.'
        : error.message }, { status: missing ? 503 : error.code === '40001' ? 409 : error.code === 'P0002' ? 404 : 400 });
}

export async function GET(request: NextRequest) {
    const staff = await requireStaff();
    if (staff.response) return staff.response;
    const id = request.nextUrl.searchParams.get('id');
    if (id && !uuidPattern.test(id)) return NextResponse.json({ error: 'Invalid employee ID.' }, { status: 400 });
    const employees: RawEmployee[] = [];
    // Page through the REST row limit so larger rosters are not silently truncated.
    for (let offset = 0; ; offset += 500) {
        let query = staff.supabase.from('employees').select(`*, employee_admin_notes(notes),
            employee_specialization_links(employee_specializations(name)),
            employee_working_hours(iso_weekday,start_time,end_time), employee_unavailable_periods(starts_at,ends_at)`)
            .order('created_at', { ascending: false }).order('id').range(offset, offset + 499);
        if (id) query = query.eq('id', id);
        const { data, error } = await query;
        if (error) return failure(error);
        employees.push(...(data || []) as unknown as RawEmployee[]);
        if (!data || data.length < 500) break;
    }
    if (id && !employees.length) return NextResponse.json({ error: 'Employee not found.' }, { status: 404 });
    let loginEmail: string | null = null;
    if (id && employees[0]?.auth_user_id) {
        const { data: authData, error: authError } = await staff.supabase.auth.admin.getUserById(employees[0].auth_user_id);
        if (authError) return failure({ message: 'Unable to load the linked login account. Please retry.' });
        loginEmail = authData.user?.email || null;
    }
    const availability = new Map<string, { availability: string; active_assignments: number }>();
    for (let offset = 0; offset < employees.length; offset += 200) {
        const { data, error } = await staff.supabase.from('employee_availability').select('*')
            .in('employee_id', employees.slice(offset, offset + 200).map(e => e.id));
        if (error) return failure(error);
        for (const row of data || []) availability.set(row.employee_id, row);
    }
    const specializations: { name: string }[] = [];
    for (let offset = 0; ; offset += 500) {
        const { data, error } = await staff.supabase.from('employee_specializations').select('name').order('name').range(offset, offset + 499);
        if (error) return failure(error);
        specializations.push(...(data || []));
        if (!data || data.length < 500) break;
    }
    const result = employees.map(({ employee_admin_notes, employee_specialization_links, employee_working_hours,
        employee_unavailable_periods, ...employee }) => ({ ...employee,
        ...(id ? { auth_login_email: loginEmail } : {}),
        notes: employee_admin_notes?.notes || '', specializations: employee_specialization_links.map(s => s.employee_specializations.name),
        working_hours: employee_working_hours, unavailable_periods: employee_unavailable_periods,
        availability: availability.get(employee.id)?.availability || 'Unavailable',
        active_assignments: Number(availability.get(employee.id)?.active_assignments || 0) }));
    const assignments: unknown[] = [];
    if (id) {
        for (let offset = 0; ; offset += 500) {
            const { data, error } = await staff.supabase.from('service_request_assignments')
                .select('id,service_request_id,admin_service_request_id,assigned_at,ended_at,end_reason,scheduled_start,scheduled_end,service_requests:service_requests!service_request_assignments_service_request_id_fkey(request_code,category,status)')
                .eq('employee_id', id).order('assigned_at', { ascending: false }).order('id').range(offset, offset + 499);
            if (error) return failure(error);
            assignments.push(...(data || []));
            if (!data || data.length < 500) break;
        }
    }
    return NextResponse.json({ employees: result, specializations: specializations.map(s => s.name), assignments },
        { headers: { 'Cache-Control': 'private, no-store' } });
}

async function save(request: NextRequest, editing: boolean) {
    const staff = await requireStaff();
    if (staff.response) return staff.response;
    let body: Record<string, unknown>;
    let employee: EmployeeInput;
    try {
        body = await request.json();
        employee = parseEmployeeInput(body);
    } catch (error) {
        return NextResponse.json({ error: error instanceof Error ? error.message : 'Invalid employee details.' }, { status: 400 });
    }
    const id = body.id;
    if (editing && (typeof id !== 'string' || !uuidPattern.test(id)
        || typeof body.updated_at !== 'string' || !Number.isFinite(Date.parse(body.updated_at)))) {
        return NextResponse.json({ error: 'Reload the employee before editing.' }, { status: 400 });
    }
    if (editing) {
        const { data, error } = await staff.supabase.from('employees').select('auth_user_id').eq('id', id).single();
        if (error || !data) return NextResponse.json({ error: 'Employee not found.' }, { status: 404 });
        employee.auth_user_id = data.auth_user_id;
    }
    let createdAuthId: string | null = null;
    if (!editing && employee.employee_type === 'In-House Employee' && !employee.auth_user_id) {
        if (typeof body.password !== 'string' || body.password.length < 8 || body.password.length > 128) {
            return NextResponse.json({ error: 'A new employee account needs a password of 8–128 characters, or an existing Auth user ID.' }, { status: 400 });
        }
        // Check migration availability before creating any account.
        const { error: schemaError } = await staff.supabase.from('employees').select('id').limit(0);
        if (schemaError) return failure(schemaError);
        const { data, error } = await staff.supabase.auth.admin.createUser({ email: employee.work_email,
            password: body.password, email_confirm: true, user_metadata: { full_name: employee.full_name } });
        if (error || !data.user) return failure({ message: error?.message || 'Unable to create the employee login.' });
        createdAuthId = data.user.id;
        employee.auth_user_id = createdAuthId;
    } else if (!editing && employee.auth_user_id) {
        const { data, error } = await staff.supabase.auth.admin.getUserById(employee.auth_user_id);
        if (error || !data.user) return NextResponse.json({ error: 'The selected Auth account could not be found.' }, { status: 400 });
        const { data: linkedStaff, error: staffError } = await staff.supabase.from('admin_users').select('role').eq('auth_user_id', employee.auth_user_id);
        if (staffError) return failure(staffError);
        if (linkedStaff?.some(s => ['Admin', 'Super Admin', 'Security'].includes(s.role))) return NextResponse.json({ error: 'Use an employee account without Admin or Security access.' }, { status: 400 });
    }
    if (employee.employee_type === 'In-House Employee' && !employee.auth_user_id) {
        return NextResponse.json({ error: 'In-house employees require a linked Auth account.' }, { status: 400 });
    }
    const { data, error } = await staff.supabase.rpc('save_employee', {
        p_employee: employee, p_id: editing ? id : null, p_expected_updated_at: editing ? body.updated_at : null,
    });
    if (error) {
        if (createdAuthId) {
            // FK protection prevents deletion if the transaction committed but its response was lost.
            const { error: cleanupError } = await staff.supabase.auth.admin.deleteUser(createdAuthId);
            if (cleanupError) return NextResponse.json({ error: 'The save could not be confirmed. Reload the employee list before retrying; the new Auth account was retained.' }, { status: 503 });
        }
        return failure(error);
    }
    return NextResponse.json({ id: data }, { status: editing ? 200 : 201 });
}
export async function POST(request: NextRequest) { return save(request, false); }
export async function PATCH(request: NextRequest) { return save(request, true); }
