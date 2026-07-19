import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, pruneExpiredRateLimitEntries } from "@/lib/rate-limit";

const API_ROUTE_PATTERN = /^\/api(?:\/|$)/;

export function middleware(request: NextRequest) {
    if (!API_ROUTE_PATTERN.test(request.nextUrl.pathname)) {
        return NextResponse.next();
    }

    pruneExpiredRateLimitEntries();

    const forwardedFor = request.headers.get("x-forwarded-for");
    const ip = forwardedFor?.split(",")[0]?.trim() || request.ip || "anonymous";
    const key = `${request.nextUrl.pathname}:${ip}`;
    const result = checkRateLimit(key);

    if (!result.allowed) {
        return NextResponse.json(
            {
                error: "Too many requests. Please try again later.",
            },
            {
                status: 429,
                headers: {
                    "Retry-After": Math.ceil((result.resetAt - Date.now()) / 1000).toString(),
                },
            },
        );
    }

    const response = NextResponse.next();
    response.headers.set("X-RateLimit-Limit", "60");
    response.headers.set("X-RateLimit-Remaining", result.remaining.toString());
    response.headers.set("X-RateLimit-Reset", result.resetAt.toString());

    return response;
}

export const config = {
    matcher: ["/api/:path*"],
};
