"use client";

import React from 'react'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Activity, Calendar, Car, Users } from 'lucide-react'
import { Sidebar } from '@/components/sideBar';
import { StatCard } from '@/components/statCard';
import { ServiceRequestsChart } from '@/components/serviceRequestChart';
import { VehicleTrafficChart } from '@/components/vechileTrafficChart';
import { RecentActivity } from '@/components/recentActivity';

//DashBoard Page
const page = () => {
    // Configured data array matching your layout snapshot
    const stats = [
        {
            title: "Active Service Requests",
            value: "24",
            icon: Activity,
            subtext: "8 urgent",
            trend: { value: "12%", isPositive: false },
        },
        {
            title: "Today's Reservations",
            value: "12",
            icon: Calendar,
            trend: { value: "15%", isPositive: true },
        },
        {
            title: "Vehicle Logs Today",
            value: "245",
            icon: Car,
            trend: { value: "8%", isPositive: true },
        },
        {
            title: "Total Residents",
            value: "486",
            icon: Users,
        },
    ];

    return (
        <div className='flex bg-white min-h-screen'>
            <Sidebar />
            {/* Inner Screen Dashboard Window Component Container */}
            <div className="p-10 flex-1 space-y-8">
                <div>
                    <h1 className="text-4xl font-bold text-[#0B1F3A]">Dashboard Overview</h1>
                    <p className="text-[#717272] text-xl mt-1">
                        Welcome back, Admin. Here's what's happening today.
                    </p>
                </div>

                {/* Responsive Grid Component Layout Viewport */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                    {stats.map((stat, index) => (
                        <StatCard
                            key={index}
                            title={stat.title}
                            value={stat.value}
                            icon={stat.icon}
                            subtext={stat.subtext}
                            trend={stat.trend}
                        />
                    ))}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <ServiceRequestsChart />
                    <VehicleTrafficChart />
                </div>
                <div className="w-full">
                    <RecentActivity />
                </div>
            </div>
        </div>
    )
}

export default page