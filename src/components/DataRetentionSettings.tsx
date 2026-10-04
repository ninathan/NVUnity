"use client";

import { useEffect, useState } from 'react';
import { Archive } from 'lucide-react';

export function DataRetentionSettings() {
    return <section className="flex h-96 min-w-0 flex-col overflow-hidden bg-white border border-[#E2E8F0] rounded-xl p-6 shadow-sm" aria-labelledby="data-retention-heading">
        <div className="flex shrink-0 items-center gap-3 mb-6">
            <div className="p-3 rounded-xl bg-indigo-50 text-indigo-600"><Archive className="w-6 h-6" /></div>
            <h3 id="data-retention-heading" className="text-xl font-bold font-display text-[#0B1F3A]">Data Retention</h3>
        </div>
        <div className="min-h-0 flex-1 space-y-6 divide-y divide-slate-200 overflow-y-auto overscroll-contain pr-3 [scrollbar-gutter:stable] focus-visible:outline-2 focus-visible:outline-[#00C4A7]"
            tabIndex={0} role="region" aria-label="Data retention settings">
            <RetentionDurationSetting module="service-requests" label="Service request" defaultYears={1} />
            <div className="pt-6"><RetentionDurationSetting module="incident-reports" label="Incident report" defaultYears={3} /></div>
            <div className="pt-6"><RetentionDurationSetting module="reservations" label="Facility booking" defaultYears={3} /></div>
            <div className="pt-6"><RetentionDurationSetting module="occupancy" label="Facility usage" defaultYears={5} /></div>
        </div>
    </section>;
}

export function RetentionDurationSetting({ module, label, defaultYears }: { module: string; label: string; defaultYears: number }) {
    const [years, setYears] = useState(String(defaultYears));
    const [savedYears, setSavedYears] = useState<number | null>(null);
    const [enabled, setEnabled] = useState(false);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');

    useEffect(() => {
        let active = true;
        fetch(`/api/${module}/retention`, { cache: 'no-store' }).then(async response => {
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Could not load retention settings.');
            if (active) {
                setYears(String(data.policy.retention_years));
                setSavedYears(data.policy.retention_years);
                setEnabled(data.policy.enabled);
            }
        }).catch(error => { if (active) setError(error instanceof Error ? error.message : 'Could not load retention settings.'); })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [module]);

    const valid = Number.isInteger(Number(years)) && Number(years) >= 1 && Number(years) <= 10;
    async function save() {
        if (!valid || savedYears === null) return;
        setSaving(true); setError(''); setMessage('');
        try {
            const response = await fetch(`/api/${module}/retention/policy`, {
                method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ retention_years: Number(years) }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Could not save retention duration.');
            setSavedYears(data.policy.retention_years);
            setYears(String(data.policy.retention_years));
            setMessage('Retention duration saved. Archive dates have been updated.');
        } catch (error) { setError(error instanceof Error ? error.message : 'Could not save retention duration.'); }
        finally { setSaving(false); }
    }

    return <div className="space-y-4">

            <div className="rounded-lg bg-slate-50 p-3">
                <label htmlFor={`${module}-retention-years`} className="font-medium text-[#0B1F3A]">{label} retention duration</label>
                <p id={`${module}-retention-help`} className="mt-1 text-sm text-slate-500">{module === 'occupancy' ? 'Time after each sensor event before archiving.' : module === 'vehicle-monitoring' ? 'Time after each vehicle detection before archiving.' : `Time after ${module === 'incident-reports' ? 'resolution' : module === 'reservations' ? 'the booking ends' : 'completion'} or finalized cancellation before archiving.`} {module === 'reservations' && 'Payment and refund review must also be complete; the later date starts retention. '}Default: {defaultYears} {defaultYears === 1 ? 'year' : 'years'}.</p>
                <div className="mt-3 flex items-center gap-2">
                    <input id={`${module}-retention-years`} type="number" min="1" max="10" step="1" value={years}
                        aria-describedby={`${module}-retention-help`} disabled={loading || saving || savedYears === null}
                        onChange={event => { setYears(event.target.value); setMessage(''); }}
                        className="w-24 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 disabled:opacity-50" />
                    <span className="text-sm text-slate-600">{Number(years) === 1 ? 'year' : 'years'} (1–10)</span>
                </div>
            </div>
            <p className="text-sm text-slate-500">{module === 'occupancy' ? 'Sensor events stay available in the admin archive. Events on hold are excluded. Device status and trigger counters are not affected.' : module === 'vehicle-monitoring' ? 'Detection logs and images stay available in the admin archive. Logs on hold are excluded. Vehicle registrations are not archived.' : 'Records, photos, and report PDFs stay available in the admin archive. Active records and records on hold are excluded.'}</p>
            <p className="text-sm text-slate-500">Changes apply to records that have not been archived. A shorter duration may make older records eligible at the next scheduled run.</p>
            {savedYears !== null && <p className="text-sm font-medium text-[#0B1F3A]">Automatic archiving: {enabled ? 'Enabled' : 'Not enabled'}</p>}
            {loading && <p role="status" className="text-sm text-slate-500">Loading retention settings…</p>}
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            {message && <p role="status" className="text-sm text-emerald-700">{message}</p>}
            <button type="button" onClick={save} disabled={loading || saving || !valid || savedYears === null || Number(years) === savedYears}
                className="rounded-lg bg-[#00C4A7] px-4 py-2 text-sm font-medium text-white disabled:opacity-50 disabled:cursor-not-allowed">
                {saving ? 'Saving…' : 'Save Retention Duration'}
            </button>
    </div>;
}
