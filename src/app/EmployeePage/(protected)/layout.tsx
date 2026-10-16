import { redirect } from 'next/navigation';
import { requireEmployee } from '@/lib/auth/employee';
import EmployeeNavigation from '@/components/EmployeeNavigation';

export const dynamic = 'force-dynamic';
export default async function EmployeeLayout({ children }: { children: React.ReactNode }) {
    const access = await requireEmployee();
    if (access.response) redirect('/EmployeePage/Login?reason=access');
    return <div className="min-h-dvh bg-[#F7F9FC] text-[#0B1F3A]"><EmployeeNavigation name={access.profile.full_name} specializations={access.profile.specializations} /><main className="mx-auto max-w-6xl p-5 sm:p-8">{children}</main></div>;
}
