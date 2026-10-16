import { uuidPattern } from '@/lib/employees';
export type StatusUpdate = {
    evidence_paths?: string[]; evidence_urls?: string[];
    id: string; request_id: string; request_source: string; request_code: string | null;
    proposed_status: string; employee_note: string; review_status: string; submitted_at: string;
    review_note: string | null; reviewed_at: string | null; employees?: { full_name: string };
};
export function parseEmployeeStatusUpdate(value: unknown) {
    if (!value || typeof value !== 'object') throw new Error('Invalid status update.');
    const b = value as Record<string, unknown>;
    if (typeof b.request_id !== 'string' || !uuidPattern.test(b.request_id) || !['public', 'nv_admin'].includes(String(b.source))) throw new Error('Invalid request.');
    if (!['Accepted', 'In Progress', 'Progress update', 'Completed'].includes(String(b.status))) throw new Error('Choose a valid work action.');
    if (typeof b.note !== 'string' || !b.note.trim() || b.note.trim().length > 2000) throw new Error('Add a work update of 1–2,000 characters.');
    const evidence = b.evidence_paths ?? [];
    if (!Array.isArray(evidence) || evidence.length > 3 || evidence.some(p => typeof p !== 'string' || p.length > 300)) throw new Error('Attach at most three valid photos.');
    return { p_evidence: evidence, p_request_id: b.request_id, p_source: b.source, p_action: b.status, p_note: b.note.trim() };
}
export function parseStatusReview(value: unknown) {
    if (!value || typeof value !== 'object') throw new Error('Invalid review.');
    const b = value as Record<string, unknown>;
    if (typeof b.id !== 'string' || !uuidPattern.test(b.id) || typeof b.approve !== 'boolean') throw new Error('Invalid review.');
    if (b.note != null && typeof b.note !== 'string') throw new Error('Invalid review note.');
    const note = typeof b.note === 'string' ? b.note.trim() : '';
    if (note.length > 2000 || (!b.approve && !note)) throw new Error('Rejections require a reason (maximum 2,000 characters).');
    return { p_update_id: b.id, p_approve: b.approve, p_note: note || null };
}
