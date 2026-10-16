import { uuidPattern } from '@/lib/employees';

export type IncidentSummary = { id: string; incident_code: string; incident_type: string; location: string; location_coordinates?: string | null; occurred_at: string; description: string; photos: unknown; status: string; archived_at: string | null };
export type IncidentLink = { id: string; incident_id: string; primary_incident_id: string; linked_at: string; reason: string; unlinked_at: string | null; unlink_reason: string | null };
const normalize = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
function coordinates(value?: string | null): [number, number] | null {
    if (!value) return null;
    const values = value.replace(/[()[\]]/g, '').split(',');
    if (values.some(v => !v.trim())) return null;
    const parts = values.map(v => Number(v.trim()));
    return parts.length === 2 && parts.every(Number.isFinite) && Math.abs(parts[0]) <= 90 && Math.abs(parts[1]) <= 180 ? [parts[0], parts[1]] : null;
}
export function duplicateReasons(a: IncidentSummary, b: IncidentSummary): string[] {
    if (a.id === b.id || !normalize(a.incident_type) || normalize(a.incident_type) !== normalize(b.incident_type)) return [];
    const minutes = Math.abs(Date.parse(a.occurred_at) - Date.parse(b.occurred_at)) / 60000;
    if (!Number.isFinite(minutes) || minutes > 240) return [];
    const sameLocation = !!normalize(a.location) && normalize(a.location) === normalize(b.location);
    const ac = coordinates(a.location_coordinates), bc = coordinates(b.location_coordinates);
    const rad = Math.PI / 180;
    const near = ac && bc && 6371000 * 2 * Math.asin(Math.min(1, Math.sqrt(Math.sin((ac[0] - bc[0]) * rad / 2) ** 2 + Math.cos(ac[0] * rad) * Math.cos(bc[0] * rad) * Math.sin((ac[1] - bc[1]) * rad / 2) ** 2))) <= 150;
    if (!sameLocation && !near) return [];
    const reasons = ['Same incident type', sameLocation ? 'Same location' : 'Locations within 150 m', `Occurred within ${Math.max(1, Math.ceil(minutes))} minutes`];
    const words = (text: string) => new Set(normalize(text).split(' ').filter(w => w.length > 3));
    const aw = words(a.description), bw = words(b.description);
    const shared = [...aw].filter(w => bw.has(w)).length;
    if (shared >= 2 && shared / new Set([...aw, ...bw]).size >= 0.3) reasons.push('Similar description');
    return reasons;
}
export function parseIncidentLink(value: unknown) {
    if (!value || typeof value !== 'object') throw new Error('Invalid incident link.');
    const b = value as Record<string, unknown>;
    if (typeof b.incident_id !== 'string' || !uuidPattern.test(b.incident_id) || typeof b.primary_id !== 'string' || !uuidPattern.test(b.primary_id) || b.incident_id === b.primary_id) throw new Error('Choose two different incident reports.');
    if (!['link', 'unlink', 'separate'].includes(String(b.action))) throw new Error('Choose a valid link action.');
    if (b.expected_primary_id !== null && (typeof b.expected_primary_id !== 'string' || !uuidPattern.test(b.expected_primary_id))) throw new Error('Refresh the incident before editing its links.');
    if (typeof b.reason !== 'string' || !b.reason.trim() || b.reason.trim().length > 2000) throw new Error('Give a reason of 1–2,000 characters.');
    return { p_incident_id: b.incident_id, p_primary_id: b.primary_id, p_action: b.action, p_reason: b.reason.trim(), p_expected_primary_id: b.expected_primary_id };
}
