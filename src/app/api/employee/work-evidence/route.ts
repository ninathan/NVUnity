import { NextRequest, NextResponse } from 'next/server';
import { requireEmployee } from '@/lib/auth/employee';
import { uuidPattern } from '@/lib/employees';
import { evidenceExtension } from '@/lib/workEvidence';

export async function POST(request: NextRequest) {
    const access = await requireEmployee('requests');
    if (access.response) return access.response;
    if (Number(request.headers.get('content-length')) > 6 * 1024 * 1024) return NextResponse.json({ error: 'Photo must be under 5 MB.' }, { status: 413 });
    const form = await request.formData();
    const id = String(form.get('request_id')), source = String(form.get('source')), file = form.get('file');
    if (!uuidPattern.test(id) || !['public', 'nv_admin'].includes(source) || !(file instanceof File) || file.size > 5242880) return NextResponse.json({ error: 'Choose a JPEG, PNG or WebP photo under 5 MB.' }, { status: 400 });
    const bytes = new Uint8Array(await file.arrayBuffer());
    const ext = evidenceExtension(bytes);
    if (!ext) return NextResponse.json({ error: 'Only JPEG, PNG and WebP photos are supported.' }, { status: 400 });
    const { data: tasks, error } = await access.supabase.rpc('get_employee_requests', { p_request_id: id, p_source: source });
    const task = tasks?.[0];
    if (error || !task || task.completed_at || ['completed', 'cancelled', 'canceled'].includes(task.status.toLowerCase())) return NextResponse.json({ error: 'This request is not available for work updates.' }, { status: 403 });
    const path = `${access.userId}/${task.assignment_id}/${crypto.randomUUID()}.${ext}`;
    const { error: uploadError } = await access.supabase.storage.from('employee-work-evidence').upload(path, bytes, { contentType: ext === 'jpg' ? 'image/jpeg' : `image/${ext}`, upsert: false });
    if (uploadError) return NextResponse.json({ error: 'Unable to upload photo. Check that the work-progress migration is installed.' }, { status: 400 });
    return NextResponse.json({ path }, { status: 201 });
}
