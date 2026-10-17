"use client";

import React, { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
    Car,
    Lock,
    Mail,
    PencilLine,
    Plus,
    RefreshCw,
    Trash2,
    User,
    UserPlus,
    X,
} from "lucide-react";
import VehicleVerificationModal from "@/components/VehicleVerificationModal";
import { Sidebar } from "@/components/sideBarAd";
import { searchBar as Searchbar } from "@/components/searchBar";
import { InfoCard } from "@/components/infoCard";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { isNvunityEmail } from "@/lib/auth/emailDomain";

type AdminUser = {
    id: string;
    auth_user_id: string;
    full_name: string;
    unit: string;
    email: string;
    phone: string;
    role: string;
    status: "Active" | "Inactive";
    created_at: string;
};

type UserFormState = {
    fullName: string;
    unit: string;
    email: string;
    phone: string;
    role: string;
    password: string;
    status: "Active" | "Inactive";
};

const emptyFormState: UserFormState = {
    fullName: "",
    unit: "",
    email: "",
    phone: "",
    role: "Resident",
    password: "",
    status: "Active",
};

const statusStyles = {
    Active: { bg: "bg-[#C0E9E7]", text: "text-[#39B24B]", dot: "bg-[#39B24B]" },
    Inactive: { bg: "bg-[#F3F4F6]", text: "text-[#64748B]", dot: "bg-[#94A3B8]" },
};

const roleOptions = ["Resident", "Security", "Maintenance", "Admin"];

