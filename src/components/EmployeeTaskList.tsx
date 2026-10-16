'use client';
import Link from 'next/link';
import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarDays, CheckCircle2, MapPin, Search, RefreshCw } from 'lucide-react';
import { employeeDate, type EmployeeRequest } from '@/lib/employeeRequests';

function taskStatus(request: EmployeeRequest) {
    if (request.completed_at || request.status.toLowerCase() === 'completed') return 'Completed';
    if (request.pending_status) return 'Awaiting verification';
    if (request.work_status) return request.work_status;
    if (request.status.toLowerCase().replaceAll('-', ' ') === 'in progress') return 'In Progress';
    return 'Assigned';
}
export default function EmployeeTaskList({ requests }: { requests: EmployeeRequest[] }) {
    const router = useRouter();
    const [refreshing, startRefresh] = useTransition();
    const [status, setStatus] = useState('All');
    const [query, setQuery] = useState('');
    useEffect(() => {
        const refresh = () => {
            if (document.visibilityState === 'visible') startRefresh(() => router.refresh());
        };
        const interval = window.setInterval(refresh, 10000);
        window.addEventListener('focus', refresh);
        document.addEventListener('visibilitychange', refresh);
        refresh();
        return () => {
            window.clearInterval(interval);
            window.removeEventListener('focus', refresh);
            document.removeEventListener('visibilitychange', refresh);
        };
    }, [router]);
    const visible = requests.filter(r => (status === 'All' || taskStatus(r) === status)
        && `${r.request_code} ${r.category} ${r.location || ''}`.toLowerCase().includes(query.trim().toLowerCase()))
        .sort((a, b) => Date.parse(b.completed_at || b.assigned_at) - Date.parse(a.completed_at || a.assigned_at));
    return <div className="mt-6 space-y-5">
        <div className="flex justify-end"><button disabled={refreshing} onClick={() => startRefresh(() => router.refresh())} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-teal-700 disabled:opacity-50"><RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />{refreshing ? 'Refreshing…' : 'Refresh tasks'}</button></div>
        <div className="flex flex-wrap items-center gap-2" aria-label="Filter task status">{['All', 'Assigned', 'Accepted', 'In Progress', 'Awaiting verification', 'Completed'].map(s => <button key={s} aria-pressed={status === s} onClick={() => setStatus(s)} className={`rounded-full border px-4 py-2 text-sm font-medium transition ${status === s ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-teal-400'}`}>{s} <span className="ml-1 opacity-70">{requests.filter(r => s === 'All' || taskStatus(r) === s).length}</span></button>)}</div>
        <label className="relative block"><Search size={18} className="absolute left-3 top-3 text-slate-400" aria-hidden="true" /><input aria-label="Search my tasks" className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm focus:outline-teal-500" placeholder="Search request code, category or location…" value={query} onChange={e => setQuery(e.target.value)} /></label>
        {!visible.length ? <p className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-500">{requests.length ? 'No tasks match this search or status.' : 'You have no assigned or completed tasks yet.'}</p>
            : <div className="grid gap-4 sm:grid-cols-2">{visible.map(r => {
                const label = taskStatus(r);
                const color = label === 'Completed' ? 'bg-emerald-50 text-emerald-800' : label === 'Awaiting verification' ? 'bg-amber-50 text-amber-800' : label === 'In Progress' ? 'bg-blue-50 text-blue-800' : 'bg-slate-100 text-slate-600';
                return <Link key={`${r.source}:${r.id}`} href={`/EmployeePage/Requests/${r.source}/${r.id}`} className="rounded-xl border border-slate-200 bg-white p-5 transition hover:border-teal-500 focus-visible:outline-teal-500"><div className="flex flex-wrap items-start justify-between gap-3"><h2 className="break-all font-semibold">{r.request_code || r.id}</h2><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${color}`}>{label}</span></div><p className="mt-3 text-sm font-medium">{r.category}</p><p className="mt-2 flex items-center gap-2 text-sm text-slate-500"><MapPin size={14} className="shrink-0" />{r.location || 'Location not provided'}</p>
                    {r.pending_status && <p className="mt-3 rounded-lg bg-amber-50 p-2 text-xs text-amber-800">{r.pending_status} submitted · waiting for admin review</p>}
                    <p className="mt-4 flex items-center gap-2 text-xs text-slate-500">{label === 'Completed' ? <CheckCircle2 size={14} className="text-emerald-600" /> : <CalendarDays size={14} />}{r.completed_at ? `Completed ${employeeDate(r.completed_at)}` : r.scheduled_start ? `Scheduled ${employeeDate(r.scheduled_start)}` : 'Schedule to be confirmed'}</p><span className="mt-4 block text-sm font-semibold text-teal-700">{label === 'Completed' ? 'View completed task' : 'View request'} →</span></Link>;
            })}</div>}
    </div>;
}
