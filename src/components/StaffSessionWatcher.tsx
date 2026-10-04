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
        let stopped = false;
        let pending = false;
        let lastSent = 0;
        let expiresAt = 0;
        let loggingOut = false;
        async function logout() {
            if (loggingOut || stopped) return;
            loggingOut = true;
            try { await supabase!.auth.signOut({ scope: 'local' }); }
            finally { window.location.replace('/AdminPage/AdminLogin?reason=timeout'); }
        }
        async function check(activity = false) {
            if (pending || stopped || loggingOut) return;
            pending = true;
            try {
                const response = await fetch('/api/staff/session', {
                    method: activity ? 'POST' : 'GET', cache: 'no-store',
                });
                if (stopped) return;
                if (response.status === 401 || response.status === 403) { void logout(); return; }
                if (!response.ok) throw new Error('Session check unavailable');
                const data = await response.json();
                expiresAt = Date.parse(data.expires_at);
            } catch {
                if (expiresAt && Date.now() >= expiresAt) void logout();
            } finally { pending = false; }
        }
        function onActivity(event: Event) {
            if (!event.isTrusted || document.visibilityState !== 'visible') return;
            if (pending || Date.now() - lastSent < 15_000) return;
            lastSent = Date.now();
            void check(true);
        }
        const activityEvents = ['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchstart'];
        activityEvents.forEach(name => window.addEventListener(name, onActivity, { passive: true }));
        function onVisibility() { if (document.visibilityState === 'visible') void check(); }
        document.addEventListener('visibilitychange', onVisibility);
        const interval = window.setInterval(() => void check(), 15_000);
        void check();
        const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
            if (event === "SIGNED_OUT") window.location.replace("/AdminPage/AdminLogin");
        });
        function onPageShow(event: PageTransitionEvent) {
            if (event.persisted) window.location.reload();
        }
        window.addEventListener("pageshow", onPageShow);
        return () => {
            stopped = true;
            clearInterval(interval);
            activityEvents.forEach(name => window.removeEventListener(name, onActivity));
            document.removeEventListener('visibilitychange', onVisibility);
            subscription.unsubscribe();
            window.removeEventListener("pageshow", onPageShow);
        };
    }, [pathname]);
    return null;
}
