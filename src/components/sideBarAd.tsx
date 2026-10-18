"use client";

import { LogoutButton } from "@/components/LogoutButton";
import Link from "next/link"
import { usePathname } from "next/navigation"
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { useEffect, useState } from "react";
import Image from "next/image"
import {
    LayoutGrid,
    FileText,
    AlertTriangle,
    Calendar,
    Activity,
    Car,
    Users,
    BarChart3,
    Megaphone,
    Settings,
    Shield,
} from "lucide-react";

interface NavItem {
    label: string;
    href: string;
    icon: React.ComponentType<{ className?: string }>
}

interface UserProfile {
    full_name: string;
    email: string;
    role: string;
}

const AdminNavItems: NavItem[] = [
    { label: "Dashboard", href: "/AdminPage/AdminDashboard", icon: LayoutGrid },
    { label: "Service Requests", href: "/AdminPage/AdminServiceReq", icon: FileText },
    { label: "Incident Reports", href: "/AdminPage/AdminIncidentRep", icon: AlertTriangle },
    { label: "Facility Bookings", href: "/AdminPage/AdminBooking", icon: Calendar },
    { label: "Facility Usage", href: "/AdminPage/AdminFacilityUsage", icon: Activity },
    { label: "Vehicle Monitoring", href: "/AdminPage/AdminVehicle", icon: Car },
    { label: "User Management", href: "/AdminPage/AdminUserMng", icon: Users },
    { label: "Employee Accounts", href: "/AdminPage/AdminEmployees", icon: Users },
    { label: "Reports & Analytics", href: "/AdminPage/AdminAnalytics", icon: BarChart3 },
    { label: "Audit Logs", href: "/AdminPage/AdminAuditLogs", icon: FileText },
    { label: "Announcements", href: "/AdminPage/AdminAnnounce", icon: Megaphone },
    { label: "Settings", href: "/AdminPage/AdminSettings", icon: Settings },
    { label: "Logout", href: "/AdminPage/AdminLogin", icon: Shield },
];

const SecurityNavItems: NavItem[] = [
    { label: "Dashboard", href: "/SecurityPage/SecurityDashboard", icon: LayoutGrid },
    { label: "Incident Reports", href: "/SecurityPage/SecurityICR", icon: AlertTriangle },
    { label: "Incident Logs", href: "/SecurityPage/SecurityIncidentRep", icon: AlertTriangle },
    { label: "Facility Usage", href: "/SecurityPage/SecurityFacilities", icon: Activity },
    { label: "Vehicle Monitoring", href: "/SecurityPage/SecurityVehicleMonitoring", icon: Car },
    { label: "Settings", href: "/SecurityPage/SecuritySettings", icon: Settings },
    { label: "Logout", href: "/AdminPage/AdminLogin", icon: Shield },
];

export const Sidebar = () => {
    const pathname = usePathname();
    const [supabase] = useState(() => createSupabaseBrowserClient());
    const [staff, setStaff] = useState<UserProfile | null>(null);



    useEffect(() => {
        const loadStaff = async () => {
            if (!supabase) return;

            const {
                data: { user },
            } = await supabase.auth.getUser();

            if (!user) {
                setStaff(null);
                return;
            }

            const { data, error } = await supabase
                .from("admin_users")
                .select("full_name, email, role")
                .eq("auth_user_id", user.id)
                .single();

            if (error) {
                console.error("Error fetching staff data:", error);
                return;
            }

            setStaff(data);
        };

        loadStaff();
    }, [supabase]);

    let navItems: NavItem[] = [];

    if (["Admin", "Super Admin"].includes(staff?.role || "")) {
        navItems = AdminNavItems;
    } else if (staff?.role?.toLowerCase() === "security") {
        navItems = SecurityNavItems;
    }

    return (
        <aside
            className="sticky top-0 flex h-dvh w-72 shrink-0 flex-col overflow-hidden border-r p-4 select-none"
            style={{
                background: "#0B1F3A", borderColor: "rgba(247, 249, 252, 0.05)",
            }}
        >
            {/* Top Section: Header & Navigation */}
            <div className="flex min-h-0 flex-1 flex-col gap-4">
                {/* Branding Logo Block */}
                <div className="flex shrink-0 items-center gap-3 px-2 py-3 border-b" style={{ borderColor: "rgba(247, 249, 252, 0.05)" }}>
                    <div
                        className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0"
                        style={{ background: "rgba(247, 249, 252, 0.1)" }}
                    >
                        <Image src="/NVUnityLogo.png" alt="NVUnity Logo" width={50} height={50} />
                    </div>
                    <div>
                        <span
                            className="block text-xl font-bold tracking-tight"
                            style={{ color: "#F7F9FC", fontFamily: "'Plus Jakarta Sans', sans-serif" }}
                        >
                            NVUnity
                        </span>
                        <span
                            className="block text-xs font-medium tracking-wide opacity-60"
                            style={{ color: "#F7F9FC", fontFamily: "'DM Sans', sans-serif" }}
                        >
                            {staff?.role === "Super Admin" ? "Super Admin Portal" : staff?.role === "Admin" ? "Admin Portal" : staff?.role === "Security" ? "Security Portal" : "Loading..."}
                        </span>
                    </div>
                </div>

                {/* Navigation Link List */}
                <nav aria-label="Portal navigation" className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain">
                    {navItems.map((item) => {
                        if (item.label === "Logout") return <LogoutButton key="logout" />;
                        const Icon = item.icon;
                        const isActive = pathname === item.href;

                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                aria-current={isActive ? "page" : undefined}
                                className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all group"
                                style={{
                                    background: isActive ? "#00C4A7" : "transparent",
                                    color: isActive ? "#0B1F3A" : "rgba(247, 249, 252, 0.75)",
                                    fontFamily: "'DM Sans', sans-serif",
                                }}
                            >
                                <Icon
                                    className={`w-5 h-5 transition-transform group-hover:scale-105 ${isActive ? "text-[#0B1F3A]" : "text-rgba(247, 249, 252, 0.6)"
                                        }`}
                                />
                                <span>{item.label}</span>
                            </Link>
                        );
                    })}
                </nav>
            </div>

            {/* Bottom Section: User Profile Card */}
            <div
                className="mt-4 shrink-0 pt-4 border-t flex items-center gap-3 px-2"
                style={{ borderColor: "rgba(247, 249, 252, 0.08)" }}
            >
                <div
                    className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0"
                    style={{ background: "#00C4A7", color: "#0B1F3A" }}
                >
                    {staff ? staff.full_name.charAt(0).toUpperCase() : "A"}
                </div>

                <div className="overflow-hidden">
                    <span
                        className="block text-sm font-semibold truncate"
                        style={{ color: "#F7F9FC", fontFamily: "'Plus Jakarta Sans', sans-serif" }}
                    >
                        {staff?.full_name ?? "Loading..."}
                    </span>
                    <span
                        className="block text-xs truncate opacity-50"
                        style={{ color: "#F7F9FC", fontFamily: "'DM Sans', sans-serif" }}
                    >
                        {staff?.email ?? "Loading..."}
                    </span>
                </div>
            </div>
        </aside>
    );
};
