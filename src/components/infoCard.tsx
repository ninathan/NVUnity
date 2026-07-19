"use client";

import React from "react";

interface InfoCardProps {
    title: string;
    value: string | number;
    subtext?: string;
    className?: string; // Allows passing custom layout or margin adjustments from parent files
}

export const InfoCard: React.FC<InfoCardProps> = ({
    title,
    value,
    subtext,
    className = "",
}) => {
    return (
        <div
            className={`bg-white border border-[#E2E8F0] p-6 rounded-2xl shadow-sm flex flex-col justify-center min-h-[115px] transition-all hover:shadow-md flex-1 ${className}`}
        >
            <div className="space-y-1">
                {/* Card Header Label */}
                <p className="text-sm font-medium text-[#94A3B8] tracking-wide">
                    {title}
                </p>

                {/* Card Core Value Display */}
                <h3 className="text-2xl font-bold text-[#0B1F3A] tracking-tight">
                    {value}
                </h3>

                {/* Optional Secondary Context text */}
                {subtext && (
                    <p className="text-xs text-[#94A3B8] font-medium pt-0.5">
                        {subtext}
                    </p>
                )}
            </div>
        </div>
    );
};