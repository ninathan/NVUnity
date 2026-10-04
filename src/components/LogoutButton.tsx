"use client";

import { useState } from "react";
import { Shield } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

export function LogoutButton() {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    async function logout() {
        setBusy(true);
        setError("");
        try {
            const supabase = createSupabaseBrowserClient();
            if (!supabase) throw new Error("Unable to connect. Please reload and try again.");
            const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
            if (signOutError) throw signOutError;
            // A full navigation discards cached protected routes in this tab.
            window.location.replace("/AdminPage/AdminLogin");
        } catch {
            setError("Unable to log out. Please try again.");
            setBusy(false);
        }
    }

    return (
        <div>
            <button type="button" onClick={() => void logout()} disabled={busy}
                className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-white/75 transition hover:bg-white/10 disabled:opacity-50">
                <Shield className="h-5 w-5" />
                {busy ? "Logging out…" : "Logout"}
            </button>
            {error && <p role="alert" className="px-4 py-2 text-xs text-red-300">{error}</p>}
        </div>
    );
}
