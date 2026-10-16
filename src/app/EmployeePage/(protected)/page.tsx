import { redirect } from 'next/navigation';
import { requireEmployee } from '@/lib/auth/employee';
import { employeeHome } from '@/lib/employeePortal';
export default async function EmployeeHome() {
    const access = await requireEmployee();
    if (access.response) redirect('/EmployeePage/Login');
    redirect(employeeHome(access.profile.specializations));
}
