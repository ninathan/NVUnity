import type { SupabaseClient } from '@supabase/supabase-js';
import type { StatusUpdate } from '@/lib/employeeStatusUpdates';

export function evidenceExtension(bytes: Uint8Array) {
    if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'jpg';
    if ([137, 80, 78, 71, 13, 10, 26, 10].every((b, i) => bytes[i] === b)) return 'png';
    if (String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP') return 'webp';
    return null;
}
export async function withEvidence(client: SupabaseClient, updates: StatusUpdate[]) {
    return Promise.all(updates.map(async update => {
        if (!update.evidence_paths?.length) return update;
        const { data } = await client.storage.from(update.request_source === 'incident' ? 'incident-work-evidence' : 'employee-work-evidence').createSignedUrls(update.evidence_paths, 300);
        return { ...update, evidence_urls: (data || []).flatMap(photo => photo.signedUrl ? [photo.signedUrl] : []) };
    }));
}
