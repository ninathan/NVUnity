'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Plus, Search, RefreshCw, Users, X, Menu, Eye, PencilLine, UserRoundCheck, UserRoundX } from 'lucide-react';
import { Sidebar } from '@/components/sideBarAd';
import EmployeeForm from '@/components/EmployeeForm';
import AccountActionsMenu from '@/components/AccountActionsMenu';
import { employeeCode, scheduleLabel, employeeTypes, employmentStatuses, availabilityOptions, type Employee, type Assignment } from '@/lib/employees';

const control = 'rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#00C4A7]';
const date = (value: string) => new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' }).format(new Date(value));
function Badge({ children }: { children: string }) {
    const color = ['Active', 'Available'].includes(children) ? 'bg-emerald-50 text-emerald-700' : children === 'Busy' ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600';
    return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${color}`}>{children}</span>;
}
function Modal({ title, children, close, busy }: { title: string; children: ReactNode; close: () => void; busy: boolean }) {
    const ref = useRef<HTMLDialogElement>(null);
    useEffect(() => { const dialog = ref.current; dialog?.showModal(); return () => dialog?.close(); }, []);
    return <dialog ref={ref} aria-labelledby="employee-dialog-title" onCancel={e => { e.preventDefault(); if (!busy) close(); }} className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto rounded-2xl bg-white p-5 text-[#0B1F3A] shadow-2xl backdrop:bg-slate-950/50 sm:p-7">
        <div className="mb-5 flex items-center justify-between gap-4"><h2 id="employee-dialog-title" className="text-xl font-bold">{title}</h2><button disabled={busy} onClick={close} aria-label="Close dialog" className="rounded-lg p-2 hover:bg-slate-100"><X size={20} /></button></div>{children}
    </dialog>;
}

export default function AdminEmployeesPage() {
    const [employees, setEmployees] = useState<Employee[]>([]);
    const [catalog, setCatalog] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [search, setSearch] = useState('');
    const [type, setType] = useState('');
    const [status, setStatus] = useState('');
    const [availability, setAvailability] = useState('');
    const [skill, setSkill] = useState('');
    const [page, setPage] = useState(1);
    const [mobileNav, setMobileNav] = useState(false);
    const [modal, setModal] = useState<{ mode: 'add' | 'edit' | 'view' | 'status'; employee?: Employee; contractor?: boolean; responder?: boolean } | null>(null);
    const [assignments, setAssignments] = useState<Assignment[]>([]);
    const [busy, setBusy] = useState(false);
    const [detailLoading, setDetailLoading] = useState(false);
    const [modalError, setModalError] = useState('');
    const detailSequence = useRef(0);

    const load = useCallback(async () => {
        setLoading(true); setError('');
        try {
            const response = await fetch('/api/admin/employees', { cache: 'no-store' });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Unable to load employees.');
            setEmployees(data.employees); setCatalog(data.specializations);
        } catch (err) { setError(err instanceof Error ? err.message : 'Unable to load employees.'); }
        finally { setLoading(false); }
    }, []);
    useEffect(() => { void load(); }, [load]);
    const close = () => { detailSequence.current++; setModal(null); setModalError(''); };
    async function open(employee: Employee, mode: 'view' | 'edit' | 'status') {
        const sequence = ++detailSequence.current;
        setModal({ mode, employee }); setDetailLoading(true); setModalError(''); setAssignments([]);
        try {
            const response = await fetch(`/api/admin/employees?id=${employee.id}`, { cache: 'no-store' });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || 'Unable to load employee.');
            if (sequence !== detailSequence.current) return;
            setModal({ mode, employee: result.employees[0] }); setAssignments(result.assignments); setCatalog(result.specializations);
        } catch (err) { if (sequence === detailSequence.current) setModalError(err instanceof Error ? err.message : 'Unable to load employee.'); }
        finally { if (sequence === detailSequence.current) setDetailLoading(false); }
    }
    async function saved() { close(); setNotice('Personnel record saved.'); await load(); }
    async function changeStatus() {
        if (!modal?.employee) return;
        setBusy(true); setModalError('');
        try {
            const e = modal.employee;
            const response = await fetch('/api/admin/employees', {
                method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
                    ...e,
                    working_hours: e.working_hours.map(h => ({ ...h, start_time: h.start_time.slice(0, 5), end_time: h.end_time.slice(0, 5) })),
                    employment_status: e.employment_status === 'Inactive' ? 'Active' : 'Inactive'
                })
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Unable to update status.');
            await saved();
        } catch (err) { setModalError(err instanceof Error ? err.message : 'Unable to update status.'); }
        finally { setBusy(false); }
    }
    const filtered = employees.filter(e => (!type || e.employee_type === type) && (!status || e.employment_status === status)
        && (!availability || e.availability === availability) && (!skill || e.specializations.includes(skill))
        && [e.full_name, employeeCode(e.employee_number), e.company_name, e.work_email].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
    const pages = Math.max(1, Math.ceil(filtered.length / 10));
    const currentPage = Math.min(page, pages);
    const selected = modal?.employee;
    const title = modal?.mode === 'add' ? (modal.responder ? 'Add incident responder' : modal.contractor ? 'Register contractor' : 'Add employee') : modal?.mode === 'edit' ? 'Edit personnel' : modal?.mode === 'status' ? (selected?.employment_status === 'Inactive' ? 'Reactivate personnel' : 'Deactivate personnel') : 'Personnel details';
// testing
    return <div className="flex min-h-screen bg-[#F7F9FC] text-[#0B1F3A]">
        {mobileNav && <button aria-label="Close navigation" className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden" onClick={() => setMobileNav(false)} />}
        <div className={`${mobileNav ? 'block' : 'hidden'} fixed inset-y-0 left-0 z-40 lg:static lg:block lg:shrink-0`}><Sidebar /></div>
        <main className="min-w-0 flex-1 p-4 sm:p-8">
            <button className="mb-4 flex items-center gap-2 text-sm lg:hidden" onClick={() => setMobileNav(!mobileNav)} aria-expanded={mobileNav}><Menu size={18} />Navigation</button>
            <header className="mb-7 flex flex-wrap items-start justify-between gap-4"><div><p className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">Personnel management</p><h1 className="text-3xl font-bold tracking-tight">Employee Accounts</h1><p className="mt-2 text-sm text-slate-500">Manage your maintenance team, contractors and working schedules.</p></div>
                <div className="flex flex-wrap gap-2"><button disabled={loading} className={control} onClick={() => void load()} aria-label="Refresh employee list"><RefreshCw size={17} className={loading ? 'animate-spin' : ''} /></button><button className={control} onClick={() => { setDetailLoading(false); setModalError(''); setModal({ mode: 'add', responder: true }); }}>Add responder</button><button className={control} onClick={() => { setDetailLoading(false); setModalError(''); setModal({ mode: 'add', contractor: true }); }}>Add contractor</button><button className="flex items-center gap-2 rounded-lg bg-[#00C4A7] px-4 py-2 text-sm font-semibold" onClick={() => { setDetailLoading(false); setModalError(''); setModal({ mode: 'add' }); }}><Plus size={17} />Add employee</button></div>
            </header>
            {error && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error} <button className="ml-2 underline" onClick={() => void load()}>Retry</button></div>}
            {notice && <p role="status" className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
            <div className="mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4">{[
                ['Total personnel', employees.length], ['Active personnel', employees.filter(e => e.employment_status === 'Active').length],
                ['Available now', employees.filter(e => e.availability === 'Available').length], ['Active assignments', employees.reduce((n, e) => n + e.active_assignments, 0)],
            ].map(([label, value]) => <div key={label} className="rounded-xl border border-slate-200 bg-white p-5"><p className="text-xs font-medium text-slate-500">{label}</p><p className="mt-2 text-3xl font-bold">{loading || error ? '—' : value}</p></div>)}</div>
            <section aria-label="Employee directory" className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <div className="flex flex-wrap gap-3 border-b border-slate-100 p-4"><label className="relative min-w-48 flex-1"><Search className="absolute left-3 top-2.5 text-slate-400" size={17} /><input aria-label="Search personnel" placeholder="Search name, employee ID or company…" className={`${control} w-full pl-9`} value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} /></label>
                    {[
                        { label: 'All types', value: type, options: employeeTypes, set: setType },
                        { label: 'All statuses', value: status, options: employmentStatuses, set: setStatus },
                        { label: 'All availability', value: availability, options: availabilityOptions, set: setAvailability },
                        { label: 'All specializations', value: skill, options: catalog, set: setSkill },
                    ].map(filter => <select key={filter.label} aria-label={filter.label} className={control} value={filter.value} onChange={e => { filter.set(e.target.value); setPage(1); }}><option value="">{filter.label}</option>{filter.options.map(o => <option key={o}>{o}</option>)}</select>)}
                </div>
                {loading ? <p role="status" className="p-12 text-center text-slate-500">Loading personnel…</p> : !filtered.length ? <div className="p-12 text-center"><Users className="mx-auto mb-3 text-slate-300" size={36} /><h2 className="font-semibold">{employees.length ? 'No matching personnel' : 'No personnel registered yet'}</h2><p className="mt-2 text-sm text-slate-500">{employees.length ? 'Try changing your search or filters.' : 'Add an employee or contractor to build your maintenance team.'}</p></div> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr>{['Personnel', 'Specializations', 'Contact', 'Availability / hours', 'Assignments', 'Status', 'Actions'].map(h => <th key={h} className="whitespace-nowrap px-4 py-3 font-semibold">{h}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{filtered.slice((currentPage - 1) * 10, currentPage * 10).map(e => <tr key={e.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-4"><div className="font-semibold">{e.full_name}</div><div className="mt-1 text-xs text-slate-500">{employeeCode(e.employee_number)} · {e.employee_type}</div>{e.company_name && <div className="text-xs text-slate-500">{e.company_name}</div>}</td>
                    <td className="max-w-48 px-4 py-4 text-slate-600">{e.specializations.join(', ') || 'Not configured'}</td>
                    <td className="px-4 py-4"><div>{e.work_phone}</div><div className="text-xs text-slate-500">{e.work_email}</div></td>
                    <td className="max-w-60 px-4 py-4"><Badge>{e.availability}</Badge><p className="mt-2 text-xs text-slate-500">{scheduleLabel(e.working_hours)}</p></td>
                    <td className="px-4 py-4 font-semibold">{e.active_assignments}</td><td className="px-4 py-4"><Badge>{e.employment_status}</Badge></td>
                    <td className="px-4 py-4"><AccountActionsMenu name={e.full_name} actions={[
                        { label: 'View personnel', icon: Eye, onClick: () => void open(e, 'view') },
                        { label: 'Edit personnel', icon: PencilLine, onClick: () => void open(e, 'edit') },
                        { label: e.employment_status === 'Inactive' ? 'Reactivate personnel' : 'Deactivate personnel', icon: e.employment_status === 'Inactive' ? UserRoundCheck : UserRoundX, onClick: () => void open(e, 'status'), separate: true, destructive: e.employment_status !== 'Inactive' },
                    ]} /></td>
                </tr>)}</tbody></table></div>}
                <footer className="flex items-center justify-between border-t border-slate-100 p-4 text-xs text-slate-500"><span>{filtered.length} personnel · Hours in Asia/Manila</span><div className="flex items-center gap-3"><button disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} className="disabled:opacity-30">Previous</button><span>{currentPage} / {pages}</span><button disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)} className="disabled:opacity-30">Next</button></div></footer>
            </section>
        </main>
        {modal && <Modal title={title} close={close} busy={busy}>
            {modalError && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{modalError}</p>}
            {detailLoading ? <p role="status">Loading personnel details…</p> : modal.mode === 'add' || (modal.mode === 'edit' && !modalError) ? <EmployeeForm employee={modal.employee} contractor={modal.contractor} responder={modal.responder} catalog={catalog} onSaved={saved} onCancel={close} onBusy={setBusy} /> : modal.mode === 'status' && selected ? <>
                <p className="text-sm">{selected.employment_status === 'Inactive' ? 'Reactivate' : 'Deactivate'} <strong>{selected.full_name}</strong>?</p><p className="mt-3 text-sm text-slate-500">{selected.employment_status === 'Inactive' ? 'This person will become eligible for new assignments.' : 'This person will no longer be eligible for new assignments. Their records and history will be retained.'}</p>
                {selected.active_assignments > 0 && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{selected.active_assignments} active assignment(s) remain assigned. Review these requests before deactivating.</p>}
                <div className="mt-6 flex justify-end gap-3"><button disabled={busy} className={control} onClick={close}>Cancel</button><button disabled={busy || !!modalError} className="rounded-lg bg-[#0B1F3A] px-4 py-2 text-sm text-white disabled:opacity-40" onClick={() => void changeStatus()}>{busy ? 'Saving…' : 'Confirm'}</button></div>
            </> : modal.mode === 'view' && selected && !modalError ? <div className="space-y-6">
                <div><h3 className="text-2xl font-bold">{selected.full_name}</h3><p className="mt-1 text-sm text-slate-500">{employeeCode(selected.employee_number)} · {selected.employee_type}</p><div className="mt-3 flex gap-2"><Badge>{selected.employment_status}</Badge><Badge>{selected.availability}</Badge></div></div>
                <dl className="grid gap-4 text-sm sm:grid-cols-2">{[
                    ['Work phone', selected.work_phone], ['Work email', selected.work_email], ['Alternative phone', selected.alternative_work_phone],
                    ['Company', selected.company_name], ['Company contact', selected.company_contact], ['Specializations', selected.specializations.join(', ')],
                    ['Working hours (Manila)', scheduleLabel(selected.working_hours)], ['Added', date(selected.created_at)],
                    ['Login email', selected.auth_login_email || (selected.auth_user_id ? 'No email on linked account' : 'No login account')], ['Active assignments', String(selected.active_assignments)],
                ].map(([label, value]) => <div key={label}><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 break-words">{value || '—'}</dd></div>)}</dl>
                {selected.description && <section><h4 className="font-semibold">Description / qualifications</h4><p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{selected.description}</p></section>}
                <section><h4 className="font-semibold">Leave / unavailable dates</h4>{selected.unavailable_periods.length ? selected.unavailable_periods.map((p, i) => <p key={i} className="mt-2 text-sm text-slate-600">{date(p.starts_at)} — {date(p.ends_at)}</p>) : <p className="mt-1 text-sm text-slate-500">No leave periods recorded.</p>}</section>
                <section><h4 className="font-semibold">Assignments and history</h4>{!assignments.length ? <p className="mt-2 text-sm text-slate-500">No service requests assigned yet.</p> : <ul className="mt-3 space-y-3">{assignments.map(a => <li key={a.id} className="rounded-xl border border-slate-200 p-3 text-sm"><div className="flex justify-between gap-3"><strong>{a.service_requests?.request_code || a.admin_service_request_id || a.service_request_id}</strong><Badge>{a.ended_at ? 'Ended' : 'Active'}</Badge></div><p className="mt-1 text-slate-500">{a.service_requests?.category} {a.service_requests?.status && `· ${a.service_requests.status}`}</p><p className="mt-2 text-xs text-slate-500">Assigned {date(a.assigned_at)}{a.ended_at && ` · Ended ${date(a.ended_at)}`}</p>{a.scheduled_start && a.scheduled_end && <p className="mt-1 text-xs">Scheduled: {date(a.scheduled_start)} — {date(a.scheduled_end)}</p>}{a.end_reason && <p className="mt-2 text-xs text-slate-500">{a.end_reason}</p>}</li>)}</ul>}</section>
                <section className="rounded-xl bg-slate-50 p-4"><h4 className="text-sm font-semibold">Private administrative notes</h4><p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{selected.notes || 'No notes recorded.'}</p></section>
                <div className="flex justify-end"><button className={control} onClick={() => { setModalError(''); setModal({ mode: 'edit', employee: selected }); }}>Edit personnel</button></div>
            </div> : null}
        </Modal>}
    </div>;
}
