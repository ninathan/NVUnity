import { NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth/staff';
import type { WorkingHours } from '@/lib/employees';

type Responder = {
    id: string; employee_number: number; full_name: string; work_email: string; work_phone: string; employment_status: string;
    employee_specialization_links: { employee_specializations: { name: string } }[];
    employee_working_hours: WorkingHours[];
};

// Dispatch directory: no Auth details, private HR notes, or account-management access.
export async function GET() {
    const access = await requireStaff(['Admin', 'Security']);
    if (access.response) return access.response;
    const employees: Responder[] = [];
    for (let offset = 0; ; offset += 500) {
        const { data, error } = await access.supabase.from('employees').select(`id,employee_number,full_name,work_email,work_phone,employment_status,
            employee_specialization_links(employee_specializations(name)),
            employee_working_hours(iso_weekday,start_time,end_time)`)
            .order('id').range(offset, offset + 499);
        if (error) return NextResponse.json({ error: 'Unable to load the responder directory.' }, { status: 503 });
        employees.push(...(data || []) as unknown as Responder[]);
        if (!data || data.length < 500) break;
    }
    const responders = employees.filter(e => e.employee_specialization_links.some(s => s.employee_specializations?.name?.trim().toLowerCase() === 'incident responder'));
    const availability = new Map();
    for (let offset = 0; offset < responders.length; offset += 200) {
        const { data, error } = await access.supabase.from('employee_availability').select('employee_id,availability,active_assignments')
            .in('employee_id', responders.slice(offset, offset + 200).map(e => e.id));
        if (error) return NextResponse.json({ error: 'Unable to load responder availability.' }, { status: 503 });
        for (const row of data || []) availability.set(row.employee_id, row);
    }
    return NextResponse.json({ employees: responders.map(({ employee_specialization_links, employee_working_hours, ...employee }) => ({
        ...employee,
        specializations: employee_specialization_links.map(s => s.employee_specializations.name),
        working_hours: employee_working_hours,
        availability: availability.get(employee.id)?.availability || 'Unavailable',
        active_assignments: Number(availability.get(employee.id)?.active_assignments || 0),
    })) }, { headers: { 'Cache-Control': 'private, no-store' } });
}
