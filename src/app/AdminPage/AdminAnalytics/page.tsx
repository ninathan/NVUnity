"use client";

import React, { useEffect, useState } from "react";
import { Download } from "lucide-react";
import {
    ResponsiveContainer,
    PieChart,
    Pie,
    Cell,
    Tooltip,
    BarChart,
    CartesianGrid,
    XAxis,
    YAxis,
    Bar,
} from "recharts";

import { Sidebar } from "@/components/sideBarAd";

export default function ReportsView() {
    const [activeTab, setActiveTab] = useState<"overview" | "vehicles" | "accounts">("overview");
    const [kpiLoading, setKpiLoading] = useState(true);
    const [kpiData, setKpiData] = useState({
        totalAccounts: 0,
        accountsThisMonth: 0,
        registeredVehicles: 0,
        vehiclesThisMonth: 0,
        averageDailyEntries: 0,
        completionRate: 0,
        totalRequestsThisMonth: 0,
        completedRequestsThisMonth: 0,
        openRequestsThisMonth: 0,
        completionRateThisMonth: 0,
    });
    const [categoryData, setCategoryData] = useState<{ name: string; value: number }[]>([]);
    const [newAccountsData, setNewAccountsData] = useState<{ month: string; accounts: number }[]>([]);
    const [registeredVehiclesData, setRegisteredVehiclesData] = useState<{ month: string; vehicles: number }[]>([]);
    const [vehicleTrafficData, setVehicleTrafficData] = useState<{ month: string; logs: number }[]>([]);

    useEffect(() => {
        const loadKpiData = async () => {
            const endDate = new Date();
            const currentYear = endDate.getFullYear();
            const startOfYear = new Date(currentYear, 0, 1);
            const startOfNextMonth = new Date(currentYear, endDate.getMonth() + 1, 1);
            const trafficParams = new URLSearchParams({
                from: startOfYear.toISOString(),
                to: startOfNextMonth.toISOString(),
            });

            try {
                const [usersResponse, vehiclesResponse, requestsResponse] = await Promise.all([
                    fetch("/api/admin/users", { cache: "no-store" }),
                    fetch(`/api/vehicle-monitoring?${trafficParams.toString()}`, { cache: "no-store" }),
                    fetch("/api/service-requests", { cache: "no-store" }),
                ]);
                const [usersPayload, vehiclesPayload, requestsPayload] = await Promise.all([
                    usersResponse.json().catch(() => ({})),
                    vehiclesResponse.json().catch(() => ({})),
                    requestsResponse.json().catch(() => []),
                ]);

                const users = Array.isArray(usersPayload?.users) ? usersPayload.users : [];
                const registry = Array.isArray(vehiclesPayload?.registry) ? vehiclesPayload.registry : [];
                const logs = Array.isArray(vehiclesPayload?.logs) ? vehiclesPayload.logs : [];
                const requests = Array.isArray(requestsPayload)
                    ? requestsPayload
                    : Array.isArray(requestsPayload?.data)
                        ? requestsPayload.data
                        : [];
                const currentMonth = endDate.getMonth();
                const monthlyAccountCounts = Array.from({ length: 12 }, (_, month) => ({
                    month: new Date(currentYear, month, 1).toLocaleString("en-US", { month: "short" }),
                    accounts: 0,
                }));
                const monthlyVehicleCounts = Array.from({ length: 12 }, (_, month) => ({
                    month: new Date(currentYear, month, 1).toLocaleString("en-US", { month: "short" }),
                    vehicles: 0,
                }));
                users.forEach((user: { created_at?: string }) => {
                    const createdAt = new Date(user.created_at ?? "");
                    if (createdAt.getFullYear() !== currentYear) return;

                    const month = createdAt.getMonth();
                    monthlyAccountCounts[month].accounts += 1;
                });
                registry.forEach((vehicle: { created_at?: string }) => {
                    const createdAt = new Date(vehicle.created_at ?? "");
                    if (createdAt.getFullYear() !== currentYear) return;

                    const month = createdAt.getMonth();
                    monthlyVehicleCounts[month].vehicles += 1;
                });
                const monthlyTrafficCounts = Array.from({ length: 12 }, (_, month) => ({
                    month: new Date(currentYear, month, 1).toLocaleString("en-US", { month: "short" }),
                    logs: 0,
                }));
                logs.forEach((log: { detected_at?: string }) => {
                    const detectedAt = new Date(log.detected_at ?? "");
                    if (detectedAt.getFullYear() !== currentYear) return;

                    monthlyTrafficCounts[detectedAt.getMonth()].logs += 1;
                });
                const recentLogs = logs.filter((log: { detected_at?: string }) => {
                    const detectedAt = new Date(log.detected_at ?? "").getTime();
                    return !Number.isNaN(detectedAt) && detectedAt >= endDate.getTime() - (30 * 24 * 60 * 60 * 1000);
                });
                const createdThisMonth = (item: { created_at?: string }) => {
                    const createdAt = new Date(item.created_at ?? "");
                    return createdAt.getMonth() === currentMonth && createdAt.getFullYear() === currentYear;
                };
                const completedRequests = requests.filter((request: { status?: string }) =>
                    String(request.status ?? "").trim().toLowerCase() === "completed",
                ).length;
                const requestsThisMonth = requests.filter(createdThisMonth);
                const completedRequestsThisMonth = requestsThisMonth.filter((request: { status?: string }) =>
                    String(request.status ?? "").trim().toLowerCase() === "completed",
                ).length;
                const openRequestsThisMonth = requestsThisMonth.filter((request: { status?: string }) => {
                    const status = String(request.status ?? "").trim().toLowerCase();
                    return status === "pending" || status === "received" || status === "in progress" || status === "in-progress";
                }).length;
                const categoryCounts = new Map<string, number>();
                requests.forEach((request: { request_type?: string; category?: string; created_at?: string }) => {
                    if (!createdThisMonth(request)) return;

                    const category = String(request.request_type ?? request.category ?? "Other").trim() || "Other";
                    categoryCounts.set(category, (categoryCounts.get(category) ?? 0) + 1);
                });

                setKpiData({
                    totalAccounts: users.length,
                    accountsThisMonth: users.filter(createdThisMonth).length,
                    registeredVehicles: registry.length,
                    vehiclesThisMonth: registry.filter(createdThisMonth).length,
                    averageDailyEntries: Math.round((recentLogs.length / 30) * 10) / 10,
                    completionRate: requests.length ? Math.round((completedRequests / requests.length) * 100) : 0,
                    totalRequestsThisMonth: requestsThisMonth.length,
                    completedRequestsThisMonth,
                    openRequestsThisMonth,
                    completionRateThisMonth: requestsThisMonth.length
                        ? Math.round((completedRequestsThisMonth / requestsThisMonth.length) * 100)
                        : 0,
                });
                setCategoryData(Array.from(categoryCounts, ([name, value]) => ({ name, value })));
                setNewAccountsData(monthlyAccountCounts);
                setRegisteredVehiclesData(monthlyVehicleCounts);
                setVehicleTrafficData(monthlyTrafficCounts);
            } catch (error) {
                console.error("Failed loading analytics KPI data", error);
            } finally {
                setKpiLoading(false);
            }
        };

        void loadKpiData();
    }, []);

    const vehicleTypeData = [
        { name: "Sedan", value: 148, color: "#00C4A7" },
        { name: "SUV", value: 93, color: "#0B1F3A" },
        { name: "Motorcycle", value: 61, color: "#F59E0B" },
        { name: "Van / Truck", value: 34, color: "#10B981" },
        { name: "Other", value: 12, color: "#8B5CF6" },
    ];

    const kpiCards = [
        { label: "Total Accounts", value: kpiLoading ? "..." : String(kpiData.totalAccounts), sub: `+${kpiData.accountsThisMonth} this month`, trend: "up" },
        { label: "Registered Vehicles", value: kpiLoading ? "..." : String(kpiData.registeredVehicles), sub: `+${kpiData.vehiclesThisMonth} this month`, trend: "up" },
        { label: "Avg Daily Entries", value: kpiLoading ? "..." : String(kpiData.averageDailyEntries), sub: "Last 30 days", trend: "neutral" },
        { label: "Completion Rate", value: kpiLoading ? "..." : `${kpiData.completionRate}%`, sub: "Service requests", trend: "up" },
    ];

    const tabs = [
        { id: "overview" as const, label: "Overview" },
        { id: "accounts" as const, label: "Accounts & Residents" },
        { id: "vehicles" as const, label: "Vehicle Analytics" },
    ];

    return (
        <div className="flex min-h-screen bg-white">
            {/* Sidebar stays locked on the left */}
            <Sidebar />
            
            {/* Main content area wrapped to stack elements vertically */}
            <div className="flex-1 p-8 space-y-6 overflow-y-auto">
                {/* Header */}
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-3xl font-bold font-display text-[#0B1F3A] tracking-tight">Reports & Analytics</h1>
                        <p className="text-muted-foreground text-xl text-[#64748B] mt-1">Year-to-date data · Fiscal Year 2026</p>
                    </div>
                    <button className="flex items-center bg-[#10B981] gap-2 px-4 py-2 bg-primary text-primary-foreground hover:opacity-90 transition-opacity rounded-lg text-sm font-medium shadow-sm">
                        <Download className="w-4 h-4" />
                        Export Report
                    </button>
                </div>

                {/* KPI strip */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {kpiCards.map((card) => (
                        <div key={card.label} className="bg-card border border-border border-[#d5d6d7] rounded-xl p-4 shadow-sm">
                            <p className="text-xm text-muted-foreground mb-1 text-[#0B1F3A]">{card.label}</p>
                            <p className="text-2xl font-bold font-display text-[#0B1F3A]">{card.value}</p>
                            <p className={`text-xs mt-1 font-medium ${card.trend === "up" ? "text-emerald-500" : "text-[#F59E0B]"}`}>
                                {card.sub}
                            </p>
                        </div>
                    ))}
                </div>

                {/* Tab bar */}
                <div className="flex gap-1 p-1 bg-[#E2E8F0] rounded-xl w-fit border border-border/50">
                    {tabs.map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className="px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200"
                            style={{
                                background: activeTab === tab.id ? "#0B1F3A" : "transparent",
                                color: activeTab === tab.id ? "#FFFFFF" : "#64748B",
                            }}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                {/* ── Overview tab ── */}
                {activeTab === "overview" && (
                    <div className="grid lg:grid-cols-2 gap-6">
                        <div className="bg-card border border-border border-[#d5d6d7] rounded-xl p-6 shadow-sm">
                            <h3 className="font-semibold text-[#0B1F3A]  text-xl mb-1">Service Requests by Category</h3>
                            <p className="text-m text-[#64748B] mb-4">Current month breakdown</p>
                            <div className="w-full h-[260px]">
                                {categoryData.length === 0 ? (
                                    <div className="flex h-full items-center justify-center text-sm text-[#94A3B8]">
                                        No service requests this month.
                                    </div>
                                ) : (
                                    <ResponsiveContainer width="100%" height="100%">
                                        <PieChart>
                                            <Pie
                                                data={categoryData}
                                                cx="50%"
                                                cy="50%"
                                                labelLine={false}
                                                label={({ name, percent = 0 }: { name?: string; percent?: number }) => `${name ?? ""} ${(percent * 100).toFixed(0)}%`}
                                                outerRadius={95}
                                                dataKey="value"
                                            >
                                                {categoryData.map((_, index) => (
                                                    <Cell key={`cell-${index}`} fill={["#00C4A7", "#3B82F6", "#F59E0B", "#10B981"][index % 4]} />
                                                ))}
                                            </Pie>
                                            <Tooltip contentStyle={{ background: "white", borderColor: "#d5d6d7", color: "var(--foreground)" }} itemStyle={{ color: "#0B1F3A" }} />
                                        </PieChart>
                                    </ResponsiveContainer>
                                )}
                            </div>
                        </div>

                        <div className="bg-card border border-border border-[#d5d6d7] rounded-xl p-6 shadow-sm">
                            <h3 className="font-semibold text-[#0B1F3A] text-xl mb-1">Key Performance Metrics</h3>
                            <p className="text-m text-[#64748B] mb-6">Month-to-date snapshot</p>
                            <div className="space-y-5">
                                {[
                                    {
                                        label: "Total Requests (MTD)",
                                        value: kpiLoading ? "..." : String(kpiData.totalRequestsThisMonth),
                                        pct: kpiLoading ? 0 : Math.min(100, kpiData.totalRequestsThisMonth ? 100 : 0),
                                    },
                                    {
                                        label: "Completed Requests (MTD)",
                                        value: kpiLoading ? "..." : String(kpiData.completedRequestsThisMonth),
                                        pct: kpiLoading ? 0 : kpiData.completionRateThisMonth,
                                    },
                                    {
                                        label: "Open Requests (MTD)",
                                        value: kpiLoading ? "..." : String(kpiData.openRequestsThisMonth),
                                        pct: kpiLoading ? 0 : kpiData.totalRequestsThisMonth
                                            ? Math.round((kpiData.openRequestsThisMonth / kpiData.totalRequestsThisMonth) * 100)
                                            : 0,
                                    },
                                    {
                                        label: "Completion Rate (MTD)",
                                        value: kpiLoading ? "..." : `${kpiData.completionRateThisMonth}%`,
                                        pct: kpiLoading ? 0 : kpiData.completionRateThisMonth,
                                    },
                                ].map(({ label, value, pct }) => (
                                    <div key={label}>
                                        <div className="flex justify-between items-center mb-1.5">
                                            <span className="text-sm text-[#0B1F3A]">{label}</span>
                                            <span className="font-mono font-bold text-sm text-[#0B1F3A]">{value}</span>
                                        </div>
                                        
                                        <div className="h-1.5 rounded-full bg-[#E2E8F0] overflow-hidden border border-border/20">
                                            <div
                                                className="h-full rounded-full transition-all duration-500"
                                                style={{ width: `${pct}%`, background: "#00C4A7" }}
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {/* ── Accounts & Residents tab ── */}
                {activeTab === "accounts" && (
                    <div className="space-y-6">
                        <div className="bg-card border border-border border-[#d5d6d7] rounded-xl p-6 shadow-sm">
                            <div className="flex items-start justify-between mb-4">
                                <div>
                                    <h3 className="font-semibold text-[#0B1F3A] text-xl">New Accounts per Month</h3>
                                    <p className="text-m text-[#64748B] mt-0.5">Resident account registrations · Jan – Dec 2026</p>
                                </div>
                                <div className="text-right">
                                    <p className="text-2xl font-bold font-display text-[#00C4A7]">
                                        {kpiLoading ? "..." : newAccountsData.reduce((total, item) => total + item.accounts, 0)}
                                    </p>
                                    <p className="text-xs text-[#64748B]">Total YTD</p>
                                </div>
                            </div>
                            <div className="w-full h-[240px]">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={newAccountsData} barSize={28}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                                        <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#E2E8F0" }} axisLine={true} tickLine={true} />
                                        <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={true} tickLine={true} />
                                        <Tooltip
                                            contentStyle={{ background: "white", borderColor: "#E2E8F0", borderRadius: 8, fontSize: 12, color: "#0B1F3A" }}
                                            cursor={{ fill: "rgba(0,196,167,0.06)" }}
                                        />
                                        <Bar dataKey="accounts" name="New Accounts" fill="#00C4A7" radius={[4, 4, 0, 0]} />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </div>

                        <div className="bg-card border border-border border-[#d5d6d7] rounded-xl p-6 shadow-sm">
                            <h3 className="font-semibold text-[#0B1F3A] mb-4">Monthly Account Summary</h3>
                            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3  ">
                                {newAccountsData.map((d) => (
                                    <div
                                        key={d.month}
                                        className="text-center p-3 rounded-xl border  border-[#E2E8F0] bg-[#F0FCFA] border-[#E2E8F0]"
                                    >
                                        <p className="text-xs text-[#64748B] mb-1">{d.month}</p>
                                        <p className="text-xl font-bold font-display text-[#0B1F3A]">{d.accounts}</p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {/* ── Vehicle Analytics tab ── */}
                {activeTab === "vehicles" && (
                    <div className="space-y-6">
                        <div className="bg-card border border-border border-[#d5d6d7] rounded-xl p-6 shadow-sm">
                            <div className="flex items-start justify-between mb-4">
                                <div>
                                    <h3 className="font-semibold text-[#0B1F3A] text-xl">Registered Vehicles per Month</h3>
                                    <p className="text-m text-[#64748B] mt-0.5">New vehicle registrations · Jan – Dec 2026</p>
                                </div>
                                <div className="text-right">
                                    <p className="text-2xl font-bold font-display text-[#0B1F3A]">
                                        {kpiLoading ? "..." : registeredVehiclesData.reduce((total, item) => total + item.vehicles, 0)}
                                    </p>
                                    <p className="text-xs text-[#64748B]">Total YTD</p>
                                </div>
                            </div>
                            <div className="w-full h-[220px]">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={registeredVehiclesData} barSize={24}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                                        <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={true} tickLine={true} />
                                        <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={true} tickLine={true} />
                                        <Tooltip
                                            contentStyle={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 8, fontSize: 12, color: "#0B1F3A" }}
                                            itemStyle={{ color: "#0B1F3A" }}
                                            cursor={{ fill: "rgba(99,102,241,0.05)" }}
                                        />
                                        <Bar dataKey="vehicles" name="Registered Vehicles" fill="var(--primary)" radius={[4, 4, 0, 0]} />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </div>

                        <div className="bg-card border border-border rounded-xl p-6 shadow-sm">
                            <div className="flex items-start justify-between mb-4">
                                <div>
                                    <h3 className="font-semibold text-[#0B1F3A] text-xl">Vehicle Plate Logs per Month</h3>
                                    <p className="text-m text-[#64748B] mt-0.5">Plate detection volume · Jan – Dec 2026</p>
                                </div>
                            </div>
                            <div className="w-full h-[240px]">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={vehicleTrafficData} barSize={28}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                                        <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={true} tickLine={false} />
                                        <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={true} tickLine={false} />
                                        <Tooltip
                                            contentStyle={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 8, fontSize: 12, color: "#0B1F3A", opacity: 1 }}
                                            itemStyle={{ color: "#0B1F3A" }}
                                            cursor={{ fill: "rgba(0,196,167,0.04)" }}
                                        />
                                        <Bar dataKey="logs" name="Plate Logs" fill="#00C4A7" radius={[3, 3, 0, 0]} />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </div>

                        <div className="grid lg:grid-cols-2 gap-6">
                            {/* <div className="bg-card border border-border rounded-xl p-6 shadow-sm">
                                <h3 className="font-semibold text-[#0B1F3A] text-xl mb-1">Vehicle Type Distribution</h3>
                                <p className="text-m text-[#64748B] mb-4">All registered vehicles · 2026</p>
                                <div className="w-full h-[240px]">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <PieChart>
                                            <Pie
                                                data={vehicleTypeData}
                                                cx="50%"
                                                cy="50%"
                                                innerRadius={60}
                                                outerRadius={95}
                                                paddingAngle={3}
                                                dataKey="value"
                                            >
                                                {vehicleTypeData.map((entry, index) => (
                                                    <Cell key={index} fill={entry.color} />
                                                ))}
                                            </Pie>
                                            <Tooltip
                                                contentStyle={{ background: "white", border: "1px solid var(--border)", borderColor: "#E2E8F0", borderRadius: 8, fontSize: 12, color: "#0B1F3A" }} itemStyle={{ color: "#0B1F3A" }}
                                                formatter={(v: any, name: any) => {
                                                    const val = typeof v === 'number' ? v : (v ?? 0);
                                                    return [`${val} vehicles`, name];
                                                }}
                                            />
                                        </PieChart>
                                    </ResponsiveContainer>
                                </div>
                            </div> */}

                            {/* <div className="bg-card border border-border rounded-xl p-6 shadow-sm flex flex-col justify-between">
                                <div>
                                    <h3 className="font-semibold text-[#0B1F3A] mb-1">Type Breakdown</h3>
                                    <p className="text-m text-[#64748B] mb-5">By registration count</p>
                                    <div className="space-y-4">
                                        {vehicleTypeData.map((item) => {
                                            const total = vehicleTypeData.reduce((s, d) => s + d.value, 0);
                                            const pct = Math.round((item.value / total) * 100);
                                            return (
                                                <div key={item.name}>
                                                    <div className="flex items-center justify-between mb-1.5">
                                                        <div className="flex items-center gap-2">
                                                            <span
                                                                className="w-3 h-3 rounded-sm flex-shrink-0 inline-block"
                                                                style={{ background: item.color }}
                                                            />
                                                            <span className="text-sm font-medium text-[#0B1F3A]">{item.name}</span>
                                                        </div>
                                                        <div className="flex items-center gap-3">
                                                            <span className="font-mono text-sm font-bold text-[#0B1F3A]">{item.value}</span>
                                                            <span className="text-xs text-[#64748B] w-8 text-right">{pct}%</span>
                                                        </div>
                                                    </div>
                                                    <div className="h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
                                                        <div
                                                            className="h-full rounded-full transition-all duration-300"
                                                            style={{ width: `${pct}%`, background: item.color }}
                                                        />
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>

                                <div className="mt-5 pt-4 flex justify-between items-center border-t border-border">
                                    <span className="text-sm text-[#64748B]">Total Registered</span>
                                    <span className="font-mono font-bold text-lg text-[#0B1F3A]">
                                        {vehicleTypeData.reduce((s, d) => s + d.value, 0)}
                                    </span>
                                </div>
                            </div> */}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}