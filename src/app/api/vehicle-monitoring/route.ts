import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
    // Vehicle monitoring API is intentionally disabled.
    return NextResponse.json({ error: "Vehicle monitoring is commented out." }, { status: 503 });
}

export async function POST(request: NextRequest) {
    // Vehicle monitoring API is intentionally disabled.
    return NextResponse.json({ error: "Vehicle monitoring is commented out." }, { status: 503 });
}