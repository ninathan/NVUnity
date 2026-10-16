export type EmployeeRequest = {
    id: string; source: 'public' | 'nv_admin'; request_code: string; category: string;
    description: string; location: string | null; priority: string; status: string;
    assigned_at: string; scheduled_start: string | null; scheduled_end: string | null;
    work_status?: string; assignment_id?: string; completed_at?: string | null; pending_status?: string | null;
};
export const employeeDate = (value: string) => new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila',
}).format(new Date(value));
