"use client";

import { useEffect, useState } from 'react';

export function ServiceRequestRetention({ archived, onViewChange, module = 'service-requests' }: {
    archived: boolean;
    onViewChange: (archived: boolean) => void;
    module?: 'service-requests' | 'incident-reports' | 'reservations' | 'vehicle-monitoring';
}) {
    const label = module === 'incident-reports' ? 'Incident reports' : module === 'reservations' ? 'Facility bookings' : module === 'vehicle-monitoring' ? 'Vehicle logs' : 'Service requests';
    const recordLabel = module === 'incident-reports' ? 'reports' : module === 'reservations' ? 'bookings' : module === 'vehicle-monitoring' ? 'logs' : 'requests';
    const [summary, setSummary] = useState('Loading retention policy…');
    const [years, setYears] = useState<number | null>(null);
    useEffect(() => {
        let active = true;
        fetch(`/api/${module}/retention`).then(async response => {
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Retention preview unavailable.');
            if (active) setYears(data.policy.retention_years);
            const counts = (data.preview as { eligible: number; missing_closure_date?: number; missing_detection_date?: number }[])
                .reduce((sum, row) => ({ due: sum.due + Number(row.eligible), review: sum.review + Number(row.missing_closure_date ?? row.missing_detection_date ?? 0) }), { due: 0, review: 0 });
            if (active) setSummary(`${data.policy.enabled ? 'Automatic archiving enabled' : 'Automatic archiving not yet enabled'}. ${counts.due} ready to archive; ${counts.review} need ${module === 'reservations' ? 'financial review or verified booking/cancellation dates' : module === 'vehicle-monitoring' ? 'a verified detection date' : 'a verified closure date'}.`);
        }).catch(error => { if (active) setSummary(error.message); });
        return () => { active = false; };
    }, [archived, module]);

    return <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
        <p className="font-semibold">{years === null ? `${label} retention` : module === 'vehicle-monitoring' ? `${label} are archived ${years} ${years === 1 ? 'year' : 'years'} after detection. Vehicle registrations stay active.` : `${label} are archived ${years} ${years === 1 ? 'year' : 'years'} after ${module === 'incident-reports' ? 'resolution' : module === 'reservations' ? 'the booking ends' : 'completion'} or finalized cancellation.`}</p>
        {module === 'reservations' && <p className="mt-1">Payment and refund review must be complete. Retention starts from the later of that review and the booking end or cancellation date.</p>}
        <p className="mt-1">Archived records and attachments remain available to admins. Records on hold are excluded.</p>
        <p className="mt-1" role="status">{summary}</p>
        <div className="mt-3 flex gap-2">
            {[false, true].map(value => <button key={String(value)} type="button" aria-pressed={archived === value}
                onClick={() => onViewChange(value)}
                className={`rounded-md border px-3 py-2 ${archived === value ? 'bg-[#0B1F3A] text-white' : 'bg-white'}`}>
                {value ? `Archived ${recordLabel}` : `Current ${recordLabel}`}
            </button>)}
        </div>
    </div>;
}
