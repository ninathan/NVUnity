'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { createSupabaseBrowserClient } from '@/lib/supabase/browser';

export default function EmployeeLogin() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [visible, setVisible] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    async function submit(event: FormEvent) {
        event.preventDefault(); setBusy(true); setError('');
        const supabase = createSupabaseBrowserClient();
        if (!supabase) { setError('Sign-in is unavailable. Please contact your administrator.'); setBusy(false); return; }
        try {
            const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
            if (authError) throw new Error(authError.code === 'invalid_credentials'
                ? 'Email or password is incorrect. Use the original login email shown in Employee Accounts; changing the work email does not change the login.'
                : authError.code === 'email_not_confirmed' ? 'Your login email is not confirmed. Contact your administrator.'
                : authError.status === 429 ? 'Too many sign-in attempts. Please wait before trying again.'
                : 'Unable to connect to employee sign-in. Please try again later.');
            const response = await fetch('/api/employee/profile', { cache: 'no-store' });
            if (!response.ok) {
                const details = await response.json().catch(() => null);
                await supabase.auth.signOut({ scope: 'local' });
                throw new Error(details?.error || (response.status === 403 ? 'This account does not have active employee access. Contact your administrator.' : 'Employee access is unavailable. Please try again later.'));
            }
            window.location.replace('/EmployeePage');
        } catch (err) { setError(err instanceof Error ? err.message : 'Unable to sign in.'); }
        finally { setBusy(false); }
    }
    return <main className="flex min-h-dvh items-center justify-center bg-[#0B1F3A] p-5">
        <div className="w-full max-w-md rounded-2xl bg-white p-7 shadow-xl sm:p-9">
            <div className="mb-7 flex items-center gap-3"><Image src="/NVUnityLogo.png" alt="NVUnity" width={48} height={48} /><div><p className="text-xl font-bold text-[#0B1F3A]">NVUnity</p><p className="text-xs font-medium text-teal-700">Employee Portal</p></div></div>
            <h1 className="text-2xl font-bold text-[#0B1F3A]">Employee sign in</h1><p className="mt-2 text-sm text-slate-500">Access the service requests assigned to you.</p>
            <form onSubmit={submit} className="mt-6 space-y-4">
                {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
                <label className="block text-sm font-medium text-slate-700">Email<input autoComplete="username" type="email" required disabled={busy} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" value={email} onChange={e => setEmail(e.target.value)} /></label>
                <label className="block text-sm font-medium text-slate-700">Password<input autoComplete="current-password" type={visible ? 'text' : 'password'} required disabled={busy} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" value={password} onChange={e => setPassword(e.target.value)} /></label>
                <label className="flex items-center gap-2 text-xs text-slate-500"><input type="checkbox" checked={visible} onChange={e => setVisible(e.target.checked)} />Show password</label>
                <button disabled={busy} className="w-full rounded-lg bg-[#00C4A7] py-3 text-sm font-semibold text-[#0B1F3A] disabled:opacity-50">{busy ? 'Signing in…' : 'Sign in'}</button>
            </form>
            <p className="mt-5 text-xs leading-relaxed text-slate-500">Use the login account provided by your administrator. For access or password help, contact your HOA administrator.</p>
            <Link href="/AdminPage/AdminLogin" className="mt-5 block text-center text-sm font-medium text-teal-700">Admin / Security sign in</Link>
        </div>
    </main>;
}
