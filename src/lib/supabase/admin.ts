import { createClient } from "@supabase/supabase-js";

export function createSupabaseAdminClient(actor?: { id: string; name: string; role: string }) {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
        throw new Error("Missing Supabase admin environment variables.");
    }

    return createClient(supabaseUrl, serviceRoleKey, {
        global: { headers: actor ? { "x-audit-actor": Buffer.from(JSON.stringify(actor), "utf8").toString("base64") } : {} },
        auth: {
            autoRefreshToken: false,
            persistSession: false,
        },
    });
}
