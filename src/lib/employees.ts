export const employeeTypes = ['In-House Employee', 'External Contractor'] as const;
export const employmentStatuses = ['Active', 'Inactive', 'On Leave'] as const;
export const availabilityOptions = ['Available', 'Busy', 'Off Duty', 'Unavailable'] as const;
export const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type WorkingHours = { iso_weekday: number; start_time: string; end_time: string };
export type LeavePeriod = { starts_at: string; ends_at: string };
export type EmployeeInput = {
    full_name: string; employee_type: typeof employeeTypes[number];
    employment_status: typeof employmentStatuses[number]; work_phone: string; work_email: string;
    alternative_work_phone: string | null; company_name: string | null; company_contact: string | null;
    description: string | null; notes: string; availability_override: string | null;
    auth_user_id: string | null; specializations: string[]; working_hours: WorkingHours[];
    unavailable_periods: LeavePeriod[];
};
export type Employee = EmployeeInput & {
    auth_login_email?: string | null;
    id: string; employee_number: number; created_at: string; updated_at: string;
    availability: string; active_assignments: number;
};
export type Assignment = {
    id: string; service_request_id: string | null; admin_service_request_id: string | null;
    assigned_at: string; ended_at: string | null; end_reason: string | null;
    scheduled_start: string | null; scheduled_end: string | null;
    service_requests: { request_code: string; category: string; status: string } | null;
};

export function parseEmployeeInput(value: unknown): EmployeeInput {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Employee details are required.');
    const body = value as Record<string, unknown>;
    const string = (key: string, max: number, required = false) => {
        const v = body[key];
        if (v !== undefined && v !== null && typeof v !== 'string') throw new Error(`Invalid ${key.replaceAll('_', ' ')}.`);
        const result = typeof v === 'string' ? v.trim() : '';
        if ((required && !result) || result.length > max) throw new Error(`Check ${key.replaceAll('_', ' ')} (maximum ${max} characters).`);
        return result;
    };
    const full_name = string('full_name', 160, true);
    const employee_type = string('employee_type', 30) as EmployeeInput['employee_type'];
    const employment_status = string('employment_status', 20) as EmployeeInput['employment_status'];
    if (!employeeTypes.includes(employee_type) || !employmentStatuses.includes(employment_status)) throw new Error('Select a valid employee type and status.');
    const work_email = string('work_email', 254, true).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(work_email)) throw new Error('Enter a valid work email.');
    const work_phone = string('work_phone', 30, true);
    const alternative_work_phone = string('alternative_work_phone', 30) || null;
    if (![work_phone, alternative_work_phone].every(v => v === null || /^[+0-9() .-]{7,30}$/.test(v))) throw new Error('Enter a valid work contact number (7–30 characters).');
    const auth_user_id = string('auth_user_id', 36) || null;
    if (auth_user_id && !uuidPattern.test(auth_user_id)) throw new Error('Enter a valid Auth user ID.');
    const availability_override = string('availability_override', 20) || null;
    if (availability_override && !['Busy', 'Off Duty', 'Unavailable'].includes(availability_override)) throw new Error('Invalid availability override.');
    if (!Array.isArray(body.specializations) || body.specializations.length < 1 || body.specializations.length > 20
        || body.specializations.some(s => typeof s !== 'string' || !s.trim() || s.trim().length > 120)) throw new Error('Choose 1–20 specializations.');
    const specializations = Array.from(new Map((body.specializations as string[]).map(s => [s.trim().toLowerCase(), s.trim()])).values());
    if (!Array.isArray(body.working_hours) || body.working_hours.length > 7) throw new Error('Invalid working schedule.');
    const days = new Set<number>();
    const working_hours = body.working_hours.map((v: WorkingHours) => {
        if (!v || !Number.isInteger(v.iso_weekday) || v.iso_weekday < 1 || v.iso_weekday > 7 || days.has(v.iso_weekday)
            || typeof v.start_time !== 'string' || typeof v.end_time !== 'string'
            || !/^([01]\d|2[0-3]):[0-5]\d$/.test(v.start_time) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(v.end_time)
            || v.start_time >= v.end_time) throw new Error('Each working day needs a start time before its end time.');
        days.add(v.iso_weekday);
        return { iso_weekday: v.iso_weekday, start_time: v.start_time, end_time: v.end_time };
    });
    if (!Array.isArray(body.unavailable_periods) || body.unavailable_periods.length > 100) throw new Error('Invalid leave periods.');
    const unavailable_periods = body.unavailable_periods.map((v: LeavePeriod) => {
        if (!v || typeof v.starts_at !== 'string' || typeof v.ends_at !== 'string'
            || !/T.*(Z|[+-]\d\d:\d\d)$/.test(v.starts_at) || !/T.*(Z|[+-]\d\d:\d\d)$/.test(v.ends_at)
            || !Number.isFinite(Date.parse(v.starts_at)) || !Number.isFinite(Date.parse(v.ends_at))
            || Date.parse(v.starts_at) >= Date.parse(v.ends_at)) throw new Error('Each leave period needs valid start and end dates.');
        return { starts_at: new Date(v.starts_at).toISOString(), ends_at: new Date(v.ends_at).toISOString() };
    });
    return { full_name, employee_type, employment_status, work_phone, work_email, alternative_work_phone,
        auth_user_id, availability_override, specializations, working_hours, unavailable_periods,
        company_name: string('company_name', 160) || null, company_contact: string('company_contact', 300) || null,
        description: string('description', 2000) || null, notes: string('notes', 5000) };
}

export function employeeCode(number: number) { return `EMP-${String(number).padStart(5, '0')}`; }
export function scheduleLabel(hours: WorkingHours[]) {
    return [...hours].sort((a, b) => a.iso_weekday - b.iso_weekday)
        .map(h => `${weekdays[h.iso_weekday - 1].slice(0, 3)} ${h.start_time.slice(0, 5)}–${h.end_time.slice(0, 5)}`).join(', ') || 'No working hours configured';
}
