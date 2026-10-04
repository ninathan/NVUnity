"use client";
import { useState } from 'react';

export type BookingRetentionFields = {
    id: string;
    closed_at: string | null;
    retention_expires_at: string | null;
    retention_hold: boolean;
    archived_at: string | null;
    retention_financial_settled_at: string | null;
    retention_cancelled_at: string | null;
};

export function BookingRetentionDetails({ booking, onChange }: {
    booking: BookingRetentionFields & { status: string };
    onChange: (fields: BookingRetentionFields) => void;
}) {
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    async function save(field: 'retention_hold' | 'financial_settled', value: boolean) {
        setSaving(true); setError('');
        try {
            const response = await fetch('/api/reservations/retention', {
                method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: booking.id, field, value }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Could not save retention review.');
            onChange(data);
        } catch (error) { setError(error instanceof Error ? error.message : 'Could not save retention review.'); }
        finally { setSaving(false); }
    }
    const date = booking.archived_at || booking.retention_expires_at;
    return <section className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
        <h3 className="font-semibold">Booking retention</h3>
        <p className="mt-1">{booking.archived_at ? 'Archived on' : 'Scheduled archive date'}: {date ? new Date(date).toLocaleDateString() : 'Not scheduled'}</p>
        <label className="mt-3 flex gap-2 items-center">
            <input type="checkbox" checked={Boolean(booking.retention_financial_settled_at)}
                disabled={saving || booking.status === 'Pending' || Boolean(booking.archived_at)}
                onChange={event => void save('financial_settled', event.target.checked)} />
            Payment and refund review complete — no outstanding issues
        </label>
        <p className="mt-1 text-slate-500">Confirm only after all payments, refunds, and disputes are settled. Changing booking dates, status, or payment details requires a new review.</p>
        <label className="mt-3 flex gap-2 items-center">
            <input type="checkbox" checked={Boolean(booking.retention_hold)} disabled={saving}
                onChange={event => void save('retention_hold', event.target.checked)} /> Hold automatic archiving
        </label>
        {booking.retention_hold && <p className="mt-1">Automatic archiving is paused for this booking.</p>}
        {booking.status === 'Cancelled' && !booking.retention_cancelled_at && <p className="mt-1">The historical cancellation date needs verification before archiving can be scheduled.</p>}
        {error && <p role="alert" className="mt-2 text-red-600">{error}</p>}
    </section>;
}
