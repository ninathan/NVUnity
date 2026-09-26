"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

// Server-side access is enforced by proxy; this handles already-open tabs.
export function StaffSessionWatcher() {
    const pathname = usePathname();
    useEffect(() => {
        const protectedPage = (pathname.startsWith("/AdminPage/") && pathname !== "/AdminPage/AdminLogin") ||
            pathname.startsWith("/SecurityPage/");
        if (!protectedPage) return;
        const supabase = createSupabaseBrowserClient();
        if (!supabase) {
            window.location.replace("/AdminPage/AdminLogin");
            return;
        }
        const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
            if (event === "SIGNED_OUT") window.location.replace("/AdminPage/AdminLogin");
        });
        function onPageShow(event: PageTransitionEvent) {
            if (event.persisted) window.location.reload();
        }
        window.addEventListener("pageshow", onPageShow);
        return () => {
            subscription.unsubscribe();
            window.removeEventListener("pageshow", onPageShow);
        };
    }, [pathname]);
    return null;
}
