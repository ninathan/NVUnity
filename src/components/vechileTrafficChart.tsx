"use client";

import React, { useState, useEffect } from "react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip } from "recharts";

type PlateLog = {
    detected_at: string;
};

type TrafficPoint = {
    week: string;
    count: number;
};

function getWeeklyData(year: number, month: number, logs: PlateLog[]): TrafficPoint[] {
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const weekCount = Math.ceil(daysInMonth / 7);
    const counts = new Map<number, number>();

    for (let week = 1; week <= weekCount; week += 1) {
        counts.set(week, 0);
    }

    logs.forEach((log) => {
        const detectedAt = new Date(log.detected_at);
        if (
            Number.isNaN(detectedAt.getTime()) ||
            detectedAt.getFullYear() !== year ||
            detectedAt.getMonth() !== month
        ) return;

        const week = Math.floor((detectedAt.getDate() - 1) / 7) + 1;
        if (!counts.has(week)) return;

        counts.set(week, (counts.get(week) ?? 0) + 1);
    });

    return Array.from(counts, ([week, count]) => ({
        week: `Week ${week}`,
        count,
    }));
}

export const VehicleTrafficChart = () => {
    const [mounted, setMounted] = useState(false);
    const [logs, setLogs] = useState<PlateLog[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth());
    const currentYear = new Date().getFullYear();
    const currentMonth = new Date().getMonth();
    const data = getWeeklyData(currentYear, selectedMonth, logs);
    const selectedMonthLabel = new Date(currentYear, selectedMonth, 1).toLocaleString("en-US", {
        month: "long",
    });

    useEffect(() => {
        setMounted(true);

        const loadTrafficData = async () => {
            const startOfYear = new Date(currentYear, 0, 1);
            const startOfNextMonth = new Date(currentYear, currentMonth + 1, 1);

            try {
                const params = new URLSearchParams({
                    from: startOfYear.toISOString(),
                    to: startOfNextMonth.toISOString(),
                });
                const response = await fetch(`/api/vehicle-monitoring?${params.toString()}`, {
                    cache: "no-store",
                });
                const payload = await response.json();

                if (!response.ok) {
                    throw new Error(payload?.error || "Unable to load vehicle traffic.");
                }

                setLogs(Array.isArray(payload?.logs) ? payload.logs : []);
            } catch (error) {
                console.error("Failed to load vehicle traffic", error);
                setLogs([]);
            } finally {
                setLoading(false);
            }
        };

        void loadTrafficData();
    }, [currentMonth, currentYear]);

    if (!mounted || loading) return <div className="h-80 bg-white animate-pulse rounded-2xl" />;

    return (
        <div className="bg-white border border-[#E2E8F0] p-6 rounded-2xl shadow-sm flex-1">
            <div className="mb-6 flex items-center justify-between gap-4">
                <h3 className="text-lg font-bold text-[#0B1F3A] font-display">
                    Vehicle Traffic - {selectedMonthLabel} {currentYear}
                </h3>
                <select
                    value={selectedMonth}
                    onChange={(event) => setSelectedMonth(Number(event.target.value))}
                    className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-medium text-[#0B1F3A] outline-none focus:border-[#00C4A7]"
                    aria-label="Select traffic month"
                >
                    {Array.from({ length: currentMonth + 1 }, (_, month) => (
                        <option key={month} value={month}>
                            {new Date(currentYear, month, 1).toLocaleString("en-US", { month: "long" })}
                        </option>
                    ))}
                </select>
            </div>
            <div className="w-full h-72">
                <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                        <XAxis
                            dataKey="week"
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: "#94A3B8", fontSize: 12, fontFamily: "DM Sans" }}
                        />
                        <YAxis
                            axisLine={false}
                            tickLine={false}
                            domain={[0, "auto"]}
                            allowDecimals={false}
                            tick={{ fill: "#94A3B8", fontSize: 12, fontFamily: "DM Sans" }}
                        />
                        <Tooltip
                            contentStyle={{ background: "#0B1F3A", borderRadius: "8px", color: "#fff", border: "none" }}
                            formatter={(value) => [Number(value ?? 0), "Vehicles"]}
                            labelFormatter={(label) => `${label} - ${selectedMonthLabel}`}
                        />
                        <Line
                            type="monotone"
                            dataKey="count"
                            stroke="#00C4A7"
                            strokeWidth={2.5}
                            dot={{ r: 5, fill: "#00C4A7", stroke: "#fff", strokeWidth: 1.5 }}
                            activeDot={{ r: 7, strokeWidth: 0 }}
                        />
                    </LineChart>
                </ResponsiveContainer>
            </div>
        </div>
    );
};