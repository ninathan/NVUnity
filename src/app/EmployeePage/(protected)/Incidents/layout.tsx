import { redirect } from 'next/navigation';
import { requireEmployee } from '@/lib/auth/employee';
import { employeeHome, employeePortalAccess } from '@/lib/employeePortal';

export default async function IncidentsLayout({ children }: { children: React.ReactNode }) {
    const access = await requireEmployee();
    if (access.response) redirect('/EmployeePage/Login');
    if (!employeePortalAccess(access.profile.specializations).incidents) redirect(employeeHome(access.profile.specializations));
    return children;
}
