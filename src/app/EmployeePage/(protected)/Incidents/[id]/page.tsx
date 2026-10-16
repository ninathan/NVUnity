import ResidentIncidentPhotos from '@/components/ResidentIncidentPhotos';
import EmployeeStatusUpdate from '@/components/EmployeeStatusUpdate';
import Link from 'next/link';
import { ArrowLeft, ArrowUpRight, CalendarDays, CheckCircle2, ClipboardList, Clock3, Info, MapPin, UserRound, ShieldCheck } from 'lucide-react';
import { notFound, redirect } from 'next/navigation';
import { requireEmployee } from '@/lib/auth/employee';
import { uuidPattern } from '@/lib/employees';
import { employeeDate } from '@/lib/employeeRequests';
import type { EmployeeIncident } from '@/lib/employeeIncidents';
import { IncidentAutoRefresh } from '@/components/EmployeeIncidentList';

export default async function EmployeeIncidentDetails({ params }: { params: Promise<{ id: string }> }) {
    const access = await requireEmployee();
    if (access.response) redirect('/EmployeePage/Login');
    const { id } = await params;
    if (!uuidPattern.test(id)) notFound();
    const { data, error } = await access.supabase.rpc('get_employee_incidents', { p_incident_id: id });
    if (error) return <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">Unable to load this incident. Please refresh or contact your administrator.</p>;
    const request = (data as EmployeeIncident[])?.[0];
    if (!request) notFound();
    const statusKey = (request.status || '').trim().toLowerCase().replaceAll('-', ' ');
    const statusStyle = statusKey === 'in progress'
        ? 'border-blue-200 bg-blue-50 text-blue-800'
        : statusKey === 'completed'
            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
            : ['cancelled', 'canceled'].includes(statusKey)
                ? 'border-red-200 bg-red-50 text-red-800'
                : 'border-amber-200 bg-amber-50 text-amber-800';
    return <div className="space-y-6 pb-6"><IncidentAutoRefresh />
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-3 text-sm">
            <Link href="/EmployeePage/Incidents" className="inline-flex items-center gap-2 rounded-md font-medium text-slate-500 transition hover:text-teal-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-600">
                <ArrowLeft size={16} aria-hidden="true" /> My incidents
            </Link>
            <span aria-hidden="true" className="text-slate-300">/</span>
            <span className="font-medium text-slate-700">Incident details</span>
        </nav>

        <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="h-1.5 bg-[#00C4A7]" />
            <header className="p-5 sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="flex min-w-0 items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        <ClipboardList size={16} className="shrink-0" aria-hidden="true" />
                        <span className="break-all">{request.incident_code || request.id}</span>
                    </p>
                    <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${statusStyle}`}>
                        <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
                        {request.status || 'Status not provided'}
                    </span>
                </div>
                <div className="mt-5 flex items-start gap-4">
                    <div className="hidden h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-teal-50 text-teal-700 sm:flex"><ShieldCheck size={25} aria-hidden="true" /></div>
                    <div className="min-w-0">
                        <h1 className="break-words text-2xl font-bold tracking-tight text-[#0B1F3A] sm:text-3xl">{request.incident_type || 'Incident report'}</h1>
                        <p className="mt-2 text-sm leading-relaxed text-slate-500">Review the incident details and your response instructions.</p>
                    </div>
                </div>
            </header>
            <dl className="grid divide-y divide-slate-100 border-t border-slate-100 bg-slate-50/60 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                <div className="px-5 py-5 sm:px-8">
                    <dt className="flex items-center gap-2 text-xs font-medium text-slate-500"><MapPin size={15} aria-hidden="true" /> Incident location</dt>
                    <dd className="mt-2 break-words text-sm font-semibold text-slate-800">{request.location || 'Location not provided'}</dd>
                </div>
                <div className="px-5 py-5 sm:px-8">
                    <dt className="flex items-center gap-2 text-xs font-medium text-slate-500"><Clock3 size={15} aria-hidden="true" /> Occurred on</dt>
                    <dd className="mt-2 text-sm font-semibold text-slate-800">{request.occurred_at ? employeeDate(request.occurred_at) : 'Not provided'}</dd>
                </div>
                <div className="px-5 py-5 sm:px-8">
                    <dt className="flex items-center gap-2 text-xs font-medium text-slate-500"><CalendarDays size={15} aria-hidden="true" /> Assigned on</dt>
                    <dd className="mt-2 text-sm font-semibold text-slate-800">{employeeDate(request.assigned_at)}</dd>
                </div>
            </dl>
        </article>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="min-w-0 space-y-6"><section aria-labelledby="incident-description" className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-5 sm:px-7">
                    <span className="rounded-lg bg-slate-100 p-2 text-slate-600"><ClipboardList size={18} aria-hidden="true" /></span>
                    <div><h2 id="incident-description" className="font-semibold text-slate-900">Incident description</h2><p className="mt-0.5 text-xs text-slate-500">Details provided with this incident report</p></div>
                </div>
                <div className="px-5 py-6 sm:px-7 sm:py-8">
                    <p className="whitespace-pre-wrap break-words text-sm leading-7 text-slate-700">{request.description?.trim() || 'No description was provided for this incident.'}</p>
                </div>
            </section>

            <ResidentIncidentPhotos photos={request.photos} />
            {!!request.related_reports?.length && <section className="space-y-4 rounded-2xl border border-teal-200 bg-teal-50/30 p-5 sm:p-7"><h2 className="font-semibold text-slate-900">Related resident reports ({request.related_reports.length})</h2><p className="text-xs leading-5 text-slate-500">Admin confirmed these reports describe the same event. Review all descriptions and photos; submit your work updates on this primary incident.</p>{request.related_reports.map(report => <details key={report.id} className="rounded-xl border border-slate-200 bg-white p-4"><summary className="cursor-pointer text-sm font-semibold">{report.incident_code || 'Related report'} ? {report.incident_type}</summary><p className="mt-3 text-xs text-slate-500">{report.location} ? {report.occurred_at ? employeeDate(report.occurred_at) : 'Time not provided'}</p><p className="my-4 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">{report.description || 'No description provided.'}</p><ResidentIncidentPhotos photos={report.photos} /></details>)}</section>}
            <section aria-labelledby="incident-instructions" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-5 sm:px-7"><span className="rounded-lg bg-teal-50 p-2 text-teal-700"><ShieldCheck size={18} aria-hidden="true" /></span><div><h2 id="incident-instructions" className="font-semibold text-slate-900">Assignment instructions</h2><p className="mt-0.5 text-xs text-slate-500">Guidance from your administrator</p></div></div>
                <div className="px-5 py-6 sm:px-7"><p className="whitespace-pre-wrap break-words text-sm leading-7 text-slate-700">{request.assignment_note?.trim() || 'No additional instructions were provided. Contact your administrator for guidance.'}</p></div>
            </section><EmployeeStatusUpdate key={`${request.id}:${request.status}`} requestId={request.id} source="incident" currentStatus={request.status} /></div>
            <aside className="space-y-5" aria-label="Your assignment">
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                    <div className="flex items-center gap-2"><Clock3 size={18} className="text-teal-700" aria-hidden="true" /><h2 className="font-semibold text-slate-900">Response timeline</h2></div>
                    <p className="mt-1 text-xs text-slate-500">All times in Asia/Manila</p>
                    {request.closed_at && <p className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">Closed {employeeDate(request.closed_at)}</p>}
                    <dl className="mt-5 border-l-2 border-teal-100 pl-4"><div className="relative"><span className="absolute -left-[21px] top-1 h-2 w-2 rounded-full bg-teal-500" aria-hidden="true" /><dt className="text-xs font-medium text-slate-500">Assigned to you</dt><dd className="mt-1 text-sm font-semibold text-slate-800">{employeeDate(request.assigned_at)}</dd></div></dl>
                    {request.closed_at && <p className="mt-4 text-xs leading-5 text-slate-500">This incident is retained in your assignment history.</p>}
                    <div className="mt-5 border-t border-slate-100 pt-4">
                        <p className="text-xs font-medium text-slate-500">Assigned responder</p>
                        <div className="mt-2 flex items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700"><UserRound size={17} aria-hidden="true" /></span><div className="min-w-0"><p className="break-words text-sm font-semibold text-slate-800">{access.profile.full_name}</p><p className="mt-0.5 flex items-center gap-1 text-xs text-teal-700"><CheckCircle2 size={12} aria-hidden="true" />Your assignment</p></div></div>
                    </div>
                </section>
                <section className="rounded-xl border border-teal-100 bg-teal-50/70 p-5">
                    <div className="flex items-center gap-2 text-teal-900"><Info size={17} aria-hidden="true" /><h2 className="text-sm font-semibold">Need assistance?</h2></div>
                    <p className="mt-2 text-xs leading-6 text-teal-900/80">Contact your HOA administrator if you need more information or a change to this assignment. Admin manages the official incident status and resolution.</p>
                </section>
            </aside>
        </div>
        <div className="flex justify-end"><Link href="/EmployeePage/Incidents" className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-teal-300 hover:text-teal-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-600">Back to my incidents<ArrowUpRight size={16} aria-hidden="true" /></Link></div>
    </div>;
}
