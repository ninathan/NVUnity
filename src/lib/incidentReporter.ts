import type { SupabaseClient } from "@supabase/supabase-js";

export async function resolveReporterLabels(supabase: SupabaseClient, userIds: string[]) {
    const ids = Array.from(new Set(userIds));
    const labels = new Map<string, string>();
    if (!ids.length) return labels;

    // Account management updates this table; Auth metadata may still contain an older name.
    const { data: accounts, error } = await supabase.from("admin_users")
        .select("auth_user_id, full_name").in("auth_user_id", ids);
    if (error) throw error;
    for (const account of accounts ?? []) {
        const name = typeof account.full_name === "string" ? account.full_name.trim() : "";
        if (name) labels.set(account.auth_user_id, name);
    }

    // Mobile-only accounts may not have an admin_users profile.
    await Promise.all(ids.filter(id => !labels.has(id)).map(async id => {
        let label = id.slice(0, 8);
        try {
            const { data, error: authError } = await supabase.auth.admin.getUserById(id);
            if (!authError && data.user) {
                const name = data.user.user_metadata?.full_name;
                label = typeof name === "string" && name.trim() ? name.trim() : data.user.email || label;
            }
        } catch {
            // Keep a stable label when a fallback account is unavailable.
        }
        labels.set(id, label);
    }));
    return labels;
}

export async function resolveReporterLabel(supabase: SupabaseClient, createdBy: string | null) {
    if (!createdBy) return "System / mobile app";
    const labels = await resolveReporterLabels(supabase, [createdBy]);
    return labels.get(createdBy) ?? createdBy.slice(0, 8);
}
