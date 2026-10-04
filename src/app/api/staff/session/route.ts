import { NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth/staff';

export async function GET() {
    const access = await requireStaff(['Admin', 'Security']);
    if (access.response) return access.response;
    return NextResponse.json(access.sessionState, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: Request) {
    if (request.headers.get('origin') !== new URL(request.url).origin) {
        return NextResponse.json({ error: 'Invalid origin.' }, { status: 403 });
    }
    const access = await requireStaff(['Admin', 'Security'], true);
    if (access.response) return access.response;
    return NextResponse.json(access.sessionState, { headers: { 'Cache-Control': 'no-store' } });
}
