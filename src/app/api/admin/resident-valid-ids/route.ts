import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth/staff';
import { uuidPattern } from '@/lib/employees';

const filePattern = /^(national-id|passport|drivers-license|umid|postal-id|other)--(front|back)--[a-z0-9-]+\.(jpg|png)$/;
const labels: Record<string, string> = { 'national-id': 'National ID', passport: 'Passport', 'drivers-license': "Driver's license", umid: 'UMID', 'postal-id': 'Postal ID', other: 'Other valid ID' };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

export async function GET(request: NextRequest) {
    const access = await requireStaff();
    if (access.response) return access.response;
    const owner = request.nextUrl.searchParams.get('resident_user_id');
    if (!owner || !uuidPattern.test(owner)) return json({ error: 'Invalid resident account.' }, 400);
    try {
        const { data: resident, error: residentError } = await access.supabase.from('admin_users')
            .select('auth_user_id').eq('auth_user_id', owner).eq('role', 'Resident').maybeSingle();
        if (residentError) return json({ error: 'Unable to check the resident account.' }, 503);
        if (!resident) return json({ error: 'Resident account not found.' }, 404);
        const storage = access.supabase.storage.from('resident-valid-ids');
        const documents: { id: string; type: string; label: string; side: string; uploaded_at: string | null; url: string | null; path: string }[] = [];
        for (let offset = 0; ; offset += 100) {
            const { data, error } = await storage.list(owner, { limit: 100, offset, sortBy: { column: 'name', order: 'asc' } });
            if (error) return json({ error: /bucket not found/i.test(error.message) ? 'ID uploads are not set up. Apply the resident valid IDs migration first.' : 'Unable to load this resident’s IDs. Please retry.' }, 503);
            for (const file of data ?? []) {
                const match = filePattern.exec(file.name);
                if (!file.id || !match) continue;
                documents.push({ id: file.id, type: match[1], label: labels[match[1]], side: match[2], uploaded_at: file.created_at,
                    url: null, path: `${owner}/${file.name}` });
            }
            if (!data || data.length < 100) break;
        }
        for (let offset = 0; offset < documents.length; offset += 100) {
            const batch = documents.slice(offset, offset + 100);
            const { data, error } = await storage.createSignedUrls(batch.map(file => file.path), 120);
            if (error) return json({ error: 'Unable to open the private ID images. Please retry.' }, 503);
            const urls = new Map((data ?? []).filter(file => !file.error && file.path && file.signedUrl).map(file => [file.path, file.signedUrl]));
            for (const file of batch) file.url = urls.get(file.path) || null;
        }
        documents.sort((a, b) => (b.uploaded_at || '').localeCompare(a.uploaded_at || ''));
        return json({ documents: documents.map(({ path: _path, ...file }) => file) });
    } catch {
        return json({ error: 'Unable to load this resident’s IDs. Please retry.' }, 503);
    }
}
