"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { getTodayDateInputValue, parseTimeToMinutes } from "@/lib/bookingAvailability";

type CalendarBooking = {
    id: string;
    facility_name: string;
    full_name: string;
    reservation_date: string;
    reservation_time: string;
    reservation_end_time: string | null;
    status: "Pending" | "Confirmed" | "Cancelled";
};

const dateKey = (year: number, month: number, day: number) => `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

export default function BookingCalendar({ reservations, loading, error, onOpenBooking }: {
    reservations: CalendarBooking[];
    loading: boolean;
    error: string;
    onOpenBooking: (id: string) => void;
}) {
    const [open, setOpen] = useState(false);
    const trigger = useRef<HTMLButtonElement>(null);

    return <>
        <button ref={trigger} type="button" onClick={() => setOpen(true)} aria-haspopup="dialog"
            className="flex min-h-[115px] items-center gap-4 rounded-2xl border border-teal-200 bg-teal-50 p-6 text-left shadow-sm transition hover:bg-teal-100 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-600 cursor-pointer">
            <CalendarDays aria-hidden="true" className="h-8 w-8 shrink-0 text-teal-700" />
            <span><span className="block text-lg font-bold text-[#0B1F3A]">Booking Calendar</span><span className="mt-1 block text-xs text-slate-600">View booked dates by month</span></span>
        </button>
        {open && <CalendarModal reservations={reservations} loading={loading} error={error}
            onClose={() => { setOpen(false); trigger.current?.focus(); }}
            onOpenBooking={id => { setOpen(false); onOpenBooking(id); }} />}
    </>;
}

function CalendarModal({ reservations, loading, error, onClose, onOpenBooking }: {
    reservations: CalendarBooking[];
    loading: boolean;
    error: string;
    onClose: () => void;
    onOpenBooking: (id: string) => void;
}) {
    const today = getTodayDateInputValue();
    const [month, setMonth] = useState(() => new Date(`${today.slice(0, 7)}-01T00:00:00`));
    const [selectedDate, setSelectedDate] = useState(today);
    const [facility, setFacility] = useState("All");
    const dialog = useRef<HTMLDivElement>(null);
    const closeButton = useRef<HTMLButtonElement>(null);
    const year = month.getFullYear();
    const monthNumber = month.getMonth();
    const monthLabel = month.toLocaleDateString("en-PH", { month: "long", year: "numeric" });
    const facilities = useMemo(() => [...new Set(reservations.map(item => item.facility_name))].sort(), [reservations]);
    const byDate = useMemo(() => {
        const days = new Map<string, CalendarBooking[]>();
        for (const booking of reservations) {
            if (booking.status === "Cancelled" || (facility !== "All" && booking.facility_name !== facility)) continue;
            const bookings = days.get(booking.reservation_date) ?? [];
            bookings.push(booking);
            days.set(booking.reservation_date, bookings);
        }
        for (const bookings of days.values()) bookings.sort((a, b) => parseTimeToMinutes(a.reservation_time) - parseTimeToMinutes(b.reservation_time));
        return days;
    }, [reservations, facility]);
    const selectedBookings = byDate.get(selectedDate) ?? [];
    const firstWeekday = new Date(year, monthNumber, 1).getDay();
    const dayCount = new Date(year, monthNumber + 1, 0).getDate();
    const cells = Math.ceil((firstWeekday + dayCount) / 7) * 7;

    useEffect(() => {
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        closeButton.current?.focus();
        return () => { document.body.style.overflow = previousOverflow; };
    }, []);

    function changeMonth(delta: number) {
        const next = new Date(year, monthNumber + delta, 1);
        setMonth(next);
        setSelectedDate(dateKey(next.getFullYear(), next.getMonth(), 1));
    }

    return <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-6" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
        <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="booking-calendar-title"
            className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-3xl bg-white p-4 text-slate-700 shadow-2xl sm:p-6"
            onKeyDown={event => {
                if (event.key === "Escape") { event.stopPropagation(); onClose(); }
                if (event.key !== "Tab") return;
                const controls = dialog.current?.querySelectorAll<HTMLElement>('button:not([disabled]), select:not([disabled]), [href], [tabindex="0"]');
                if (!controls?.length) return;
                const first = controls[0];
                const last = controls[controls.length - 1];
                if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
                else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
            }}>
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div><h2 id="booking-calendar-title" className="text-2xl font-bold text-[#0B1F3A]">Booking Calendar</h2><p className="mt-1 text-sm text-slate-500">Select a date to see its reservations. Cancelled bookings are excluded.</p></div>
                <button ref={closeButton} type="button" onClick={onClose} aria-label="Close booking calendar" className="rounded-full p-2 hover:bg-slate-100"><X aria-hidden="true" className="h-5 w-5" /></button>
            </div>
            <div className="my-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                    <button type="button" onClick={() => changeMonth(-1)} aria-label="Previous month" className="rounded-lg border border-slate-200 p-2 hover:bg-slate-50"><ChevronLeft aria-hidden="true" className="h-5 w-5" /></button>
                    <h3 aria-live="polite" className="min-w-36 text-center font-bold text-[#0B1F3A]">{monthLabel}</h3>
                    <button type="button" onClick={() => changeMonth(1)} aria-label="Next month" className="rounded-lg border border-slate-200 p-2 hover:bg-slate-50"><ChevronRight aria-hidden="true" className="h-5 w-5" /></button>
                    <button type="button" onClick={() => { setMonth(new Date(`${today.slice(0, 7)}-01T00:00:00`)); setSelectedDate(today); }} className="rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50">Today</button>
                </div>
                <div className="flex items-center gap-2 text-sm"><label htmlFor="calendar-facility">Facility</label><select id="calendar-facility" value={facility} onChange={event => setFacility(event.target.value)} className="max-w-56 rounded-lg border border-slate-200 p-2"><option value="All">All facilities</option>{facilities.map(name => <option key={name} value={name}>{name}</option>)}</select></div>
            </div>
            {error && <p role="alert" className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">Unable to refresh bookings. The calendar may be out of date.</p>}
            {loading && <p role="status" className="mb-3 text-sm text-slate-500">Refreshing bookings…</p>}
            <div className="grid gap-6 md:grid-cols-[1.2fr_1fr]">
                <div>
                    <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-500">{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(day => <div key={day} className="py-2">{day}</div>)}</div>
                    <div className="grid grid-cols-7 gap-1">
                        {Array.from({ length: cells }, (_, index) => {
                            const day = index - firstWeekday + 1;
                            if (day < 1 || day > dayCount) return <div key={index} aria-hidden="true" />;
                            const key = dateKey(year, monthNumber, day);
                            const bookings = byDate.get(key) ?? [];
                            const confirmed = bookings.filter(item => item.status === "Confirmed").length;
                            const pending = bookings.length - confirmed;
                            return <button key={key} type="button" onClick={() => setSelectedDate(key)} aria-pressed={selectedDate === key} aria-current={key === today ? "date" : undefined}
                                aria-label={`${key}: ${confirmed} confirmed, ${pending} pending bookings`}
                                className={`flex min-h-16 flex-col items-center justify-center rounded-xl border text-sm transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 ${selectedDate === key ? "border-teal-600 bg-teal-50 ring-1 ring-teal-600" : bookings.length ? "border-slate-200 bg-slate-50 hover:bg-teal-50" : "border-transparent hover:bg-slate-50"}`}>
                                <span className={key === today ? "flex h-6 w-6 items-center justify-center rounded-full bg-[#0B1F3A] font-bold text-white" : "font-semibold"}>{day}</span>
                                <span aria-hidden="true" className="mt-1 flex h-2 gap-1">{confirmed > 0 && <span className="h-2 w-2 rounded-full bg-emerald-500" />}{pending > 0 && <span className="h-2 w-2 rounded-full bg-amber-500" />}</span>
                                {bookings.length > 0 && <span aria-hidden="true" className="mt-1 text-[10px] text-slate-500">{bookings.length}</span>}
                            </button>;
                        })}
                    </div>
                    <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-600"><span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-emerald-500" />Confirmed</span><span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-amber-500" />Pending</span></div>
                    <p className="mt-2 text-xs text-slate-500">Numbers show bookings on that date, not full-day occupancy.</p>
                </div>
                <div className="rounded-2xl bg-slate-50 p-4" aria-live="polite">
                    <h3 className="font-bold text-[#0B1F3A]">{new Date(`${selectedDate}T00:00:00`).toLocaleDateString("en-PH", { weekday: "short", month: "long", day: "numeric", year: "numeric" })}</h3>
                    {selectedBookings.length === 0 ? <p className="mt-3 text-sm text-slate-500">{loading ? "Loading reservations…" : error ? "Booking information is unavailable." : "No active bookings for this date."}</p> : <ul className="mt-3 max-h-80 space-y-3 overflow-y-auto">
                        {selectedBookings.map(booking => <li key={booking.id}><button type="button" onClick={() => onOpenBooking(booking.id)} className="w-full rounded-xl border border-slate-200 bg-white p-3 text-left hover:border-teal-500">
                            <span className="block font-semibold text-[#0B1F3A]">{booking.facility_name}</span>
                            <span className="mt-1 block text-sm">{booking.reservation_time}{booking.reservation_end_time ? ` – ${booking.reservation_end_time}` : ""}</span>
                            <span className="mt-1 block text-xs text-slate-500">{booking.full_name}</span>
                            <span className={`mt-2 inline-block rounded-full px-2 py-1 text-xs font-semibold ${booking.status === "Confirmed" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{booking.status}</span>
                            <span className="mt-2 block text-xs font-semibold text-teal-700">View booking details →</span>
                        </button></li>)}
                    </ul>}
                </div>
            </div>
        </div>
    </div>;
}
