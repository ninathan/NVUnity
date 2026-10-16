import { redirect } from 'next/navigation';
import { requireEmployee } from '@/lib/auth/employee';
import type { EmployeeRequest } from '@/lib/employeeRequests';
import EmployeeTaskList from '@/components/EmployeeTaskList';

export default async function EmployeeRequests() {
    const access = await requireEmployee();
    if (access.response) redirect('/EmployeePage/Login');
    const { data, error } = await access.supabase.rpc('get_employee_requests');
    const requests = (data || []) as EmployeeRequest[];
    return <><h1 className="text-3xl font-bold">My service requests</h1><p className="mt-2 text-sm text-slate-500">Track your assignments, updates awaiting verification, and completed work. Times are in Asia/Manila.</p>
        {error ? <p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-700">Unable to load requests. Refresh the page or contact your administrator.</p>
            : <EmployeeTaskList requests={requests} />}
    </>;
}
