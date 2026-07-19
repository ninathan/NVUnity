"use client";

import React from "react";
import { TrendingUp, TrendingDown } from "lucide-react";

interface StatCardProps {
    title: string;
    value: string | number;
    icon: React.ComponentType<{ className?: string }>;
    subtext?: string;
    trend?: {
        value: string;
        isPositive: boolean;
    };
}

export const StatCard: React.FC<StatCardProps> = ({
    title,
    value,
    icon: Icon,
    subtext,
    trend,
}) => {
    return (
        <div className="bg-white border border-[#E2E8F0] p-6 rounded-2xl flex flex-col justify-between shadow-sm min-h-[165px] transition-all hover:shadow-md">
            {/* Top Action Row */}
            <div className="flex justify-between items-start">
                {/* Rounded Icon Box */}
                <div className="p-3 bg-[#E2E8F0]/40 rounded-xl text-[#0B1F3A]">
                    <Icon className="w-5 h-5" />
                </div>

                {/* Dynamic Trend Layout Indicator */}
                {trend && (
                    <div
                        className={`flex items-center gap-0.5 text-xs font-semibold px-2 py-1 rounded-lg ${trend.isPositive
                                ? "text-[#00C4A7] bg-[#00C4A7]/5"
                                : "text-[#EF4444] bg-[#EF4444]/5"
                            }`}
                    >
                        {trend.isPositive ? (
                            <TrendingUp className="w-3.5 h-3.5" />
                        ) : (
                            <TrendingDown className="w-3.5 h-3.5" />
                        )}
                        <span>{trend.value}</span>
                    </div>
                )}
            </div>

            {/* Numerical Metrics Section */}
            <div className="mt-4 space-y-0.5">
                <p className="text-sm font-medium text-[#94A3B8]">{title}</p>
                <h3 className="text-3xl font-bold text-[#0B1F3A] tracking-tight">{value}</h3>

                {/* Optional Subtext Context Guard */}
                {subtext ? (
                    <p className="text-xs text-[#94A3B8] font-medium pt-0.5">{subtext}</p>
                ) : (
                    <div className="h-4" /> /* Empty layout spacing block to keep item heights identical */
                )}
            </div>
        </div>
    );
};