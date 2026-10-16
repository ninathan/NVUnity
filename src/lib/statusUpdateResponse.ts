import { NextResponse } from 'next/server';
export function statusUpdateError(error: { code?: string; message: string }) {
    const missing = ['PGRST202', 'PGRST205', '42P01'].includes(error.code || '');
    return NextResponse.json({ error: missing ? 'Work progress setup is incomplete. Apply the work-progress migrations for this task type (including incident work progress for responders).'
        : error.code === '23505' ? 'An update is already awaiting admin verification.' : error.message },
    { status: missing ? 503 : error.code === '42501' ? 403 : error.code === 'P0002' ? 404 : ['40001', '23505'].includes(error.code || '') ? 409 : 400 });
}
