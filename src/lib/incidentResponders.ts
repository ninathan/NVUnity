import { uuidPattern } from '@/lib/employees';
export const responderSpecialization = 'Incident Responder';
export function isIncidentResponder(employee: { specializations: string[] }) {
    return employee.specializations.some(skill => skill.trim().toLowerCase() === responderSpecialization.toLowerCase());
}
export type IncidentAssignment = {
    id: string; employee_id: string; assigned_at: string; ended_at: string | null;
    assignment_note: string | null; end_reason: string | null;
};
export function parseIncidentAssignment(value: unknown) {
    if (!value || typeof value !== 'object') throw new Error('Invalid assignment.');
    const b = value as Record<string, unknown>;
    if (typeof b.incident_id !== 'string' || !uuidPattern.test(b.incident_id)) throw new Error('Invalid incident.');
    for (const key of ['employee_id', 'expected_assignment_id']) {
        if (b[key] !== null && (typeof b[key] !== 'string' || !uuidPattern.test(b[key] as string))) throw new Error('Refresh and select a valid responder.');
    }
    if (typeof b.note !== 'string' || b.note.trim().length > 2000) throw new Error('Note must be at most 2,000 characters.');
    return { p_incident_id: b.incident_id, p_employee_id: b.employee_id, p_expected_assignment_id: b.expected_assignment_id, p_note: b.note.trim() || null };
}
