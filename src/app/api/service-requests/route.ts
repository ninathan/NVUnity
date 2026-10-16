import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { requireStaff } from '@/lib/auth/staff';

export async function GET(req: Request) {
  const access = await requireStaff(['Admin', 'Security']);
  if (access.response) return access.response;
  const archiveView = new URL(req.url).searchParams.get('archived') === 'true';
  if (archiveView) {
    const auth = await requireStaff();
    if (auth.response) return auth.response;
  }
  const supabase = createSupabaseAdminClient();

  try {
    // Fetch admin-owned requests
    const adminQuery = supabase.schema('nv_admin').from('service_requests').select('*');
    const publicQuery = supabase.from('service_requests').select('*');
    const [{ data: adminData, error: adminErr }, { data: publicData, error: publicErr }] = await Promise.all([
      (archiveView ? adminQuery.not('archived_at', 'is', null) : adminQuery.is('archived_at', null)).order('created_at', { ascending: false }),
      (archiveView ? publicQuery.not('archived_at', 'is', null) : publicQuery.is('archived_at', null)).order('created_at', { ascending: false })
    ]);

    if (adminErr) console.warn('nv_admin fetch error', adminErr.message);
    if (publicErr) console.warn('public fetch error', publicErr.message);
    if (publicErr) return NextResponse.json({ error: 'Service requests unavailable. Check the retention migration.' }, { status: 503 });

    const normalizePublicStatus = (status: string | null | undefined) => {
      const value = String(status ?? '').trim();
      if (!value) return 'Pending';

      const normalized = value.toLowerCase();
      if (normalized === 'in progress' || normalized === 'in-progress') return 'In-Progress';
      if (normalized === 'received' || normalized === 'pending') return 'Pending';
      if (normalized === 'completed') return 'Completed';
      if (normalized === 'approved') return 'Approved';

      return value;
    };

    const normalizePublicPriority = (priority: string | null | undefined) => {
      const value = String(priority ?? '').trim();
      if (!value) return 'Medium';

      const normalized = value.toLowerCase();
      if (normalized === 'urgent' || normalized === 'high') return 'High';
      if (normalized === 'normal' || normalized === 'medium') return 'Medium';
      if (normalized === 'low' || normalized === 'minor') return 'Low';

      return value;
    };

    const normalizePublic = (row: any) => ({
      source: 'public',
      closed_at: row.closed_at ?? null,
      retention_expires_at: row.retention_expires_at ?? null,
      retention_hold: row.retention_hold ?? false,
      archived_at: row.archived_at ?? null,
      id: row.id,
      request_code: row.request_code,
      request_type: row.category,
      description: row.description,
      // mobile app stores unit in `location`, so expose it as unit_number
      unit_number: row.location || null,
      // try common contact fields for resident name
      resident_name: row.resolved_resident_name || row.requester_name || row.contact_name || row.contact || null,
      priority: normalizePublicPriority(row.priority),
      status: normalizePublicStatus(row.status),
      cancellation_reason: row.cancellation_reason ?? null,
      photos: row.photos || [],
      created_at: row.created_at
    });

    let normalizedPublic: any[] = [];
    if (Array.isArray(publicData)) {
      // collect created_by ids and fetch admin user names
      const createdByIds = Array.from(new Set(publicData.map((r: any) => r.created_by).filter(Boolean)));
      let userMap: Record<string, string> = {};
      if (createdByIds.length > 0) {
        const { data: users, error: usersErr } = await supabase.from('admin_users').select('auth_user_id, full_name').in('auth_user_id', createdByIds as string[]);
        if (!usersErr && Array.isArray(users)) {
          users.forEach((u: any) => { userMap[u.auth_user_id] = u.full_name });
        }
      }

      normalizedPublic = publicData.map((row: any) => normalizePublic({ ...row, resolved_resident_name: userMap[row.created_by] }));

      // Resolve photo paths to public URLs using Supabase Storage when possible
      for (const row of normalizedPublic) {
        if (!row.photos || !Array.isArray(row.photos)) continue;
        const resolved: string[] = [];
        for (const p of row.photos) {
          try {
            if (!p) continue;
            if (typeof p === 'string') {
              if (p.startsWith('http://') || p.startsWith('https://')) { resolved.push(p); continue; }
              // strip leading slashes
              const path = p.replace(/^\/+/, '');
              const { data: urlData } = supabase.storage.from('service-requests').getPublicUrl(path);
              if (urlData && urlData.publicUrl) { resolved.push(urlData.publicUrl); continue; }
              const base = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '';
              if (base) { resolved.push(`${base.replace(/\/$/, '')}/storage/v1/object/public/service-requests/${encodeURIComponent(path)}`); continue; }
              resolved.push(path);
            } else if (typeof p === 'object') {
              if (p.url && typeof p.url === 'string') { resolved.push(p.url); continue; }
              const path = p.path || p.name || p.key || p.filePath || p.filename;
              if (path) {
                const clean = String(path).replace(/^\/+/, '');
                const { data: urlData } = supabase.storage.from('service-requests').getPublicUrl(clean);
                if (urlData && urlData.publicUrl) { resolved.push(urlData.publicUrl); continue; }
                const base = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '';
                if (base) { resolved.push(`${base.replace(/\/$/, '')}/storage/v1/object/public/service-requests/${encodeURIComponent(clean)}`); continue; }
                resolved.push(String(path));
              }
            }
          } catch (e) {
            // ignore per-photo errors
          }
        }
        row.photos = resolved;
      }
    }
    const normalizedAdmin = Array.isArray(adminData) ? adminData.map((r: any) => ({
      source: 'nv_admin',
      closed_at: r.closed_at ?? null,
      retention_expires_at: r.retention_expires_at ?? null,
      retention_hold: r.retention_hold ?? false,
      archived_at: r.archived_at ?? null,
      photos: r.photos || [],
      id: r.id,
      request_code: r.request_code,
      request_type: r.request_type,
      description: r.description,
      resident_name: r.resident_name,
      unit_number: r.unit_number,
      priority: r.priority,
      status: r.status,
      cancellation_reason: r.cancellation_reason ?? null,
      created_at: r.created_at
    })) : [];

    // Merge and sort by created_at desc
    const merged = [...normalizedAdmin, ...normalizedPublic]
      .filter(row => archiveView ? Boolean(row.archived_at) : !row.archived_at)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    return NextResponse.json(merged);
  } catch (err: any) {
    return NextResponse.json({ error: err.message || String(err) }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const access = await requireStaff();
  if (access.response) return access.response;
  const supabase = createSupabaseAdminClient();
  try {
    const body = await req.json();
    const { request_code, request_type, description, resident_name, unit_number, priority } = body;
    const { data, error } = await supabase.schema('nv_admin').from('service_requests').insert([
      { request_code, request_type, description, resident_name, unit_number, priority }
    ]).select().single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json(data);
  } catch (err: any) {
    return NextResponse.json({ error: err.message || String(err) }, { status: 500 });
  }
}
