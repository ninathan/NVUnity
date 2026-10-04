"use client";
import { useState } from 'react';

export type VehicleLogRetentionFields = {
    id: string;
    retention_expires_at: string | null;
    archived_at: string | null;
    retention_hold: boolean;
};

export function VehicleLogRetention({ log, onChange }: {
    log: VehicleLogRetentionFields;
    onChange: (fields: VehicleLogRetentionFields) => void;
}) {
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const date = log.archived_at || log.retention_expires_at;
    return <div className="space-y-2 text-xs text-slate-600">
        <p>{log.archived_at ? 'Archived' : 'Archive due'}: {date ? new Date(date).toLocaleDateString() : 'Unknown'}</p>
        <label className="flex items-center gap-2 whitespace-nowrap">
            <input type="checkbox" checked={Boolean(log.retention_hold)} disabled={saving} onChange={async event => {
                const hold = event.target.checked;
                setSaving(true); setError('');
                try {
                    const response = await fetch('/api/vehicle-monitoring/retention', {
                        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ id: String(log.id), retention_hold: hold }),
                    });
                    const data = await response.json();
                    if (!response.ok) throw new Error(data.error || 'Could not update hold.');
                    onChange(data);
                } catch (error) { setError(error instanceof Error ? error.message : 'Could not update hold.'); }
                finally { setSaving(false); }
            }} /> Hold archiving
        </label>
        {error && <p role="alert" className="text-red-600">{error}</p>}
    </div>;
}
