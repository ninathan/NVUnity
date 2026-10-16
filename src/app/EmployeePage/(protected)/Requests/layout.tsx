import { redirect } from 'next/navigation';
import { requireEmployee } from '@/lib/auth/employee';
import { employeeHome, employeePortalAccess } from '@/lib/employeePortal';

export default async function RequestsLayout({ children }: { children: React.ReactNode }) {
    const access = await requireEmployee();
    if (access.response) redirect('/EmployeePage/Login');
    if (!employeePortalAccess(access.profile.specializations).requests) redirect(employeeHome(access.profile.specializations));
    return children;
}
