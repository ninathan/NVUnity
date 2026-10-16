import { redirect } from 'next/navigation';
import { requireEmployee } from '@/lib/auth/employee';
import { employeeCode, scheduleLabel } from '@/lib/employees';

export default async function EmployeeProfilePage() {
    const access = await requireEmployee();
    if (access.response) redirect('/EmployeePage/Login');
    const e = access.profile;
    return <><h1 className="text-3xl font-bold">My profile</h1><div className="mt-6 max-w-2xl rounded-xl border border-slate-200 bg-white p-6"><h2 className="text-xl font-semibold">{e.full_name}</h2><p className="mt-1 text-sm text-slate-500">{employeeCode(e.employee_number)} · {e.employee_type}</p><dl className="mt-6 space-y-4 text-sm">{[['Work email', e.work_email], ['Work phone', e.work_phone], ['Specializations', e.specializations.join(', ') || 'Not configured'], ['Working hours (Asia/Manila)', scheduleLabel(e.working_hours)]].map(([label, value]) => <div key={label}><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1">{value}</dd></div>)}</dl><p className="mt-6 text-xs text-slate-500">Contact your administrator to update your profile or schedule.</p></div></>;
}
