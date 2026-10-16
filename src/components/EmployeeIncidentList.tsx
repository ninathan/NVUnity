'use client';
import Link from 'next/link';
import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck, MapPin, RefreshCw } from 'lucide-react';
import { employeeDate } from '@/lib/employeeRequests';
import type { EmployeeIncident } from '@/lib/employeeIncidents';

export function IncidentAutoRefresh() {
    const router = useRouter();
    useEffect(() => {
        const refresh = () => { if (document.visibilityState === 'visible') router.refresh(); };
        const interval = window.setInterval(refresh, 10000);
        window.addEventListener('focus', refresh);
        document.addEventListener('visibilitychange', refresh);
        return () => { window.clearInterval(interval); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
    }, [router]);
    return null;
}
export default function EmployeeIncidentList({ incidents }: { incidents: EmployeeIncident[] }) {
    const router = useRouter();
    const [refreshing, startRefresh] = useTransition();
    const [filter, setFilter] = useState('Active');
    const [search, setSearch] = useState('');
    const matches = (i: EmployeeIncident, tab: string) => tab === 'All' || (tab === 'Active' ? !i.closed_at : tab === 'Awaiting verification' ? i.work_status === 'Awaiting verification' && !i.closed_at : tab === 'Completed' ? i.status === 'Completed' : ['Cancelled', 'Canceled'].includes(i.status));
    const visible = incidents.filter(i => matches(i, filter) && `${i.incident_code} ${i.incident_type} ${i.location}`.toLowerCase().includes(search.toLowerCase().trim()));
    return <div className="mt-6 space-y-5"><IncidentAutoRefresh />
        <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap gap-2">{['Active', 'Awaiting verification', 'Completed', 'Cancelled', 'All'].map(tab => <button key={tab} aria-pressed={tab === filter} onClick={() => setFilter(tab)} className={`rounded-full border px-4 py-2 text-sm font-medium ${tab === filter ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white' : 'border-slate-200 bg-white text-slate-600'}`}>{tab} ({incidents.filter(i => matches(i, tab)).length})</button>)}</div><button disabled={refreshing} onClick={() => startRefresh(() => router.refresh())} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-teal-700"><RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />Refresh</button></div>
        <input aria-label="Search assigned incidents" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search incident code, type or location..." className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm" />
        {!visible.length ? <p className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-500">No incidents match this view.</p> : <div className="grid gap-4 sm:grid-cols-2">{visible.map(i => <Link key={i.id} href={`/EmployeePage/Incidents/${i.id}`} className="rounded-xl border border-slate-200 bg-white p-5 transition hover:border-teal-500"><div className="flex items-center justify-between gap-3"><h2 className="flex items-center gap-2 font-semibold"><ShieldCheck size={18} className="text-teal-700" />{i.incident_code || 'Incident report'}</h2><span className="rounded-full bg-teal-50 px-2.5 py-1 text-xs text-teal-800">{i.closed_at ? i.status : i.work_status || i.status}</span></div><p className="mt-3 text-sm font-medium">{i.incident_type || 'Incident'}</p><p className="mt-2 flex items-center gap-2 text-sm text-slate-500"><MapPin size={15} />{i.location || 'Location not provided'}</p><p className="mt-4 text-xs text-slate-500">Assigned {employeeDate(i.assigned_at)}</p><span className="mt-4 block text-sm font-semibold text-teal-700">View incident →</span></Link>)}</div>}
    </div>;
}
