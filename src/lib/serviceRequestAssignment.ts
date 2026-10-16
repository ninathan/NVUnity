import { uuidPattern } from '@/lib/employees';

export type RequestAssignment = {
    id: string; employee_id: string; assigned_at: string; ended_at: string | null;
    end_reason: string | null; scheduled_start: string | null; scheduled_end: string | null;
};
export function matchesSpecialization(skills: string[], category: string) {
    return skills.some(skill => skill.trim().toLowerCase() === category.trim().toLowerCase());
}
export function parseAssignment(value: unknown) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid assignment details.');
    const b = value as Record<string, unknown>;
    if (typeof b.request_id !== 'string' || !uuidPattern.test(b.request_id)
        || !['public', 'nv_admin'].includes(String(b.source))) throw new Error('Invalid service request.');
    for (const key of ['employee_id', 'expected_assignment_id']) {
        if (b[key] !== null && (typeof b[key] !== 'string' || !uuidPattern.test(b[key] as string))) throw new Error('Invalid assignment selection. Reload the request.');
    }
    if (b.reason != null && (typeof b.reason !== 'string' || b.reason.length > 1000)) throw new Error('Reason must be at most 1,000 characters.');
    const start = b.scheduled_start ?? null, end = b.scheduled_end ?? null;
    if (start !== null || end !== null) {
        if (typeof start !== 'string' || typeof end !== 'string' || !/T.*(Z|[+-]\d\d:\d\d)$/.test(start)
            || !/T.*(Z|[+-]\d\d:\d\d)$/.test(end) || !Number.isFinite(Date.parse(start))
            || !Number.isFinite(Date.parse(end)) || Date.parse(start) >= Date.parse(end)) throw new Error('Enter a valid start and end time.');
    }
    if (b.employee_id === null && (start !== null || end !== null)) throw new Error('Unassignment cannot include a schedule.');
    return { p_request_id: b.request_id, p_source: b.source as 'public' | 'nv_admin', p_employee_id: b.employee_id as string | null,
        p_expected_assignment_id: b.expected_assignment_id as string | null, p_reason: typeof b.reason === 'string' ? b.reason.trim() || null : null,
        p_scheduled_start: start, p_scheduled_end: end };
}
