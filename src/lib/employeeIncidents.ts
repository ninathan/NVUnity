export type EmployeeIncident = {
    related_reports?: Pick<EmployeeIncident, 'id' | 'incident_code' | 'incident_type' | 'description' | 'location' | 'occurred_at' | 'photos'>[];
    photos?: string[]; work_status?: string; id: string; assignment_id: string; incident_code: string | null; incident_type: string | null;
    description: string | null; location: string | null; occurred_at: string | null;
    status: string; assigned_at: string; assignment_note: string | null; closed_at: string | null;
};
export const incidentAccessError = 'Unable to load assigned incidents. Ask your administrator to apply the employee incident access migration, then refresh.';
