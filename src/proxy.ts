import { checkStaffSession } from '@/lib/auth/sessionTimeout';
import { isAdminRole } from '@/lib/auth/roles';
import { employeeAccessError } from '@/lib/auth/employeeAccessError';
import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit, pruneExpiredRateLimitEntries } from "@/lib/rate-limit";

const LOGIN = "/AdminPage/AdminLogin";

export async function proxy(request: NextRequest) {
    const pathname = request.nextUrl.pathname;
    const isApi = pathname === "/api" || pathname.startsWith("/api/");
    let response = NextResponse.next({ request });

    if (isApi) {
        pruneExpiredRateLimitEntries();
        const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "anonymous";
        const result = checkRateLimit(pathname + ":" + ip);
        if (!result.allowed) {
            return NextResponse.json({ error: "Too many requests. Please try again later." }, {
                status: 429,
                headers: { "Retry-After": String(Math.ceil((result.resetAt - Date.now()) / 1000)) },
            });
        }
        response.headers.set("X-RateLimit-Limit", "60");
        response.headers.set("X-RateLimit-Remaining", String(result.remaining));
        response.headers.set("X-RateLimit-Reset", String(result.resetAt));
    }

    const isAdmin = pathname === "/AdminPage" || pathname.startsWith("/AdminPage/");
    const isSecurity = pathname === "/SecurityPage" || pathname.startsWith("/SecurityPage/");
    const isAdminApi = pathname === "/api/admin" || pathname.startsWith("/api/admin/");
    const isEmployee = pathname === '/EmployeePage' || pathname.startsWith('/EmployeePage/');
    const isEmployeeApi = pathname === '/api/employee' || pathname.startsWith('/api/employee/');
    const employeeLogin = '/EmployeePage/Login';
    const isCancellationApi = pathname === "/api/admin/cancellation-requests" || pathname.startsWith("/api/admin/cancellation-requests/");
    // These incident APIs are shared by the Admin and Security portals.
    // Keep the allowlist exact so other employee/admin APIs stay protected.
    const incidentApiMethods: Record<string, string[]> = {
        '/api/admin/incident-responders': ['GET'],
        '/api/admin/incident-assignments': ['GET', 'POST'],
        '/api/admin/incident-updates': ['GET', 'PATCH'],
        '/api/admin/incident-links': ['GET'],
    };
    const isSharedIncidentApi = incidentApiMethods[pathname.replace(/\/$/, '')]?.includes(request.method) === true;
    if (pathname === LOGIN || pathname === LOGIN + "/" || pathname === employeeLogin || pathname === employeeLogin + '/'
        || (!isAdmin && !isSecurity && !isAdminApi && !isEmployee && !isEmployeeApi)) {
        return response;
    }

    function finish(nextResponse: NextResponse) {
        for (const cookie of response.cookies.getAll()) nextResponse.cookies.set(cookie);
        nextResponse.headers.set("Cache-Control", "private, no-store, max-age=0");
        return nextResponse;
    }
    function denied(status: number, destination = isEmployee || isEmployeeApi ? employeeLogin : LOGIN) {
        if (isApi) return finish(NextResponse.json({ error: status === 401 ? "Please sign in." : "Access denied." }, { status }));
        return finish(NextResponse.redirect(new URL(destination, request.url)));
    }

    try {
        const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
        const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
        if (!url || !key) return denied(401);
        const supabase = createServerClient(url, key, {
            cookies: {
                getAll: () => request.cookies.getAll(),
                setAll: (values) => {
                    const previousResponse = response;
                    values.forEach(({ name, value }) => request.cookies.set(name, value));
                    response = NextResponse.next({ request });
                    for (const cookie of previousResponse.cookies.getAll()) response.cookies.set(cookie);
                    for (const [name, value] of previousResponse.headers) {
                        if (name.startsWith("x-ratelimit-")) response.headers.set(name, value);
                    }
                    values.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
                },
            },
        });
        const { data: { user }, error } = await supabase.auth.getUser();
        if (error || !user) return denied(401);

        if (isEmployee || isEmployeeApi) {
            const { data: employee, error: employeeError } = await supabase.rpc('get_employee_portal_profile');
            if (employeeError) return finish(NextResponse.json({ error: employeeAccessError(employeeError.code) }, { status: 503 }));
            if (!employee) return denied(403, employeeLogin + '?reason=access');
            return finish(response);
        }

        const { data: staff, error: staffError } = await createSupabaseAdminClient()
            .from("admin_users").select("role, status").eq("auth_user_id", user.id).single();
        if (staffError || !staff || staff.status !== "Active") return denied(403);
        if (!isAdminRole(staff.role) && staff.role !== "Security") return denied(403);

        const sessionState = await checkStaffSession(supabase);
        if (sessionState.status !== 200) {
            if (sessionState.status === 503) return finish(NextResponse.json({ error: sessionState.error }, { status: 503 }));
            return denied(401, LOGIN + '?reason=timeout');
        }
        const expectedRole = isSecurity ? "Security" : "Admin";
        if (!isCancellationApi && !isSharedIncidentApi && staff.role !== expectedRole && !(expectedRole === "Admin" && isAdminRole(staff.role))) {
            return denied(403, isAdminRole(staff.role) ? "/AdminPage/AdminDashboard" : "/SecurityPage/SecurityDashboard");
        }
        return finish(response);
    } catch (error) {
        console.error("Session verification failed:", error);
        return denied(401);
    }
}

export const config = {
    matcher: ["/api/:path*", "/AdminPage/:path*", "/SecurityPage/:path*", "/EmployeePage/:path*"],
};
