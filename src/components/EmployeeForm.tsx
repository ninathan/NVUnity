'use client';

import { isIncidentResponder, responderSpecialization } from '@/lib/incidentResponders';
import { useState, type FormEvent } from 'react';
import { employeeTypes, employmentStatuses, weekdays, parseEmployeeInput, type Employee, type EmployeeInput } from '@/lib/employees';

const inputClass = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#00C4A7]';
const labelClass = 'block text-sm font-medium text-slate-700';
const blank: EmployeeInput = {
    full_name: '', employee_type: 'In-House Employee', employment_status: 'Active', work_phone: '', work_email: '',
    alternative_work_phone: null, company_name: null, company_contact: null, description: null, notes: '',
    availability_override: null, auth_user_id: null, specializations: [], working_hours: [], unavailable_periods: [],
};
// datetime-local controls are explicitly Manila time, independent of the admin's browser timezone.
function localTime(value: string) { return new Date(Date.parse(value) + 8 * 60 * 60 * 1000).toISOString().slice(0, 16); }

export default function EmployeeForm({ employee, contractor, responder, catalog, onSaved, onCancel, onBusy }: {
    employee?: Employee; contractor?: boolean; responder?: boolean; catalog: string[]; onSaved: () => Promise<void>;
    onCancel: () => void; onBusy: (busy: boolean) => void;
}) {
    const [form, setForm] = useState<EmployeeInput>(() => employee ? { ...employee,
        working_hours: employee.working_hours.map(h => ({ ...h, start_time: h.start_time.slice(0, 5), end_time: h.end_time.slice(0, 5) })) }
        : { ...blank, specializations: responder ? [responderSpecialization] : [], employee_type: contractor ? 'External Contractor' : 'In-House Employee' });
    const [accountMode, setAccountMode] = useState('new');
    const [password, setPassword] = useState('');
    const [custom, setCustom] = useState('');
    const [leaveStart, setLeaveStart] = useState('');
    const [leaveEnd, setLeaveEnd] = useState('');
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const set = <K extends keyof EmployeeInput>(key: K, value: EmployeeInput[K]) => setForm(prev => ({ ...prev, [key]: value }));
    const options = Array.from(new Map([...catalog, ...form.specializations].map(name => [name.toLowerCase(), name])).values()).sort();

    async function submit(event: FormEvent) {
        event.preventDefault(); setError('');
        try {
            const payload = parseEmployeeInput(form);
            if (!employee && form.employee_type === 'In-House Employee' && accountMode === 'existing' && !payload.auth_user_id) throw new Error('Enter the existing Auth user ID.');
            setSaving(true); onBusy(true);
            const response = await fetch('/api/admin/employees', { method: employee ? 'PATCH' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...payload, id: employee?.id, updated_at: employee?.updated_at,
                    password: !employee && accountMode === 'new' ? password : undefined }) });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || 'Unable to save employee.');
            await onSaved();
        } catch (err) { setError(err instanceof Error ? err.message : 'Unable to save employee.'); }
        finally { setSaving(false); onBusy(false); }
    }
    return <form onSubmit={submit} className="space-y-6">
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <fieldset disabled={saving} className="space-y-6 disabled:opacity-60">
            <div className="grid gap-4 sm:grid-cols-2">
                <label className={labelClass}>Full name *<input autoFocus required maxLength={160} className={inputClass} value={form.full_name} onChange={e => set('full_name', e.target.value)} /></label>
                <label className={labelClass}>Personnel type<select className={inputClass} value={form.employee_type} disabled={!!employee} onChange={e => {
                    set('employee_type', e.target.value as EmployeeInput['employee_type']); set('auth_user_id', null); setPassword('');
                }}>{employeeTypes.map(t => <option key={t}>{t}</option>)}</select></label>
                <label className={labelClass}>Work email *<input type="email" required maxLength={254} className={inputClass} value={form.work_email} onChange={e => set('work_email', e.target.value)} /></label>
                <label className={labelClass}>Work phone *<input type="tel" required maxLength={30} className={inputClass} value={form.work_phone} onChange={e => set('work_phone', e.target.value)} /></label>
                <label className={labelClass}>Alternative work phone<input type="tel" maxLength={30} className={inputClass} value={form.alternative_work_phone || ''} onChange={e => set('alternative_work_phone', e.target.value || null)} /></label>
                <label className={labelClass}>Employment status<select className={inputClass} value={form.employment_status} onChange={e => set('employment_status', e.target.value as EmployeeInput['employment_status'])}>{employmentStatuses.map(s => <option key={s}>{s}</option>)}</select></label>
                {form.employee_type === 'External Contractor' && <>
                    <label className={labelClass}>Company name<input maxLength={160} className={inputClass} value={form.company_name || ''} onChange={e => set('company_name', e.target.value || null)} /></label>
                    <label className={labelClass}>Company contact information<input maxLength={300} className={inputClass} value={form.company_contact || ''} onChange={e => set('company_contact', e.target.value || null)} /></label>
                </>}
            </div>
            {!employee && form.employee_type === 'In-House Employee' && <section className="rounded-xl bg-slate-50 p-4">
                <h3 className="font-semibold">Employee login</h3>
                <label className={labelClass}>Account setup<select className={inputClass} value={accountMode} onChange={e => { setAccountMode(e.target.value); set('auth_user_id', null); setPassword(''); }}><option value="new">Create an employee account</option><option value="existing">Link an existing Auth account</option></select></label>
                {accountMode === 'new' ? <label className={`${labelClass} mt-3`}>Initial password *<input type="password" autoComplete="new-password" required minLength={8} maxLength={128} className={inputClass} value={password} onChange={e => setPassword(e.target.value)} /><span className="mt-1 block text-xs text-slate-500">Uses the work email to sign in. At least 8 characters. Share the password with the employee securely.</span></label>
                    : <label className={`${labelClass} mt-3`}>Supabase Auth user ID *<input required className={inputClass} value={form.auth_user_id || ''} onChange={e => set('auth_user_id', e.target.value || null)} /></label>}
            </section>}
            {employee?.auth_user_id && <p className="text-sm text-slate-500">Login email: <strong>{employee.auth_login_email || 'See employee details'}</strong>. Editing the work email updates contact information only.</p>}
            <label className="flex items-start gap-3 rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm"><input type="checkbox" className="mt-1 accent-teal-600" checked={isIncidentResponder(form)} onChange={e => set('specializations', e.target.checked ? [...form.specializations, responderSpecialization] : form.specializations.filter(s => s.trim().toLowerCase() !== responderSpecialization.toLowerCase()))} /><span><strong className="block">Incident Responder</strong><span className="mt-1 block text-slate-600">Enable Incident Reports in this employee?s portal. Select additional service specializations below to enable Service Requests too.</span></span></label>
            <section>
                <h3 className="font-semibold">Specializations *</h3>
                <p className="mb-3 text-xs text-slate-500">Select matching service categories or add a custom specialization.</p>
                <div className="flex flex-wrap gap-2">{options.filter(name => name.trim().toLowerCase() !== responderSpecialization.toLowerCase()).map(name => <label key={name} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm"><input type="checkbox" checked={form.specializations.includes(name)} onChange={e => set('specializations', e.target.checked ? [...form.specializations, name] : form.specializations.filter(s => s !== name))} />{name}</label>)}</div>
                <div className="mt-3 flex gap-2"><input aria-label="Custom specialization" placeholder="Custom specialization" maxLength={120} className={inputClass} value={custom} onChange={e => setCustom(e.target.value)} /><button type="button" className="shrink-0 rounded-lg border border-slate-300 px-3 text-sm" disabled={!custom.trim()} onClick={() => {
                    const name = custom.trim(); const existing = options.find(s => s.toLowerCase() === name.toLowerCase()) || name;
                    if (!form.specializations.includes(existing)) set('specializations', [...form.specializations, existing]); setCustom('');
                }}>Add skill</button></div>
            </section>
            <section>
                <h3 className="font-semibold">Weekly working hours</h3>
                <p className="mb-3 text-xs text-slate-500">Asia/Manila time · unchecked days are off duty. One same-day shift per day.</p>
                <div className="space-y-2">{weekdays.map((day, index) => {
                    const hours = form.working_hours.find(h => h.iso_weekday === index + 1);
                    return <div key={day} className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-2">
                        <label className="flex w-32 items-center gap-2 text-sm"><input type="checkbox" checked={!!hours} onChange={e => set('working_hours', e.target.checked ? [...form.working_hours, { iso_weekday: index + 1, start_time: '08:00', end_time: '17:00' }] : form.working_hours.filter(h => h.iso_weekday !== index + 1))} />{day}</label>
                        {hours && <>{(['start_time', 'end_time'] as const).map(key => <input key={key} aria-label={`${day} ${key === 'start_time' ? 'start' : 'end'}`} type="time" required className="rounded border border-slate-300 px-2 py-1 text-sm" value={hours[key]} onChange={e => set('working_hours', form.working_hours.map(h => h.iso_weekday === index + 1 ? { ...h, [key]: e.target.value } : h))} />)}</>}
                    </div>;
                })}</div>
            </section>
            <section>
                <h3 className="font-semibold">Leave / unavailable periods</h3>
                <p className="mb-2 text-xs text-slate-500">All dates and times use Asia/Manila.</p>
                {form.unavailable_periods.map((period, index) => <div key={index} className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-slate-50 p-2 text-sm"><span>{localTime(period.starts_at).replace('T', ' ')} — {localTime(period.ends_at).replace('T', ' ')}</span><button type="button" aria-label={`Remove leave period ${index + 1}`} className="text-red-700" onClick={() => set('unavailable_periods', form.unavailable_periods.filter((_, i) => i !== index))}>Remove</button></div>)}
                <div className="grid gap-2 sm:grid-cols-2"><label className={labelClass}>Starts<input type="datetime-local" className={inputClass} value={leaveStart} onChange={e => setLeaveStart(e.target.value)} /></label><label className={labelClass}>Ends<input type="datetime-local" className={inputClass} value={leaveEnd} onChange={e => setLeaveEnd(e.target.value)} /></label></div>
                <button type="button" disabled={!leaveStart || !leaveEnd || leaveEnd <= leaveStart} className="mt-2 rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-40" onClick={() => { set('unavailable_periods', [...form.unavailable_periods, { starts_at: `${leaveStart}:00+08:00`, ends_at: `${leaveEnd}:00+08:00` }]); setLeaveStart(''); setLeaveEnd(''); }}>Add period</button>
            </section>
            <label className={labelClass}>Availability setting<select className={inputClass} value={form.availability_override || ''} onChange={e => set('availability_override', e.target.value || null)}><option value="">Automatic — schedule, leave and assignments</option>{['Busy', 'Off Duty', 'Unavailable'].map(s => <option key={s}>{s}</option>)}</select></label>
            <label className={labelClass}>Description / qualifications<textarea rows={2} maxLength={2000} className={inputClass} value={form.description || ''} onChange={e => set('description', e.target.value || null)} /></label>
            <label className={labelClass}>Private administrative notes<textarea rows={3} maxLength={5000} className={inputClass} value={form.notes} onChange={e => set('notes', e.target.value)} /><span className="text-xs text-slate-500">Visible only to administrators.</span></label>
        </fieldset>
        <div className="flex justify-end gap-3 border-t border-slate-200 pt-4"><button disabled={saving} type="button" onClick={onCancel} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancel</button><button disabled={saving} className="rounded-lg bg-[#0B1F3A] px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Saving…' : employee ? 'Save changes' : 'Create personnel record'}</button></div>
    </form>;
}
