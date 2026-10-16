"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";

export default function BookingInstructionsModal() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const helpButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <>
      <div className="flex items-center gap-3">
        <button
          ref={helpButtonRef}
          type="button"
          aria-label="How to book and pay"
          aria-haspopup="dialog"
          title="How to book and pay"
          onClick={() => dialogRef.current?.showModal()}
          className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-teal-300/40 bg-teal-400/10 text-2xl font-bold text-teal-200 transition hover:bg-teal-400/20 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-300"
        >
          <span aria-hidden="true">?</span>
        </button>
        <h1 className="min-w-0 text-base font-semibold leading-snug text-white sm:text-lg">Instructions for Booking and Payment</h1>
      </div>
      <dialog
        ref={dialogRef}
        aria-labelledby="booking-instructions-title"
        aria-describedby="booking-instructions-description"
        onClose={() => helpButtonRef.current?.focus()}
        className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 text-slate-700 shadow-2xl backdrop:bg-slate-950/75 backdrop:backdrop-blur-sm sm:p-8"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="booking-instructions-title" className="text-2xl font-bold text-[#0B1F3A]">How to book and pay</h2>
            <p id="booking-instructions-description" className="mt-2 text-sm text-slate-500">A quick guide for residents and visitors booking a facility.</p>
          </div>
          <button type="button" aria-label="Close booking instructions" onClick={() => dialogRef.current?.close()} className="rounded-xl p-3 transition hover:bg-slate-100">
            <X className="h-6 w-6" aria-hidden="true" />
          </button>
        </div>

        <section className="mt-6" aria-labelledby="booking-guide-heading">
          <h3 id="booking-guide-heading" className="text-lg font-bold text-[#0B1F3A]">1. Book your facility</h3>
          <ol className="mt-3 list-decimal space-y-3 pl-5 text-sm leading-relaxed">
            <li>Select <strong>Resident</strong> or <strong>Visitor</strong> in Reservation Type so the correct rates apply.</li>
            <li>Choose your facility and reservation date, then an available start time and duration. <strong>Multipurpose Hall and Second Floor Clubhouse:</strong> Choose tomorrow or later; same-day bookings are not allowed. <strong>Basketball Court:</strong> Same-day bookings are allowed, subject to availability.</li>
            <li>Enter your full name, email, purpose, and any contact or unit details that apply.</li>
            <li>Review the schedule and total price, then tap <strong>Submit Reservation Request</strong>.</li>
            <li>Save your reservation code and scan the QR code with your phone to open your reservation details.</li>
          </ol>
        </section>

        <section className="mt-6 rounded-2xl border border-teal-100 bg-teal-50 p-5" aria-labelledby="payment-guide-heading">
          <h3 id="payment-guide-heading" className="text-lg font-bold text-[#0B1F3A]">2. Pay at the cashier</h3>
          <ol className="mt-3 list-decimal space-y-3 pl-5 text-sm leading-relaxed">
            <li>Go to the <strong>Northview 2 Clubhouse Cashier</strong> and present your reservation code.</li>
            <li>Pay the <strong>50% initial payment</strong> shown after submission. Ask the cashier about accepted payment methods and settling the remaining balance.</li>
            <li><strong>Visitors:</strong> Full payment is required before your booking can be confirmed. <strong>Residents:</strong> Coordinate the remaining payment with the cashier.</li>
            <li>Keep your payment receipt. Your booking stays <strong>Pending</strong> until the admin records your payment and confirms the reservation.</li>
          </ol>
        </section>

        <button type="button" onClick={() => dialogRef.current?.close()} className="mt-6 min-h-12 w-full rounded-2xl bg-[#00C4A7] px-5 py-4 font-bold text-[#0B1F3A] transition hover:bg-teal-300">
          Got it, continue booking
        </button>
      </dialog>
    </>
  );
}
