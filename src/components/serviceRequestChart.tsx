"use client";

import React, { useState, useEffect } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip } from "recharts";

const data = [
    { name: "Jan", total: 45 },
    { name: "Feb", total: 52 },
    { name: "Mar", total: 48 },
    { name: "Apr", total: 61 },
    { name: "May", total: 55 },
];

export const ServiceRequestsChart = () => {
    const [mounted, setMounted] = useState(false);

    // Prevents Next.js hydration flashing errors
    useEffect(() => {
        setMounted(true);
    }, []);

    if (!mounted) return <div className="h-80 bg-white animate-pulse rounded-2xl" />;

    return (
        <div className="bg-white border border-[#E2E8F0] p-6 rounded-2xl shadow-sm flex-1">
            <h3 className="text-lg font-bold text-[#0B1F3A] mb-6 font-display">
                Service Requests Trend
            </h3>
            <div className="w-full h-72">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data} margin={{ top: 0, right: 10, left: -20, bottom: 0 }}>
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
                            domain={[0, 80]}
                            ticks={[0, 20, 40, 60, 80]}
                            tick={{ fill: "#94A3B8", fontSize: 12, fontFamily: "DM Sans" }}
                        />
                        <Tooltip
                            cursor={{ fill: "rgba(11, 31, 58, 0.02)" }}
                            contentStyle={{ background: "#0B1F3A", borderRadius: "8px", color: "#fff", border: "none" }}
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