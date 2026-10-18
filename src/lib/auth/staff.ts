import { checkStaffSession } from '@/lib/auth/sessionTimeout';
import { allowsStaffRole } from '@/lib/auth/roles';
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function requireStaff(allowedRoles: string[] = ["Admin"], activity = false) {
    const cookieStore = await cookies();
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) throw new Error("Supabase is not configured.");
    const auth = createServerClient(url, key, {
        cookies: {
            getAll: () => cookieStore.getAll(),
            setAll: (values) => values.forEach(({ name, value, options }) => cookieStore.set(name, value, options)),
        },
    });
    const { data: { user }, error } = await auth.auth.getUser();
    if (error || !user) {
        return { response: NextResponse.json({ error: "Please sign in." }, { status: 401 }) };
    }
    const admin = createSupabaseAdminClient();
    const { data: staff, error: staffError } = await admin.from("admin_users")
        .select("full_name, role, status").eq("auth_user_id", user.id).single();
    if (staffError || !staff || staff.status !== "Active" || !allowsStaffRole(staff.role, allowedRoles)) {
        return { response: NextResponse.json({ error: "You do not have permission for this action." }, { status: 403 }) };
    }
    const sessionState = await checkStaffSession(auth, activity);
    if (sessionState.status !== 200) {
        return { response: NextResponse.json({ error: sessionState.error }, { status: sessionState.status }) };
    }
    const actor = { id: user.id, name: String(staff.full_name), role: String(staff.role) };
    return { actor, sessionState, supabase: createSupabaseAdminClient(actor) };
}
