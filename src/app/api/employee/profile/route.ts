import { NextResponse } from 'next/server';
import { requireEmployee } from '@/lib/auth/employee';

export async function GET() {
    const access = await requireEmployee();
    if (access.response) return access.response;
    return NextResponse.json({ employee: access.profile }, { headers: { 'Cache-Control': 'private, no-store' } });
}
