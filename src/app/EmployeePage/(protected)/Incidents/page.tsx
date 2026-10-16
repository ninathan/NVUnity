import { redirect } from 'next/navigation';
import { requireEmployee } from '@/lib/auth/employee';
import EmployeeIncidentList from '@/components/EmployeeIncidentList';
import { incidentAccessError, type EmployeeIncident } from '@/lib/employeeIncidents';

export default async function EmployeeIncidents() {
    const access = await requireEmployee();
    if (access.response) redirect('/EmployeePage/Login');
    const { data, error } = await access.supabase.rpc('get_employee_incidents');
    return <><h1 className="text-3xl font-bold">My incidents</h1><p className="mt-2 text-sm text-slate-500">Incident reports assigned to you, instructions from Admin, and your completed incidents.</p>
        {error ? <p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-700">{incidentAccessError}</p> : <EmployeeIncidentList incidents={(data || []) as EmployeeIncident[]} />}
    </>;
}
