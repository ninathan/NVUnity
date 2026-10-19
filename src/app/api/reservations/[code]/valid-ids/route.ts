import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth/staff';
import { MAX_VISITOR_ID_BYTES, VISITOR_ID_BUCKET, visitorIdExtension, visitorIdTypes, type VisitorIdType } from '@/lib/visitorBookingIds';

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
type Context = { params: Promise<{ code: string }> };

export async function GET(_request: NextRequest, { params }: Context) {
    const access = await requireStaff();
    if (access.response) return access.response;
    try {
        const { code } = await params;
        const { data: booking, error } = await access.supabase.from('facility_reservations')
            .select('id,reservation_type,status,archived_at').eq('reservation_code', code).maybeSingle();
        if (error) return json({ error: 'Unable to load the booking.' }, 503);
        if (!booking) return json({ error: 'Reservation not found.' }, 404);
        if (booking.reservation_type !== 'Visitor') return json({ error: 'This section is for visitor bookings only.' }, 400);
        const bucket = access.supabase.storage.from(VISITOR_ID_BUCKET);
        const files: { id: string; type: string; side: string; batch: string; uploaded_at: string | null; path: string; url: string | null }[] = [];
        for (let offset = 0; ; offset += 100) {
            const result = await bucket.list(booking.id, { limit: 100, offset, sortBy: { column: 'name', order: 'asc' } });
            if (result.error) return json({ error: 'Unable to load visitor IDs. Check that the visitor booking ID migration has been applied.' }, 503);
            for (const file of result.data ?? []) {
                const match = /^(national-id|passport|drivers-license|umid|postal-id|other)--(front|back)--([0-9a-f-]{36})\.(jpg|png)$/.exec(file.name);
                if (!file.id || !match) continue;
                files.push({ id: file.id, type: match[1], side: match[2], batch: match[3], uploaded_at: file.created_at, path: `${booking.id}/${file.name}`, url: null });
            }
            if (!result.data || result.data.length < 100) break;
        }
        for (let offset = 0; offset < files.length; offset += 100) {
            const batch = files.slice(offset, offset + 100);
            const result = await bucket.createSignedUrls(batch.map(file => file.path), 120);
            if (result.error) return json({ error: 'Unable to open the private ID photos. Please retry.' }, 503);
            const urls = new Map((result.data ?? []).filter(file => !file.error && file.path).map(file => [file.path, file.signedUrl]));
            for (const file of batch) file.url = urls.get(file.path) || null;
        }
        files.sort((a,b) => (b.uploaded_at || '').localeCompare(a.uploaded_at || ''));
        return json({ documents: files.map(({ path: _path, ...file }) => file), can_upload: !booking.archived_at && booking.status !== 'Cancelled' });
    } catch { return json({ error: 'Unable to load visitor IDs.' }, 503); }
}

export async function POST(request: NextRequest, { params }: Context) {
    const access = await requireStaff();
    if (access.response) return access.response;
    try {
        const { code } = await params;
        const { data: booking, error } = await access.supabase.from('facility_reservations')
            .select('id,reservation_type,status,archived_at').eq('reservation_code', code).maybeSingle();
        if (error) return json({ error: 'Unable to check the booking.' }, 503);
        if (!booking) return json({ error: 'Reservation not found.' }, 404);
        if (booking.reservation_type !== 'Visitor') return json({ error: 'IDs can only be added to visitor bookings here.' }, 400);
        if (booking.archived_at || booking.status === 'Cancelled') return json({ error: 'IDs cannot be added to archived or cancelled bookings.' }, 409);
        if (Number(request.headers.get('content-length')) > 2 * MAX_VISITOR_ID_BYTES + 65536) return json({ error: 'Each ID photo must be 5 MB or smaller.' }, 413);
        const form = await request.formData();
        const type = form.get('type');
        if (typeof type !== 'string' || !Object.hasOwn(visitorIdTypes, type)) return json({ error: 'Select a valid ID type.' }, 400);
        const front = form.get('front'), back = form.get('back');
        if (!(front instanceof File) || !front.size) return json({ error: 'Attach the front of the visitor’s ID.' }, 400);
        if (back !== null && !(back instanceof File)) return json({ error: 'Invalid back photo.' }, 400);
        const batch = randomUUID();
        const uploads: { path: string; bytes: Uint8Array; contentType: string }[] = [];
        // Validate both images before writing either side.
        for (const [side, file] of [['front', front], ['back', back]] as const) {
            if (!(file instanceof File) || !file.size) continue;
            if (file.size > MAX_VISITOR_ID_BYTES) return json({ error: `The ${side} photo must be 5 MB or smaller.` }, 400);
            const bytes = new Uint8Array(await file.arrayBuffer());
            let extension: string;
            try { extension = visitorIdExtension(bytes, file.type); }
            catch (e) { return json({ error: (e as Error).message }, 400); }
            uploads.push({ path: `${booking.id}/${type as VisitorIdType}--${side}--${batch}.${extension}`, bytes, contentType: file.type });
        }
        const bucket = access.supabase.storage.from(VISITOR_ID_BUCKET);
        try {
            for (const file of uploads) {
                const result = await bucket.upload(file.path, file.bytes, { contentType: file.contentType, upsert: false, cacheControl: '0' });
                if (result.error) throw result.error;
            }
            // Booking may have been cancelled or archived while the photos uploaded.
            const latest = await access.supabase.from('facility_reservations').select('id')
                .eq('id', booking.id).eq('reservation_type', 'Visitor').neq('status', 'Cancelled').is('archived_at', null).maybeSingle();
            if (latest.error || !latest.data) throw new Error('Booking changed during upload.');
        } catch {
            // Only clean up paths created for this upload attempt, never previous documents.
            const cleanup = await bucket.remove(uploads.map(file => file.path));
            return json({ error: cleanup.error ? 'The upload could not finish. Refresh the saved photos before retrying.' : 'Upload failed or the booking changed. Your previous IDs were kept. Please retry.' }, 503);
        }
        return json({ success: true }, 201);
    } catch { return json({ error: 'Unable to upload visitor IDs. Please retry.' }, 503); }
}
