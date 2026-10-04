"use client";
import { useState } from 'react';

export type IncidentRetentionFields = {
    id: string;
    closed_at: string | null;
    retention_expires_at: string | null;
    archived_at: string | null;
    retention_hold: boolean;
};

export function IncidentRetentionDetails({ incident, onChange }: {
    incident: IncidentRetentionFields;
    onChange: (fields: IncidentRetentionFields) => void;
}) {
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const date = incident.archived_at || incident.retention_expires_at;
    return <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
        <p><strong>{incident.archived_at ? 'Archived on' : 'Scheduled archive date'}:</strong> {date ? new Date(date).toLocaleDateString() : 'Not scheduled'}</p>
        <label className="mt-2 flex items-center gap-2">
            <input type="checkbox" checked={Boolean(incident.retention_hold)} disabled={saving} onChange={async event => {
                const hold = event.target.checked;
                setSaving(true); setError('');
                try {
                    const response = await fetch('/api/incident-reports/retention', {
                        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ id: incident.id, source: 'public', retention_hold: hold }),
                    });
                    const data = await response.json();
                    if (!response.ok) throw new Error(data.error || 'Could not save hold.');
                    onChange(data);
                } catch (error) { setError(error instanceof Error ? error.message : 'Could not save hold.'); }
                finally { setSaving(false); }
            }} /> Hold automatic archiving
        </label>
        {incident.retention_hold && <p className="mt-1">Automatic archiving is paused for this incident.</p>}
        {error && <p role="alert" className="mt-1 text-red-600">{error}</p>}
    </div>;
}