const AdminUserMngPage = () => {
    const router = useRouter();
    const [supabase] = useState(() => createSupabaseBrowserClient());
    const [checkingAuth, setCheckingAuth] = useState(true);
    const [users, setUsers] = useState<AdminUser[]>([]);
    const [loadingUsers, setLoadingUsers] = useState(false);
    const [saving, setSaving] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [accountGroup, setAccountGroup] = useState<"residents" | "staff" | "all">("residents");
    const [pageError, setPageError] = useState("");
    const [formError, setFormError] = useState("");
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingUserId, setEditingUserId] = useState<string | null>(null);
    const [formState, setFormState] = useState<UserFormState>(emptyFormState);
    const [vehicleResident, setVehicleResident] = useState<AdminUser | null>(null);
    const [adminEmail, setAdminEmail] = useState("");

    const loadUsers = async () => {
        setLoadingUsers(true);
        setPageError("");

        try {
            const response = await fetch("/api/admin/users", {
                cache: "no-store",
            });
            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Unable to load users.");
            }

            setUsers(data.users ?? []);
        } catch (error) {
            const message = error instanceof Error ? error.message : "Unable to load users.";
            setPageError(message);
        } finally {
            setLoadingUsers(false);
        }
    };

    useEffect(() => {
        if (!supabase) {
            return;
        }

        let mounted = true;

        const verifySession = async () => {
            const { data } = await supabase.auth.getSession();

            if (!mounted) {
                return;
            }

            if (!data.session || !isNvunityEmail(data.session.user.email ?? "")) {
                await supabase.auth.signOut();
                router.replace("/AdminPage/AdminLogin");
                return;
            }

            setAdminEmail(data.session.user.email ?? "");
            setCheckingAuth(false);
        };

        verifySession();

        return () => {
            mounted = false;
        };
    }, [router, supabase]);

    useEffect(() => {
        if (!supabase || checkingAuth) {
            return;
        }

        let mounted = true;

        void (async () => {
            if (!mounted) {
                return;
            }

            await loadUsers();
        })();

        return () => {
            mounted = false;
        };
    }, [checkingAuth, supabase]);

    const filteredUsers = useMemo(() => {
        const normalizedQuery = searchQuery.trim().toLowerCase();

        return users.filter((user) => {
            const role = user.role.trim().toLowerCase();
            const matchesGroup = accountGroup === "all"
                || (accountGroup === "residents" && role === "resident")
                || (accountGroup === "staff" && ["admin", "security"].includes(role));
            return matchesGroup && [user.full_name, user.unit, user.email, user.phone, user.role, user.status, user.created_at]
                .join(" ")
                .toLowerCase()
                .includes(normalizedQuery);
        });
    }, [searchQuery, users, accountGroup]);

    const metrics = useMemo(() => {
        const totalUsers = users.length;
        const activeUsers = users.filter((user) => user.status === "Active").length;
        const newUsersThisMonth = users.filter((user) => {
            const createdAt = new Date(user.created_at);
            const now = new Date();
            return (
                createdAt.getMonth() === now.getMonth() &&
                createdAt.getFullYear() === now.getFullYear()
            );
        }).length;
        const residentUsers = users.filter((user) => user.role.toLowerCase() === "resident").length;

        return {
            totalUsers,
            activeUsers,
            newUsersThisMonth,
            residentUsers,
        };
    }, [users]);

    const openCreateModal = () => {
        setEditingUserId(null);
        setFormState(emptyFormState);
        setFormError("");
        setIsModalOpen(true);
    };

    const openEditModal = (user: AdminUser) => {
        setEditingUserId(user.id);
        setFormState({
            fullName: user.full_name,
            unit: user.unit,
            email: user.email,
            phone: user.phone,
            role: user.role,
            password: "",
            status: user.status,
        });
        setFormError("");
        setIsModalOpen(true);
    };

    const closeModal = () => {
        setIsModalOpen(false);
        setEditingUserId(null);
        setFormState(emptyFormState);
        setFormError("");
    };

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setFormError("");

        if (!supabase) {
            setFormError("Supabase is not configured.");
            return;
        }

        if (!formState.fullName || !formState.unit || !formState.email || !formState.phone || !formState.role) {
            setFormError("Please complete all required fields.");
            return;
        }

        if (formState.role === "Admin" && !isNvunityEmail(formState.email)) {
            setFormError("Admin accounts must use an @nvunity email address.");
            return;
        }

        if (!editingUserId && formState.password.length < 8) {
            setFormError("Password must be at least 8 characters.");
            return;
        }

        setSaving(true);

        try {
            const response = await fetch("/api/admin/users", {
                method: editingUserId ? "PATCH" : "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify(
                    editingUserId
                        ? {
                              id: editingUserId,
                              fullName: formState.fullName,
                              unit: formState.unit,
                              email: formState.email,
                              phone: formState.phone,
                              role: formState.role,
                              status: formState.status,
                              ...(formState.password ? { password: formState.password } : {}),
                          }
                        : {
                              fullName: formState.fullName,
                              unit: formState.unit,
                              email: formState.email,
                              phone: formState.phone,
                              role: formState.role,
                              password: formState.password,
                              status: formState.status,
                          },
                ),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Unable to save user.");
            }

            closeModal();
            await loadUsers();
        } catch (error) {
            const message = error instanceof Error ? error.message : "Unable to save user.";
            setFormError(message);
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (userId: string) => {
        if (!window.confirm("Delete this user account? This cannot be undone.")) {
            return;
        }

        try {
            const response = await fetch(`/api/admin/users?id=${encodeURIComponent(userId)}`, {
                method: "DELETE",
            });
            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Unable to delete user.");
            }

            await loadUsers();
        } catch (error) {
            const message = error instanceof Error ? error.message : "Unable to delete user.";
            setPageError(message);
        }
    };

    const handleToggleStatus = async (user: AdminUser) => {
        try {
            const response = await fetch("/api/admin/users", {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    id: user.id,
                    status: user.status === "Active" ? "Inactive" : "Active",
                }),
            });
            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Unable to update status.");
            }

            await loadUsers();
        } catch (error) {
            const message = error instanceof Error ? error.message : "Unable to update status.";
            setPageError(message);
        }
    };

    if (checkingAuth) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-white text-[#0B1F3A]">
                <p className="text-sm font-medium">Verifying session...</p>
            </div>
        );
    }

    if (!supabase) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-white px-6 text-center text-[#0B1F3A]">
                <div className="max-w-md space-y-3">
                    <h1 className="text-2xl font-bold">Supabase is not configured</h1>
                    <p className="text-sm text-[#64748B]">
                        Add your Supabase URL and service role key, then reload the app to use user management.
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div className="flex bg-white min-h-screen">
            <Sidebar />
            <div className="p-10 flex-1 space-y-8">
                <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                        <h1 className="text-4xl font-bold text-[#0B1F3A]">User Management</h1>
                        <p className="text-[#64748B] mt-2 text-xl">
                            Create, update, and manage NVUnity resident and staff accounts.
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-3">
                        <button
                            type="button"
                            onClick={() => loadUsers()}
                            className="flex items-center gap-2 px-4 py-2 bg-[#F3F4F6] text-[#0B1F3A] border border-[#E2E8F0] rounded-lg hover:bg-[#E2E8F0] transition-colors"
                        >
                            <RefreshCw className="w-5 h-5" />
                            <span>Refresh</span>
                        </button>
                        <button
                            type="button"
                            onClick={openCreateModal}
                            className="flex items-center gap-2 px-4 py-2 bg-[#00C4A7] text-white rounded-lg hover:bg-[#00A88E] transition-colors"
                        >
                            <UserPlus className="w-5 h-5" />
                            <span>Add user</span>
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                    <InfoCard className="bg-[#F3F4F6] border border-[#E2E8F0] shadow-sm [&_p:first-of-type]:text-lg [&_p:first-of-type]:text-[#0B1F3A]" title="Total Users" value={metrics.totalUsers} />
                    <InfoCard className="bg-[#F3F4F6] border border-[#E2E8F0] shadow-sm [&_p:first-of-type]:text-lg [&_p:first-of-type]:text-[#0B1F3A]" title="Active Accounts" value={metrics.activeUsers} />
                    <InfoCard className="bg-[#F3F4F6] border border-[#E2E8F0] shadow-sm [&_p:first-of-type]:text-lg [&_p:first-of-type]:text-[#0B1F3A]" title="New This Month" value={metrics.newUsersThisMonth} />
                    <InfoCard className="bg-[#F3F4F6] border border-[#E2E8F0] shadow-sm [&_p:first-of-type]:text-lg [&_p:first-of-type]:text-[#0B1F3A]" title="Resident Accounts" value={metrics.residentUsers} />
                </div>

                {pageError && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
                        {pageError}
                    </div>
                )}

                <div className="flex justify-between items-center [&>div]:max-w-full">
                    <Searchbar placeholder="Search users..." value={searchQuery} onChange={setSearchQuery} />
                </div>

                <div className="bg-white border border-[#E2E8F0] rounded-2xl shadow-sm overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
                        <div role="group" aria-label="Filter accounts by role" className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
                            {([
                                { value: "residents", label: "Residents" },
                                { value: "staff", label: "Admin & Security" },
                                { value: "all", label: "All users" },
                            ] as const).map(group => <button key={group.value} type="button" aria-pressed={accountGroup === group.value}
                                onClick={() => setAccountGroup(group.value)}
                                className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${accountGroup === group.value ? "bg-teal-600 text-white shadow-sm" : "text-slate-600 hover:bg-white hover:text-slate-900"}`}>
                                {group.label}
                            </button>)}
                        </div>
                        <span role="status" className="text-xs text-slate-500">{loadingUsers ? "Loading accounts…" : `${filteredUsers.length} account${filteredUsers.length === 1 ? "" : "s"}`}</span>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left">
                            <thead>
                                <tr className="bg-[#E2E8F0]/30 border-b border-[#E2E8F0] text-center">
                                    <th className="px-6 py-4 text-sm font-semibold text-[#0B1F3A]">Name</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Unit</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Email</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Phone</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Role</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Created</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Status</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F1F5F9]">
                                {loadingUsers ? (
                                    <tr>
                                        <td colSpan={8} className="text-center py-12 text-[#94A3B8] text-sm font-medium">
                                            Loading users...
                                        </td>
                                    </tr>
                                ) : filteredUsers.length > 0 ? (
                                    filteredUsers.map((user) => {
                                        const statusStyle = statusStyles[user.status];

                                        return (
                                            <tr key={user.id} className="hover:bg-[#F8FAFC]/80 transition-colors text-center">
                                                <td className="px-6 py-4.5 text-sm font-semibold text-[#0B1F3A]">
                                                    <div className="flex flex-col items-center gap-1">
                                                        <span>{user.full_name}</span>
                                                        <span className="text-[11px] text-[#94A3B8]">{user.auth_user_id.slice(0, 8)}</span>
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4.5 text-sm font-medium text-[#475569]">{user.unit}</td>
                                                <td className="px-6 py-4.5 text-sm font-medium text-[#475569]">{user.email}</td>
                                                <td className="px-6 py-4.5 text-sm font-medium text-[#475569]">{user.phone}</td>
                                                <td className="px-6 py-4.5 text-sm font-medium text-[#475569]">{user.role}</td>
                                                <td className="px-6 py-4.5 text-sm font-medium text-[#475569]">
                                                    {new Date(user.created_at).toLocaleDateString()}
                                                </td>
                                                <td className="px-6 py-4.5 text-sm font-medium text-[#64748B]">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleToggleStatus(user)}
                                                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold min-w-[96px] justify-center select-none ${statusStyle.bg} ${statusStyle.text}`}
                                                    >
                                                        <span className={`w-1.5 h-1.5 rounded-full ${statusStyle.dot}`} />
                                                        <span className="capitalize">{user.status}</span>
                                                    </button>
                                                </td>
                                                <td className="px-6 py-4.5 text-sm font-medium text-[#475569]">
                                                    <div className="flex flex-wrap items-center justify-center gap-2">
                                                        {user.role === "Resident" && <button type="button" onClick={() => setVehicleResident(user)}
                                                            aria-label={`Verify vehicle registrations for ${user.full_name}`}
                                                            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100">
                                                            <Car className="h-3.5 w-3.5" />Verify vehicles
                                                        </button>}
                                                        <button
                                                            type="button"
                                                            onClick={() => openEditModal(user)}
                                                            className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F8FAFC] transition-colors"
                                                        >
                                                            <PencilLine className="w-3.5 h-3.5" />
                                                            Edit
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDelete(user.id)}
                                                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors"
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                            Delete
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })
                                ) : (
                                    <tr>
                                        <td colSpan={8} className="text-center py-12 text-[#94A3B8] text-sm font-medium">
                                            No users found.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                
            </div>

            {vehicleResident && <VehicleVerificationModal key={vehicleResident.auth_user_id} resident={vehicleResident} onClose={() => setVehicleResident(null)} />}

            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B1F3A]/40 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl overflow-hidden border border-slate-100 animate-in zoom-in-95 duration-200">
                        <div className="bg-[#00C4A7] px-6 py-4 flex items-center justify-between">
                            <h2 className="text-white text-lg font-bold font-display tracking-wide">
                                {editingUserId ? "Edit user account" : "Create user account"}
                            </h2>
                            <button
                                type="button"
                                onClick={closeModal}
                                className="text-white/80 hover:text-white hover:bg-white/10 p-1.5 rounded-lg transition-colors"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="p-6 space-y-6">
                            {formError && (
                                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
                                    {formError}
                                </div>
                            )}

                            <div className="flex flex-col sm:flex-row gap-6 items-start pb-4 border-b border-slate-100">
                                <div className="w-24 h-24 bg-slate-100 rounded-2xl flex flex-col items-center justify-center border-2 border-dashed border-slate-200 text-slate-400">
                                    <User className="w-8 h-8 opacity-60" />
                                    <span className="text-[10px] font-semibold mt-1">Profile</span>
                                </div>

                                <div className="flex-1 w-full space-y-3">
                                    <div className="grid grid-cols-3 items-center gap-2">
                                        <label className="text-sm font-semibold text-[#0B1F3A]">Name:</label>
                                        <input
                                            type="text"
                                            value={formState.fullName}
                                            onChange={(event) => setFormState((current) => ({ ...current, fullName: event.target.value }))}
                                            placeholder="Jane Dela Cruz"
                                            className="col-span-2 px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#00C4A7] focus:bg-white transition-all text-slate-800"
                                        />
                                    </div>
                                    <div className="grid grid-cols-3 items-center gap-2">
                                        <label className="text-sm font-semibold text-[#0B1F3A]">Unit:</label>
                                        <input
                                            type="text"
                                            value={formState.unit}
                                            onChange={(event) => setFormState((current) => ({ ...current, unit: event.target.value }))}
                                            placeholder="5B"
                                            className="col-span-2 px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#00C4A7] focus:bg-white transition-all text-slate-800"
                                        />
                                    </div>
                                    <div className="grid grid-cols-3 items-center gap-2">
                                        <label className="text-sm font-semibold text-[#0B1F3A]">Role:</label>
                                        <select
                                            value={formState.role}
                                            onChange={(event) => setFormState((current) => ({ ...current, role: event.target.value }))}
                                            className="col-span-2 px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#00C4A7] focus:bg-white transition-all text-slate-800"
                                        >
                                            {roleOptions.map((role) => (
                                                <option key={role} value={role}>
                                                    {role}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                <div className="space-y-4">
                                    <div className="flex items-center gap-2 text-[#0B1F3A] font-bold text-sm border-b border-slate-100 pb-1.5">
                                        <Mail className="w-4 h-4 text-[#00C4A7]" />
                                        <h3>Contact details</h3>
                                    </div>
                                    <div className="space-y-3">
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-500 mb-1">Email</label>
                                            <input
                                                type="email"
                                                value={formState.email}
                                                onChange={(event) => setFormState((current) => ({ ...current, email: event.target.value }))}
                                                placeholder="jane@nvunity.ph"
                                                className="w-full px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#00C4A7] focus:bg-white transition-all text-black"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-500 mb-1">Phone</label>
                                            <input
                                                type="text"
                                                value={formState.phone}
                                                onChange={(event) => setFormState((current) => ({ ...current, phone: event.target.value }))}
                                                placeholder="09123456789"
                                                className="w-full px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#00C4A7] focus:bg-white transition-all text-black"
                                            />
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    <div className="flex items-center gap-2 text-[#0B1F3A] font-bold text-sm border-b border-slate-100 pb-1.5">
                                        <Lock className="w-4 h-4 text-[#00C4A7]" />
                                        <h3>Security</h3>
                                    </div>
                                    <div className="space-y-3">
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-500 mb-1">
                                                {editingUserId ? "New Password (optional)" : "Temporary Password"}
                                            </label>
                                            <input
                                                type="password"
                                                value={formState.password}
                                                onChange={(event) => setFormState((current) => ({ ...current, password: event.target.value }))}
                                                placeholder={editingUserId ? "Leave blank to keep existing password" : "At least 8 characters"}
                                                className="w-full px-3 py-1.5 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#00C4A7] focus:bg-white transition-all text-black"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-500 mb-1">Status</label>
                                            <select
                                                value={formState.status}
                                                onChange={(event) => setFormState((current) => ({ ...current, status: event.target.value as "Active" | "Inactive" }))}
                                                className="w-full px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#00C4A7] focus:bg-white transition-all text-black"
                                            >
                                                <option value="Active">Active</option>
                                                <option value="Inactive">Inactive</option>
                                            </select>
                                        </div>
                                        <div className="pt-4 flex items-center gap-3">
                                            <button
                                                type="submit"
                                                disabled={saving}
                                                className="inline-flex items-center gap-2 px-5 py-2 bg-[#0B1F3A] text-white text-xs font-bold tracking-wide rounded-md hover:bg-opacity-90 transition-all shadow-sm disabled:opacity-70"
                                            >
                                                {saving ? (
                                                    <>
                                                        <RefreshCw className="w-4 h-4 animate-spin" />
                                                        Saving
                                                    </>
                                                ) : (
                                                    <>
                                                        <Plus className="w-4 h-4" />
                                                        {editingUserId ? "Save changes" : "Create account"}
                                                    </>
                                                )}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={closeModal}
                                                className="px-4 py-2 text-xs font-bold tracking-wide rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 transition-all"
                                            >
                                                Cancel
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AdminUserMngPage;
