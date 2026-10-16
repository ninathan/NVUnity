'use client';

import Link from 'next/link';
import { employeePortalAccess } from '@/lib/employeePortal';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { createSupabaseBrowserClient } from '@/lib/supabase/browser';

export default function EmployeeNavigation({ name, specializations }: { name: string; specializations: string[] }) {
    const pathname = usePathname();
    const access = employeePortalAccess(specializations);
    const links = [...(access.requests ? [['Service requests', '/EmployeePage/Requests']] : []), ...(access.incidents ? [['Incident reports', '/EmployeePage/Incidents']] : []), ['My profile', '/EmployeePage/Profile']];
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    useEffect(() => {
        let stopped = false, pending = false;
        const supabase = createSupabaseBrowserClient();
        async function check() {
            if (pending || stopped) return;
            pending = true;
            try {
                const response = await fetch('/api/employee/profile', { cache: 'no-store' });
                if (!stopped && [401, 403].includes(response.status)) window.location.replace('/EmployeePage/Login?reason=access');
            } finally { pending = false; }
        }
        const verify = () => { void check().catch(() => {}); };
        const interval = window.setInterval(verify, 30000);
        window.addEventListener('focus', verify);
        const subscription = supabase?.auth.onAuthStateChange(event => { if (event === 'SIGNED_OUT') window.location.replace('/EmployeePage/Login'); });
        function restored(event: PageTransitionEvent) { if (event.persisted) window.location.reload(); }
        window.addEventListener('pageshow', restored);
        verify();
        return () => { stopped = true; clearInterval(interval); window.removeEventListener('focus', verify); window.removeEventListener('pageshow', restored); subscription?.data.subscription.unsubscribe(); };
    }, []);
    async function logout() {
        setBusy(true); setError('');
        try {
            const supabase = createSupabaseBrowserClient();
            if (!supabase) throw new Error();
            const { error } = await supabase.auth.signOut({ scope: 'local' });
            if (error) throw error;
            window.location.replace('/EmployeePage/Login');
        } catch { setError('Unable to sign out. Please retry.'); setBusy(false); }
    }
    return <header className="bg-[#0B1F3A] text-white"><div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-5">
        <div><p className="text-xl font-bold">NVUnity <span className="text-sm font-normal text-teal-300">Employee Portal</span></p><p className="mt-1 text-xs text-slate-300">{name}</p></div>
        <nav aria-label="Employee navigation" className="flex flex-wrap items-center gap-2">{links.map(([label, href]) => <Link key={href} href={href} aria-current={pathname.startsWith(href) ? 'page' : undefined} className={`rounded-lg px-3 py-2 text-sm ${pathname.startsWith(href) ? 'bg-[#00C4A7] font-semibold text-[#0B1F3A]' : 'hover:bg-white/10'}`}>{label}</Link>)}<button disabled={busy} onClick={() => void logout()} className="rounded-lg px-3 py-2 text-sm hover:bg-white/10 disabled:opacity-50">{busy ? 'Signing out…' : 'Sign out'}</button></nav>
        {error && <p role="alert" className="w-full text-sm text-red-200">{error}</p>}
    </div></header>;
}
