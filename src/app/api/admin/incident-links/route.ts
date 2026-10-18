import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth/staff';
import { uuidPattern } from '@/lib/employees';
import { duplicateReasons, parseIncidentLink, type IncidentSummary, type IncidentLink } from '@/lib/incidentLinks';
const fields = 'id,incident_code,incident_type,location,location_coordinates,occurred_at,description,photos,status,archived_at';
function failure(error: { code?: string; message: string }) {
    const missing = ['42P01', 'PGRST202', 'PGRST205'].includes(error.code || '');
    return NextResponse.json({ error: missing ? 'Incident linking is not set up. Apply the linked incidents migration.' : error.message }, { status: missing ? 503 : error.code === '42501' ? 403 : error.code === '40001' ? 409 : error.code === 'P0002' ? 404 : 400 });
}
export async function GET(request: NextRequest) {
    const access = await requireStaff(['Admin', 'Security']);
    if (access.response) return access.response;
    const id = request.nextUrl.searchParams.get('id'), search = request.nextUrl.searchParams.get('search')?.trim() || '';
    if (!id || !uuidPattern.test(id) || search.length > 100) return NextResponse.json({ error: 'Invalid incident search.' }, { status: 400 });
    const { data: report, error } = await access.supabase.from('incident_reports').select(fields).eq('id', id).maybeSingle();
    if (error) return failure(error);
    if (!report) return NextResponse.json({ error: 'Incident not found.' }, { status: 404 });
    const { data: currentLink, error: linkError } = await access.supabase.from('incident_report_links').select('*').eq('incident_id', id).is('unlinked_at', null).maybeSingle();
    if (linkError) return failure(linkError);
    const primaryId = currentLink?.primary_incident_id || id;
    const links: IncidentLink[] = [];
    for (let offset = 0; ; offset += 500) {
        const { data, error } = await access.supabase.from('incident_report_links').select('*').or(`primary_incident_id.eq.${primaryId},incident_id.eq.${id}`).order('linked_at', { ascending: false }).order('id').range(offset, offset + 499);
        if (error) return failure(error);
        links.push(...(data || [])); if (!data || data.length < 500) break;
    }
    const groupIds = [...new Set([primaryId, ...links.filter(l => !l.unlinked_at).map(l => l.incident_id)])];
    const group: IncidentSummary[] = [];
    for (let offset = 0; offset < groupIds.length; offset += 100) {
        const { data, error } = await access.supabase.from('incident_reports').select(fields).in('id', groupIds.slice(offset, offset + 100));
        if (error) return failure(error); group.push(...(data || []));
    }
    const candidates: IncidentSummary[] = [];
    if (!currentLink && !report.archived_at && !['Completed', 'Cancelled'].includes(report.status)) {
        let query = access.supabase.from('incident_reports').select(fields).neq('id', id).is('archived_at', null).in('status', ['Received', 'In Progress']);
        if (search) query = query.ilike('incident_code', `%${search.replace(/[\\%_]/g, '\\$&')}%`);
        else {
            const occurred = Date.parse(report.occurred_at);
            if (Number.isFinite(occurred)) query = query.gte('occurred_at', new Date(occurred - 14400000).toISOString()).lte('occurred_at', new Date(occurred + 14400000).toISOString());
            else query = query.eq('id', id); // Unknown times need manual search.
        }
        const { data, error } = await query.order('occurred_at', { ascending: false }).limit(100);
        if (error) return failure(error); candidates.push(...(data || []));
    }
    const ids = candidates.map(c => c.id);
    let linkedIds = new Set<string>(), dismissedIds = new Set<string>();
    if (ids.length) {
        const [activeLinks, dismissals] = await Promise.all([
            access.supabase.from('incident_report_links').select('incident_id').in('incident_id', ids).is('unlinked_at', null),
            access.supabase.from('incident_duplicate_dismissals').select('first_id,second_id').or(`first_id.eq.${id},second_id.eq.${id}`).in('first_id', [id, ...ids]).in('second_id', [id, ...ids]),
        ]);
        if (activeLinks.error) return failure(activeLinks.error); if (dismissals.error) return failure(dismissals.error);
        linkedIds = new Set(activeLinks.data.map(l => l.incident_id));
        dismissedIds = new Set(dismissals.data.map(d => d.first_id === id ? d.second_id : d.first_id));
    }
    const suggestions = candidates.filter(c => !linkedIds.has(c.id) && !groupIds.includes(c.id) && (search || !dismissedIds.has(c.id)))
        .map(c => ({ ...c, reasons: duplicateReasons(report, c) })).filter(c => search || c.reasons.length)
        .sort((a, b) => b.reasons.length - a.reasons.length).slice(0, 20);
    return NextResponse.json({ canManage: ['Admin', 'Super Admin'].includes(access.actor.role), report, primary: group.find(r => r.id === primaryId), currentLink, related: group.filter(r => r.id !== primaryId), links, suggestions }, { headers: { 'Cache-Control': 'private, no-store' } });
}
export async function POST(request: NextRequest) {
    const access = await requireStaff();
    if (access.response) return access.response;
    let payload;
    try { payload = parseIncidentLink(await request.json()); } catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : 'Invalid link.' }, { status: 400 }); }
    const { data, error } = await access.supabase.rpc('manage_incident_link', payload);
    if (error) return failure(error);
    return NextResponse.json(data);
}
