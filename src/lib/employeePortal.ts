export type EmployeeSection = 'requests' | 'incidents';

export function employeePortalAccess(specializations: string[]) {
    const skills = specializations.map(skill => skill.trim().toLowerCase()).filter(Boolean);
    return {
        requests: skills.some(skill => skill !== 'incident responder'),
        incidents: skills.includes('incident responder'),
    };
}

export function employeeHome(specializations: string[]) {
    const access = employeePortalAccess(specializations);
    return access.requests ? '/EmployeePage/Requests' : access.incidents ? '/EmployeePage/Incidents' : '/EmployeePage/Profile';
}
