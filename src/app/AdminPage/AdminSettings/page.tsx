"use client";

import React, { useState } from "react";
import { Shield, Bell, Car, AlertTriangle, Check, RefreshCw } from "lucide-react";
import { Sidebar } from "@/components/sideBarAd";

export default function SettingsView() {
    // 1. Reactive state for all setting options
    const [settings, setSettings] = useState({
        twoFactor: true,
        sessionTimeout: "30 minutes",
        passwordComplexity: true,
        emailNotifications: true,
        smsAlerts: true,
        pushNotifications: false,
        anprSystem: true,
        visitorAlerts: true,
        logRetention: "60 days",
    });

    const [saved, setSaved] = useState(false);

    // Toggle state handler
    const handleToggle = (key: keyof typeof settings) => {
        setSettings((prev) => ({ ...prev, [key]: !prev[key] }));
    };

    // Select input handler
    const handleSelectChange = (key: keyof typeof settings, value: string) => {
        setSettings((prev) => ({ ...prev, [key]: value }));
    };

    // Save feedback handler
    const handleSave = () => {
        setSaved(true);
        setTimeout(() => setSaved(false), 3000);
    };

    // Reset to default settings
    const handleReset = () => {
        setSettings({
            twoFactor: true,
            sessionTimeout: "15 minutes",
            passwordComplexity: true,
            emailNotifications: true,
            smsAlerts: false,
            pushNotifications: false,
            anprSystem: true,
            visitorAlerts: true,
            logRetention: "30 days",
        });
    };

    return (
        <div className="flex bg-[#F8FAFC] min-h-screen">
            <Sidebar />

            {/* Main Content Wrapper */}
            <main className="flex-1 p-8 space-y-6 overflow-y-auto">
                {/* Title & Save Toast Banner */}
                <div className="flex justify-between items-center">
                    <h1 className="text-3xl font-bold font-display text-[#0B1F3A]">System Settings</h1>
                    {saved && (
                        <div className="flex items-center gap-2 bg-emerald-50 text-emerald-600 border border-emerald-200 px-4 py-2 rounded-xl text-sm font-semibold animate-in fade-in duration-200">
                            <Check className="w-4 h-4" />
                            <span>Settings saved successfully!</span>
                        </div>
                    )}
                </div>

                <div className="grid lg:grid-cols-2 gap-6">
                    {/* Security Settings */}
                    <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 shadow-sm">
                        <div className="flex items-center gap-3 mb-6">
                            <div className="p-3 rounded-xl bg-[#00C4A7]/10 text-[#00C4A7]">
                                <Shield className="w-6 h-6" />
                            </div>
                            <h3 className="text-xl font-bold font-display text-[#0B1F3A]">Security Settings</h3>
                        </div>
                        <div className="space-y-4">
                            {/* 2FA Toggle */}
                            <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                                <div>
                                    <p className="font-medium text-[#0B1F3A]">Two-Factor Authentication</p>
                                    <p className="text-sm text-slate-500">Require 2FA for admin login</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => handleToggle("twoFactor")}
                                    className={`w-12 h-6 rounded-full relative transition-colors duration-200 ease-in-out ${settings.twoFactor ? "bg-[#00C4A7]" : "bg-slate-300"
                                        }`}
                                >
                                    <div
                                        className={`absolute top-1 size-4 bg-white rounded-full transition-transform duration-200 ease-in-out ${settings.twoFactor ? "right-1" : "left-1"
                                            }`}
                                    />
                                </button>
                            </div>

                            {/* Session Timeout */}
                            <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                                <div>
                                    <p className="font-medium text-[#0B1F3A]">Session Timeout</p>
                                    <p className="text-sm text-slate-500">Auto logout after inactivity</p>
                                </div>
                                <select
                                    value={settings.sessionTimeout}
                                    onChange={(e) => handleSelectChange("sessionTimeout", e.target.value)}
                                    className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 outline-none focus:border-[#00C4A7]"
                                >
                                    <option value="15 minutes">15 minutes</option>
                                    <option value="30 minutes">30 minutes</option>
                                    <option value="1 hour">1 hour</option>
                                </select>
                            </div>

                            {/* Password Complexity */}
                            <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                                <div>
                                    <p className="font-medium text-[#0B1F3A]">Password Complexity</p>
                                    <p className="text-sm text-slate-500">Minimum security requirements</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => handleToggle("passwordComplexity")}
                                    className={`w-12 h-6 rounded-full relative transition-colors duration-200 ease-in-out ${settings.passwordComplexity ? "bg-[#00C4A7]" : "bg-slate-300"
                                        }`}
                                >
                                    <div
                                        className={`absolute top-1 size-4 bg-white rounded-full transition-transform duration-200 ease-in-out ${settings.passwordComplexity ? "right-1" : "left-1"
                                            }`}
                                    />
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Notification Settings */}
                    <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 shadow-sm">
                        <div className="flex items-center gap-3 mb-6">
                            <div className="p-3 rounded-xl bg-indigo-50 text-indigo-600">
                                <Bell className="w-6 h-6" />
                            </div>
                            <h3 className="text-xl font-bold font-display text-[#0B1F3A]">Notifications</h3>
                        </div>
                        <div className="space-y-4">
                            {/* Email Notifications */}
                            <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                                <div>
                                    <p className="font-medium text-[#0B1F3A]">Email Notifications</p>
                                    <p className="text-sm text-slate-500">Send email alerts</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => handleToggle("emailNotifications")}
                                    className={`w-12 h-6 rounded-full relative transition-colors duration-200 ease-in-out ${settings.emailNotifications ? "bg-[#00C4A7]" : "bg-slate-300"
                                        }`}
                                >
                                    <div
                                        className={`absolute top-1 size-4 bg-white rounded-full transition-transform duration-200 ease-in-out ${settings.emailNotifications ? "right-1" : "left-1"
                                            }`}
                                    />
                                </button>
                            </div>

                            {/* SMS Alerts */}
                            <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                                <div>
                                    <p className="font-medium text-[#0B1F3A]">SMS Alerts</p>
                                    <p className="text-sm text-slate-500">Critical incidents only</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => handleToggle("smsAlerts")}
                                    className={`w-12 h-6 rounded-full relative transition-colors duration-200 ease-in-out ${settings.smsAlerts ? "bg-[#00C4A7]" : "bg-slate-300"
                                        }`}
                                >
                                    <div
                                        className={`absolute top-1 size-4 bg-white rounded-full transition-transform duration-200 ease-in-out ${settings.smsAlerts ? "right-1" : "left-1"
                                            }`}
                                    />
                                </button>
                            </div>

                            {/* Push Notifications */}
                            <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                                <div>
                                    <p className="font-medium text-[#0B1F3A]">Push Notifications</p>
                                    <p className="text-sm text-slate-500">Mobile app alerts</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => handleToggle("pushNotifications")}
                                    className={`w-12 h-6 rounded-full relative transition-colors duration-200 ease-in-out ${settings.pushNotifications ? "bg-[#00C4A7]" : "bg-slate-300"
                                        }`}
                                >
                                    <div
                                        className={`absolute top-1 size-4 bg-white rounded-full transition-transform duration-200 ease-in-out ${settings.pushNotifications ? "right-1" : "left-1"
                                            }`}
                                    />
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* ANPR Vehicle Monitoring Settings */}
                    <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 shadow-sm">
                        <div className="flex items-center gap-3 mb-6">
                            <div className="p-3 rounded-xl bg-amber-50 text-amber-600">
                                <Car className="w-6 h-6" />
                            </div>
                            <h3 className="text-xl font-bold font-display text-[#0B1F3A]">Vehicle Monitoring</h3>
                        </div>
                        <div className="space-y-4">
                            {/* ANPR Toggle */}
                            <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                                <div>
                                    <p className="font-medium text-[#0B1F3A]">ANPR System</p>
                                    <p className="text-sm text-slate-500">Automatic plate recognition</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => handleToggle("anprSystem")}
                                    className={`w-12 h-6 rounded-full relative transition-colors duration-200 ease-in-out ${settings.anprSystem ? "bg-[#00C4A7]" : "bg-slate-300"
                                        }`}
                                >
                                    <div
                                        className={`absolute top-1 size-4 bg-white rounded-full transition-transform duration-200 ease-in-out ${settings.anprSystem ? "right-1" : "left-1"
                                            }`}
                                    />
                                </button>
                            </div>

                            {/* Visitor Alerts */}
                            <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                                <div>
                                    <p className="font-medium text-[#0B1F3A]">Visitor Alerts</p>
                                    <p className="text-sm text-slate-500">Notify residents of visitors</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => handleToggle("visitorAlerts")}
                                    className={`w-12 h-6 rounded-full relative transition-colors duration-200 ease-in-out ${settings.visitorAlerts ? "bg-[#00C4A7]" : "bg-slate-300"
                                        }`}
                                >
                                    <div
                                        className={`absolute top-1 size-4 bg-white rounded-full transition-transform duration-200 ease-in-out ${settings.visitorAlerts ? "right-1" : "left-1"
                                            }`}
                                    />
                                </button>
                            </div>

                            {/* Log Retention */}
                            <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                                <div>
                                    <p className="font-medium text-[#0B1F3A]">Log Retention</p>
                                    <p className="text-sm text-slate-500">Vehicle data storage</p>
                                </div>
                                <select
                                    value={settings.logRetention}
                                    onChange={(e) => handleSelectChange("logRetention", e.target.value)}
                                    className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 outline-none focus:border-[#00C4A7]"
                                >
                                    <option value="30 days">30 days</option>
                                    <option value="60 days">60 days</option>
                                    <option value="90 days">90 days</option>
                                </select>
                            </div>
                        </div>
                    </div>

                    {/* System Info Box */}
                    <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 shadow-sm">
                        <div className="flex items-center gap-3 mb-6">
                            <div className="p-3 rounded-xl bg-rose-50 text-rose-600">
                                <AlertTriangle className="w-6 h-6" />
                            </div>
                            <h3 className="text-xl font-bold font-display text-[#0B1F3A]">System Information</h3>
                        </div>
                        <div className="space-y-3">
                            <div className="flex justify-between items-center py-1">
                                <span className="text-slate-500 text-sm">Version</span>
                                <span className="font-mono text-sm font-semibold text-[#0B1F3A]">v2.4.1</span>
                            </div>
                            <div className="flex justify-between items-center py-1">
                                <span className="text-slate-500 text-sm">Last Backup</span>
                                <span className="text-sm font-semibold text-[#0B1F3A]">May 16, 2026 2:00 AM</span>
                            </div>
                            <div className="flex justify-between items-center py-1">
                                <span className="text-slate-500 text-sm">Database Status</span>
                                <span className="flex items-center gap-2 text-emerald-600 text-sm font-semibold">
                                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                                    Healthy
                                </span>
                            </div>
                            <div className="flex justify-between items-center py-1">
                                <span className="text-slate-500 text-sm">Active Cameras</span>
                                <span className="text-sm font-semibold text-[#0B1F3A]">8 / 8</span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Buttons */}
                <div className="flex gap-4 pt-2">
                    <button
                        type="button"
                        onClick={handleSave}
                        className="px-6 py-3 bg-[#00C4A7] hover:opacity-90 text-white rounded-xl font-medium text-sm transition-all shadow-sm"
                    >
                        Save Changes
                    </button>
                    <button
                        type="button"
                        onClick={handleReset}
                        className="flex items-center gap-2 px-6 py-3 bg-white text-[#0B1F3A] border border-[#E2E8F0] hover:bg-slate-50 rounded-xl font-medium text-sm transition-all shadow-sm"
                    >
                        <RefreshCw className="w-4 h-4 text-slate-400" />
                        <span>Reset to Default</span>
                    </button>
                </div>
            </main>
        </div>
    );
}