"use client";

import React from "react";
import { Search, X } from "lucide-react";

interface SearchBarProps {
    placeholder?: string;
    value: string;
    onChange: (value: string) => void;
}

export const searchBar: React.FC<SearchBarProps> = ({
    placeholder = "Search here...",
    value,
    onChange,
}) => {
    return (
        <div className="relative w-full max-w-md group">
            {/* Search Icon */}
            <div className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none text-[#94A3B8] group-focus-within:text-[#00C4A7] transition-colors">
                <Search className="w-5 h-5" />
            </div>

            {/* Input Field */}
            <input
                type="text"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder={placeholder}
                className="w-full pl-11 pr-10 py-3 bg-white border border-[#E2E8F0] rounded-xl text-sm text-[#0B1F3A] placeholder-[#94A3B8] outline-none transition-all duration-200 shadow-sm focus:border-[#00C4A7] focus:ring-4 focus:ring-[#00C4A7]/10"
                style={{ fontFamily: "'DM Sans', sans-serif" }}
            />

            {/* Clear Button (Only shows when user typing) */}
            {value && (
                <button
                    type="button"
                    onClick={() => onChange("")}
                    className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-[#94A3B8] hover:text-[#0B1F3A] transition-colors"
                >
                    <X className="w-4 h-4" />
                </button>
            )}
        </div>
    );
};