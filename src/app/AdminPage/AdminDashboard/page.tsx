"use client";

import React, { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Activity, Calendar, Car, Users } from 'lucide-react'
import { Sidebar } from '@/components/sideBar';
import { StatCard } from '@/components/statCard';
import { ServiceRequestsChart } from '@/components/serviceRequestChart';
import { VehicleTrafficChart } from '@/components/vechileTrafficChart';
import { RecentActivity } from '@/components/recentActivity';
import { createSupabaseBrowserClient } from '@/lib/supabase/browser';
import { isNvunityEmail } from '@/lib/auth/emailDomain';

//DashBoard Page
const AdminDashboardPage = () => {
    const router = useRouter();
    const [supabase] = useState(() => createSupabaseBrowserClient());
    const [checkingAuth, setCheckingAuth] = useState(true);

    useEffect(() => {
        if (!supabase) {
            router.replace('/AdminPage/AdminLogin');
            return;
        }

        let isMounted = true;

        const verifySession = async () => {
            const { data } = await supabase.auth.getSession();

            if (!isMounted) {
                return;
            }

            if (!data.session) {
                router.replace('/AdminPage/AdminLogin');
                return;
            }

            if (!isNvunityEmail(data.session.user.email ?? '')) {
                await supabase.auth.signOut();
                router.replace('/AdminPage/AdminLogin');
                return;
            }

            setCheckingAuth(false);
        };

        verifySession();

        const {
            data: { subscription },
        } = supabase.auth.onAuthStateChange((_event, session) => {
            if (!session) {
                router.replace('/AdminPage/AdminLogin');
            }
        });

        return () => {
            isMounted = false;
            subscription.unsubscribe();
        };
    }, [router, supabase]);

    if (checkingAuth) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-white text-[#0B1F3A]">
                <p className="text-sm font-medium">Verifying session...</p>
            </div>
        );
    }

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
        // {
        //     title: "Vehicle Logs Today",
        //     value: "245",
        //     icon: Car,
        //     trend: { value: "8%", isPositive: true },
        // },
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
                        Welcome back, Admin. Here&apos;s what&apos;s happening today.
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

export default AdminDashboardPage