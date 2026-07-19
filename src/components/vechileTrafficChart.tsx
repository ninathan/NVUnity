"use client";

import React, { useState, useEffect } from "react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip } from "recharts";

const data = [
    { day: "Mon", count: 240 },
    { day: "Tue", count: 200 },
    { day: "Wed", count: 275 },
    { day: "Thu", count: 250 },
    { day: "Fri", count: 325 },
    { day: "Sat", count: 190 },
    { day: "Sun", count: 155 },
];

export const VehicleTrafficChart = () => {
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
    }, []);

    if (!mounted) return <div className="h-80 bg-white animate-pulse rounded-2xl" />;

    return (
        <div className="bg-white border border-[#E2E8F0] p-6 rounded-2xl shadow-sm flex-1">
            <h3 className="text-lg font-bold text-[#0B1F3A] mb-6 font-display">
                Vehicle Traffic This Week
            </h3>
            <div className="w-full h-72">
                <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                        <XAxis
                            dataKey="day"
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: "#94A3B8", fontSize: 12, fontFamily: "DM Sans" }}
                        />
                        <YAxis
                            axisLine={false}
                            tickLine={false}
                            domain={[0, 320]}
                            ticks={[0, 80, 160, 240, 320]}
                            tick={{ fill: "#94A3B8", fontSize: 12, fontFamily: "DM Sans" }}
                        />
                        <Tooltip
                            contentStyle={{ background: "#0B1F3A", borderRadius: "8px", color: "#fff", border: "none" }}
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