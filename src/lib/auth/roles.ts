/** Roles come from admin_users, never user-editable Auth metadata. */
export function isAdminRole(role: unknown): boolean {
    return role === 'Admin' || role === 'Super Admin';
}

export function allowsStaffRole(role: string, allowedRoles: string[]): boolean {
    return allowedRoles.includes(role) || (role === 'Super Admin' && allowedRoles.includes('Admin'));
}

export function canRevealAnonymousReporter(role: unknown): boolean {
    return role === 'Super Admin';
}
