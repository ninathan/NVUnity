import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

export async function PATCH(req: Request, context: any) {
  const supabase = createSupabaseAdminClient();
  try {
    const body = await req.json();
    const { status, priority } = body;

    const hasStatus = typeof status === 'string' && status.trim().length > 0;
    const hasPriority = typeof priority === 'string' && priority.trim().length > 0;

    if (!hasStatus && !hasPriority) {
      return NextResponse.json({ error: 'Missing status or priority' }, { status: 400 });
    }

    const params = await context.params;
    const id = params?.id;
    if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });

    const mapStatus = (s: string) => {
      const value = s.trim();
      const normalized = value.toLowerCase();
      if (normalized === 'pending' || normalized === 'received') return 'Received';
      if (normalized === 'in-progress' || normalized === 'in progress') return 'In Progress';
      if (normalized === 'completed') return 'Completed';
      if (normalized === 'approved') return 'Completed';
      return 'Received';
    };

    const mapPriority = (p: string) => {
      const value = p.trim();
      const normalized = value.toLowerCase();
      if (normalized === 'high' || normalized === 'urgent') return 'urgent';
      if (normalized === 'medium' || normalized === 'normal') return 'normal';
      if (normalized === 'low' || normalized === 'minor') return 'low';
      return 'normal';
    };

    const adminPayload: Record<string, string> = {};
    if (hasStatus) adminPayload.status = status.trim();
    if (hasPriority) adminPayload.priority = mapPriority(priority);

    const { data, error } = await supabase
      .from('nv_admin.service_requests')
      .update(adminPayload)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      const publicPayload: Record<string, string> = {};
      if (hasStatus) publicPayload.status = mapStatus(status);
      if (hasPriority) publicPayload.priority = mapPriority(priority);

      const { data: pubData, error: pubErr } = await supabase
        .from('service_requests')
        .update(publicPayload)
        .eq('id', id)
        .select()
        .single();

      if (pubErr) return NextResponse.json({ error: pubErr.message || error.message }, { status: 500 });
      return NextResponse.json(pubData);
    }

    return NextResponse.json(data);
  } catch (err: any) {
    return NextResponse.json({ error: err.message || String(err) }, { status: 500 });
  }
}

export async function GET(_req: Request, context: any) {
  const supabase = createSupabaseAdminClient();
  const params = await context.params;
  const id = params?.id;
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });
  const { data, error } = await supabase.from('nv_admin.service_requests').select('*').eq('id', id).single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}
