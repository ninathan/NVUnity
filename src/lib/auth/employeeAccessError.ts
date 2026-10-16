export function employeeAccessError(code?: string) {
    return ['PGRST202', '42883', '42P01'].includes(code || '')
        ? 'Employee login setup is incomplete. Ask your administrator to apply the Phase 4 employee access migration (20261017_employee_access.sql) in Supabase.'
        : 'Employee access is temporarily unavailable. Please contact your administrator.';
}
