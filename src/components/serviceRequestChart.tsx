"use client";

import React, { useState, useEffect } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip } from "recharts";

interface ChartPoint {
    name: string;
    total: number;
}

export const ServiceRequestsChart = () => {
    const [chartData, setChartData] = useState<ChartPoint[]>([]);
    const [loading, setLoading] = useState(true);


    useEffect(() => {
        const loadChartData = async () => {
            try {
                const response = await fetch("/api/service-requests", { cache: "no-store" });
                const payload = await response.json();

                const requests = Array.isArray(payload)
                    ? payload
                    : Array.isArray(payload?.data)
                        ? payload.data
                        : [];

                const lastSixMonths = Array.from({ length: 6 }, (_, index) => {
                    const date = new Date();
                    date.setMonth(date.getMonth() - (5 - index));
                    date.setDate(1);
                    return {
                        label: date.toLocaleString("en-US", { month: "short" }),
                        month: date.getMonth(),
                        year: date.getFullYear(),
                    };
                });

                        const counts = new Map<string, number>();
                        lastSixMonths.forEach((entry) => counts.set(entry.label, 0));

                        if (!requests.length) {
                            setChartData(lastSixMonths.map((entry) => ({
                                name: entry.label,
                                total: 0,
                            })));
                            return;
                        }

                requests.forEach((request: any) => {
                    if (!request?.created_at) return;

                    const createdDate = new Date(request.created_at);
                    if (Number.isNaN(createdDate.getTime())) return;

                    const monthLabel = createdDate.toLocaleString("en-US", { month: "short" });
                    const matchedMonth = lastSixMonths.find((entry) =>
                        entry.label === monthLabel && entry.year === createdDate.getFullYear()
                    );

                    if (!matchedMonth) return;
                    counts.set(monthLabel, (counts.get(monthLabel) ?? 0) + 1);
                });

                setChartData(lastSixMonths.map((entry) => ({
                    name: entry.label,
                    total: counts.get(entry.label) ?? 0,
                })));
            } catch (error) {
                console.error("Failed loading service requests trend", error);
                setChartData([
                    { name: "Jan", total: 0 },
                    { name: "Feb", total: 0 },
                    { name: "Mar", total: 0 },
                    { name: "Apr", total: 0 },
                    { name: "May", total: 0 },
                    { name: "Jun", total: 0 },
                ]);
            } finally {
                setLoading(false);
            }
        };

        void loadChartData();
    }, []);

    if (loading) return <div className="h-80 bg-white animate-pulse rounded-2xl" />;

    return (
        <div className="bg-white border border-[#E2E8F0] p-6 rounded-2xl shadow-sm flex-1">
            <h3 className="text-lg font-bold text-[#0B1F3A] mb-6 font-display">
                Service Requests Trend
            </h3>
            <div className="w-full h-72">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 0, right: 10, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#4e5663" vertical={false} />
                        <XAxis
                            dataKey="name"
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
                            cursor={{ fill: "rgba(11, 31, 58, 0.02)" }}
                            formatter={(value: any) => [`${value}`, "Total Requests"]}
                            labelFormatter={(label) => `Month: ${label}`}
                            contentStyle={{ background: "#0B1F3A", borderRadius: "8px", color: "#fff", border: "none" }}
                            itemStyle={{ color: "#fff" }}
                        />
                        
                        <Bar
                            dataKey="total"
                            fill="#0B1F3A"
                            radius={[8, 8, 0, 0]}
                            maxBarSize={50}
                        />
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </div>
    );
};