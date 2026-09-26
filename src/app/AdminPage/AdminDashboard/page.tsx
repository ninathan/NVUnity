"use client";

import React, { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Activity, Calendar, Car, Users } from 'lucide-react'
import { Sidebar } from '@/components/sideBarAd';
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
    const [stats, setStats] = useState([
        {
            title: 'Active Service Requests',
            value: 0,
            icon: Activity,
            subtext: '0 urgent',
            trend: { value: '0%', isPositive: true },
        },
        {
            title: "Today's Reservations",
            value: 0,
            icon: Calendar,
            subtext: '0 confirmed',
            trend: { value: '0%', isPositive: true },
        },
        {
            title: 'Open Incidents',
            value: 0,
            icon: Car,
            subtext: '0 urgent',
            trend: { value: '0%', isPositive: false },
        },
        {
            title: 'Total Residents',
            value: 0,
            icon: Users,
            subtext: 'Registry records',
        },
    ]);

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

    useEffect(() => {
        const loadDashboardStats = async () => {
            try {
                const [serviceRequestsResponse, reservationsResponse, incidentResponse, vehicleResponse] = await Promise.all([
                    fetch('/api/service-requests', { cache: 'no-store' }),
                    fetch('/api/reservations', { cache: 'no-store' }),
                    fetch('/api/incident-reports', { cache: 'no-store' }),
                    fetch('/api/vehicle-monitoring', { cache: 'no-store' }),
                ]);

                const serviceRequestsPayload = await serviceRequestsResponse.json().catch(() => []);
                const reservationsPayload = await reservationsResponse.json().catch(() => ({ reservations: [] }));
                const incidentPayload = await incidentResponse.json().catch(() => ({ incidents: [] }));
                const vehiclePayload = await vehicleResponse.json().catch(() => ({ registry: [] }));

                const serviceRequests = Array.isArray(serviceRequestsPayload)
                    ? serviceRequestsPayload
                    : Array.isArray(serviceRequestsPayload.data)
                        ? serviceRequestsPayload.data
                        : [];

                const reservations = Array.isArray(reservationsPayload?.reservations)
                    ? reservationsPayload.reservations
                    : [];

                const incidents = Array.isArray(incidentPayload?.incidents)
                    ? incidentPayload.incidents
                    : [];

                const registry = Array.isArray(vehiclePayload?.registry)
                    ? vehiclePayload.registry
                    : [];

                const today = new Date().toISOString().slice(0, 10);
                const activeServiceRequests = serviceRequests.filter((request: any) => {
                    const status = String(request.status ?? '').trim();
                    return status === 'Pending' || status === 'In-Progress';
                }).length;
                const urgentServiceRequests = serviceRequests.filter((request: any) => String(request.priority ?? '').toLowerCase() === 'high').length;
                const todayReservations = reservations.filter((reservation: any) => String(reservation.reservation_date ?? '').slice(0, 10) === today).length;
                const confirmedReservations = reservations.filter((reservation: any) => reservation.status === 'Confirmed').length;
                const openIncidents = incidents.filter((incident: any) => incident.status !== 'Completed' && incident.status !== 'Cancelled').length;
                const urgentIncidents = incidents.filter((incident: any) => incident.status !== 'Completed' && incident.status !== 'Cancelled').length;

                setStats([
                    {
                        title: 'Active Service Requests',
                        value: activeServiceRequests,
                        icon: Activity,
                        subtext: `${urgentServiceRequests} urgent`,
                        trend: { value: `${Math.min(99, activeServiceRequests)}%`, isPositive: activeServiceRequests > 0 },
                    },
                    {
                        title: "Today's Reservations",
                        value: todayReservations,
                        icon: Calendar,
                        subtext: `${confirmedReservations} confirmed`,
                        trend: { value: `${Math.min(99, confirmedReservations)}%`, isPositive: confirmedReservations >= 0 },
                    },
                    {
                        title: 'Open Incidents',
                        value: openIncidents,
                        icon: Car,
                        subtext: `${urgentIncidents} active`,
                        trend: { value: `${Math.min(99, openIncidents)}%`, isPositive: openIncidents === 0 },
                    },
                    {
                        title: 'Total Residents',
                        value: registry.length,
                        icon: Users,
                        subtext: 'Registry records',
                    },
                ]);
            } catch (error) {
                console.error('Failed loading dashboard stats', error);
            }
        };

        void loadDashboardStats();
    }, []);

    if (checkingAuth) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-white text-[#0B1F3A]">
                <p className="text-sm font-medium">Verifying session...</p>
            </div>
        );
    }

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