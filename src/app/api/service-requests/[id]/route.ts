import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

export async function PATCH(req: Request, context: any) {
  const supabase = createSupabaseAdminClient();
  try {
    const body = await req.json();
    const { status } = body;

    if (!status) return NextResponse.json({ error: 'Missing status' }, { status: 400 });

    const params = await context.params;
    const id = params?.id;
    if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });

    // Try updating admin table first
    const { data, error } = await supabase
      .from('nv_admin.service_requests')
      .update({ status })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      // If admin update failed because not found, attempt to update public table
      // Map admin status to public status values
      const mapStatus = (s: string) => {
        if (s === 'in-progress') return 'In Progress';
        if (s === 'completed') return 'Completed';
        if (s === 'approved') return 'Completed';
        return 'Received';
      }
      const publicStatus = mapStatus(status as string);
      const { data: pubData, error: pubErr } = await supabase
        .from('service_requests')
        .update({ status: publicStatus })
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
