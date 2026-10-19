"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { Shield, Eye, EyeOff, Lock, Mail, AlertCircle, ChevronRight, Building2 } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { isNvunityEmail } from "@/lib/auth/emailDomain";

export default function AdminLoginPage() {
    const router = useRouter();
    const [supabase] = useState(() => createSupabaseBrowserClient());

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [rememberMe, setRememberMe] = useState(false);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    


    const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setError("");

        if (!supabase) {
            setError("Supabase is not configured. Check your environment variables and reload the app.");
            return;
        }

        if (!email || !password) {
            setError("Please enter your credentials to continue.");
            return;
        }

        if (!isNvunityEmail(email)) {
            setError("Only @nvunity email addresses can access this portal.");
            return;
        }

        setLoading(true);
        try {
            const { data, error: authError } = await supabase.auth.signInWithPassword({
                email,
                password,
            });

            if (authError) {
                setError(authError.message);
                return;
            }

            const user = data.user;

            if (!user) {
                setError("User not found. Please check your credentials.");
                return;
            }

            // check email
            if (!isNvunityEmail(data.user?.email ?? email)) {
                await supabase.auth.signOut();
                setError("Only @nvunity email addresses can access this portal.");
                return;
            }

            const {data: staff, error: staffError} = await supabase
                .from("admin_users")
                .select("id, auth_user_id, full_name, role, status")
                .eq("auth_user_id", user.id)
                .single();

            if (staffError || !staff) {
                await supabase.auth.signOut();
                setError("You do not have permission to access this portal.");
                return;
            }
            
            if (staff.status !== "Active") {
                await supabase.auth.signOut();
                setError("Your account is not active. Please contact the administrator.");
                return;
            }

            if (["Admin", "Super Admin"].includes(staff.role)) {
                router.replace("/AdminPage/AdminDashboard");
                return;
            }

            if (staff.role === "Security") {
                router.replace("/SecurityPage/SecurityDashboard");
                return;
            }

            await supabase.auth.signOut();
            setError("You do not have permission to access this portal.");

            // router.replace("/AdminPage/AdminDashboard");
        } catch {
            setError("Unable to sign in right now. Please try again.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex">
            {/* Left Brand Panel */}
            <div
                className="hidden lg:flex lg:w-[45%] flex-col justify-between p-12 relative overflow-hidden"
                style={{ background: "linear-gradient(160deg, #0B1F3A 0%, #0F2D54 60%, #0B1F3A 100%)" }}
            >
                {/* Geometric accent shapes */}
                <div
                    className="absolute top-0 right-0 w-80 h-80 rounded-full opacity-5"
                    style={{ background: "#00C4A7", transform: "translate(40%, -40%)" }}
                />
                <div
                    className="absolute bottom-0 left-0 w-64 h-64 rounded-full opacity-5"
                    style={{ background: "#00C4A7", transform: "translate(-30%, 30%)" }}
                />
                <div
                    className="absolute top-1/2 right-0 w-px h-32 opacity-10"
                    style={{ background: "linear-gradient(to bottom, transparent, #00C4A7, transparent)" }}
                />

                {/* Logo */}
                <div className="relative z-10">
                    <div className="flex items-center gap-3 mb-2">
                        <div
                            
                        >
                            <Image src="/NVUnityLogo.png" alt="NVUnity Logo" width={50} height={50} />

                        </div>
                        <div>
                            <span
                                className="font-display text-2xl font-bold tracking-tight"
                                style={{ color: "#F7F9FC", fontFamily: "'Plus Jakarta Sans', sans-serif" }}
                            >
                                NVUnity
                            </span>
                            <span
                                className="block text-xs font-medium tracking-widest uppercase"
                                style={{ color: "#00C4A7", fontFamily: "'DM Sans', sans-serif" }}
                            >
                                Staff Portal
                            </span>
                        </div>
                    </div>
                </div>

                {/* Hero content */}
                <div className="relative z-10 space-y-8">
                    <div>
                        <h2
                            className="text-4xl font-bold leading-tight mb-4"
                            style={{ color: "#F7F9FC", fontFamily: "'Plus Jakarta Sans', sans-serif" }}
                        >
                            Connected Living,<br />
                            <span style={{ color: "#00C4A7" }}>Smarter Community.</span>
                        </h2>
                        <p
                            className="text-base leading-relaxed"
                            style={{ color: "rgba(247,249,252,0.65)", fontFamily: "'DM Sans', sans-serif" }}
                        >
                            Manage service requests, facilities, vehicle access, and resident communications from one unified platform.
                        </p>
                    </div>

                    {/* Feature list */}
                    <div className="space-y-4">
                        {[
                            { icon: Building2, label: "Northview II HOA Management" },
                            { icon: Shield, label: "WCAG AA Accessible Interface" },
                            { icon: Lock, label: "Role-Based Access Control" },
                        ].map(({ icon: Icon, label }) => (
                            <div key={label} className="flex items-center gap-3">
                                <div
                                    className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
                                    style={{ background: "rgba(0,196,167,0.15)", border: "1px solid rgba(0,196,167,0.3)" }}
                                >
                                    <Icon className="w-4 h-4" style={{ color: "#00C4A7" }} />
                                </div>
                                <span
                                    className="text-sm"
                                    style={{ color: "rgba(247,249,252,0.75)", fontFamily: "'DM Sans', sans-serif" }}
                                >
                                    {label}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Footer note */}
                <p
                    className="relative z-10 text-xs"
                    style={{ color: "rgba(247,249,252,0.35)", fontFamily: "'DM Sans', sans-serif" }}
                >
                    © 2026 Northview II Homeowners Association Inc.
                </p>
            </div>

            {/* Right Login Panel */}
            <div
                className="flex-1 flex flex-col justify-center items-center px-6 py-12"
                style={{ background: "#F7F9FC" }}
            >
                <div className="w-full max-w-md">
                    {/* Mobile logo */}
                    <div className="flex lg:hidden items-center gap-3 mb-10 justify-center">
                        <div className="p-2.5 rounded-xl" style={{ background: "#0B1F3A" }}>
                            <Shield className="w-5 h-5" style={{ color: "#00C4A7" }} />
                        </div>
                        <span
                            className="font-bold text-xl"
                            style={{ color: "#0B1F3A", fontFamily: "'Plus Jakarta Sans', sans-serif" }}
                        >
                            NVUnity Admin
                        </span>
                    </div>

                    {/* Heading */}
                    <div className="mb-8">
                        <h1
                            className="text-3xl font-bold mb-2"
                            style={{ color: "#0B1F3A", fontFamily: "'Plus Jakarta Sans', sans-serif" }}
                        >
                            Welcome back
                        </h1>
                        <p
                            className="text-base"
                            style={{ color: "#94A3B8", fontFamily: "'DM Sans', sans-serif" }}
                        >
                            Sign in to your administrator account
                        </p>
                    </div>

                    {/* Error message */}
                    {error && (
                        <div
                            className="flex items-start gap-3 px-4 py-3 rounded-xl mb-6 text-sm"
                            style={{
                                background: "rgba(239,68,68,0.08)",
                                border: "1px solid rgba(239,68,68,0.2)",
                                color: "#EF4444",
                                fontFamily: "'DM Sans', sans-serif",
                            }}
                        >
                            <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                            <span>{error}</span>
                        </div>
                    )}

                    {/* Form */}
                    <form onSubmit={handleSubmit} className="space-y-5">
                        {/* Email */}
                        <div className="space-y-1.5">
                            <label
                                htmlFor="email"
                                className="block text-sm font-medium"
                                style={{ color: "#1E293B", fontFamily: "'DM Sans', sans-serif" }}
                            >
                                Email Address
                            </label>
                            <div className="relative">
                                <Mail
                                    className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4"
                                    style={{ color: "#94A3B8" }}
                                />
                                <input
                                    id="email"
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="Enter your email"
                                    className="w-full pl-10 pr-4 py-3 rounded-xl text-sm transition-all outline-none"
                                    style={{
                                        background: "#ffffff",
                                        border: "1.5px solid #E2E8F0",
                                        color: "#1E293B",
                                        fontFamily: "'DM Sans', sans-serif",
                                    }}
                                    onFocus={(e) => (e.target.style.borderColor = "#00C4A7")}
                                    onBlur={(e) => (e.target.style.borderColor = "#E2E8F0")}
                                    autoComplete="email"
                                />
                            </div>
                        </div>

                        {/* Password */}
                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                                <label
                                    htmlFor="password"
                                    className="block text-sm font-medium"
                                    style={{ color: "#1E293B", fontFamily: "'DM Sans', sans-serif" }}
                                >
                                    Password
                                </label>
                                <button
                                    type="button"
                                    className="text-xs font-medium transition-colors cursor-pointer"
                                    style={{ color: "#00C4A7", fontFamily: "'DM Sans', sans-serif" }}
                                >
                                    Forgot password?
                                </button>
                            </div>
                            <div className="relative">
                                <Lock
                                    className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4"
                                    style={{ color: "#94A3B8" }}
                                />
                                <input
                                    id="password"
                                    type={showPassword ? "text" : "password"}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="Enter your password"
                                    className="w-full pl-10 pr-12 py-3 rounded-xl text-sm transition-all outline-none"
                                    style={{
                                        background: "#ffffff",
                                        border: "1.5px solid #E2E8F0",
                                        color: "#1E293B",
                                        fontFamily: "'DM Sans', sans-serif",
                                    }}
                                    onFocus={(e) => (e.target.style.borderColor = "#00C4A7")}
                                    onBlur={(e) => (e.target.style.borderColor = "#E2E8F0")}
                                    autoComplete="current-password"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute right-3.5 top-1/2 -translate-y-1/2 transition-colors"
                                    style={{ color: "#94A3B8" }}
                                >
                                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                            </div>
                        </div>

                        {/* Remember me */}
                        <div className="flex items-center gap-3">
                            <button
                                type="button"
                                onClick={() => setRememberMe(!rememberMe)}
                                className="w-5 h-5 rounded flex items-center justify-center flex-shrink-0 transition-all"
                                style={{
                                    background: rememberMe ? "#00C4A7" : "#ffffff",
                                    border: rememberMe ? "1.5px solid #00C4A7" : "1.5px solid #E2E8F0",
                                }}
                            >
                                {rememberMe && (
                                    <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
                                        <path d="M1 4L3.5 6.5L9 1" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                    </svg>
                                )}
                            </button>
                            <span
                                className="text-sm"
                                style={{ color: "#64748B", fontFamily: "'DM Sans', sans-serif" }}
                            >
                                Keep me signed in for 30 days
                            </span>
                        </div>

                        {/* Submit */}
                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl font-semibold text-sm transition-all mt-2"
                            style={{
                                background: loading ? "rgba(0,196,167,0.6)" : "#00C4A7",
                                color: "#ffffff",
                                fontFamily: "'DM Sans', sans-serif",
                                boxShadow: loading ? "none" : "0 4px 16px rgba(0,196,167,0.35)",
                            }}
                        >
                            {loading ? (
                                <>
                                    <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                                    </svg>
                                    Signing in…
                                </>
                            ) : (
                                <>
                                    Sign In to Dashboard
                                    <ChevronRight className="w-4 h-4" />
                                </>
                            )}
                        </button>
                    </form>
                    <Link href="/EmployeePage/Login" className="mt-5 block text-center text-sm font-semibold text-teal-700">Employee sign in</Link>

                    {/* Security note */}
                    <div
                        className="flex items-center gap-2 mt-8 pt-6"
                        style={{ borderTop: "1px solid #E2E8F0" }}
                    >
                        <Lock className="w-3.5 h-3.5 flex-shrink-0" style={{ color: "#94A3B8" }} />
                        <p
                            className="text-xs leading-relaxed"
                            style={{ color: "#94A3B8", fontFamily: "'DM Sans', sans-serif" }}
                        >
                            Protected by 256-bit encryption. Unauthorized access is monitored and logged.
                        </p>
                    </div>

                    {/* Back link */}
                    <button
                        type="button"
                        onClick={() => router.push("/")}
                        className="mt-6 w-full text-center text-sm transition-colors"
                        style={{ color: "#94A3B8", fontFamily: "'DM Sans', sans-serif" }}
                    >
                        ← Back to Home
                    </button>

                    {/* Demo hint
                    <div
                        className="mt-4 px-4 py-3 rounded-xl text-xs"
                        style={{
                            background: "rgba(11,31,58,0.05)",
                            border: "1px dashed rgba(11,31,58,0.15)",
                            color: "#64748B",
                            fontFamily: "'JetBrains Mono', monospace",
                        }}
                    >
                        <span style={{ color: "#0B1F3A", fontWeight: 600 }}>Demo credentials</span>
                        <br />
                        Email: admin@nvunity.ph
                        <br />
                        Password: admin123
                    </div> */}
                </div>
            </div>
        </div>
    );
}
