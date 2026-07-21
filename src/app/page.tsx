"use client";

import { useState, useEffect } from "react";
import {
  Shield,
  User,
  Phone,
  Home,
  Car,
  CheckCircle,
  ArrowLeft,
  Clock,
  Building2,
  Sparkles,
  RefreshCw,
  Camera,
  Calendar,
} from "lucide-react";
import Image from "next/image";

type KioskStep = "welcome" | "facilities" | "schedule" | "form" | "confirmation";

export default function KioskPage() {
  const [step, setStep] = useState<KioskStep>("welcome");

  return (
    <main className="h-screen w-screen overflow-hidden bg-gradient-to-br from-[#081225] via-[#0a1e30] to-[#0d7364] text-white select-none">
      {step === "welcome" && (
        <WelcomeStep
          onNext={() => setStep("form")}
          onViewFacilities={() => setStep("facilities")}
          onViewSchedule={() => setStep("schedule")}
        />
      )}
      {step === "facilities" && (
        <FacilitiesStep onBack={() => setStep("welcome")} />
      )}
      {step === "schedule" && (
        <ScheduleStep onBack={() => setStep("welcome")} />
      )}
      {step === "form" && (
        <FormStep
          onNext={() => setStep("confirmation")}
          onBack={() => setStep("welcome")}
        />
      )}
      {step === "confirmation" && (
        <ConfirmationStep onReset={() => setStep("welcome")} />
      )}
    </main>
  );
}

/* ============================================================================
   1. Welcome Step
   ============================================================================ */
function WelcomeStep({
  onNext,
  onViewFacilities,
  onViewSchedule,
}: {
  onNext: () => void;
  onViewFacilities: () => void;
  onViewSchedule: () => void;
}) {
  return (
    <div className="h-full w-full flex flex-col justify-between items-center p-6 sm:p-10 md:p-14 text-center">
      {/* Spacer for top balance */}
      <div className="h-4 sm:h-8" />

      {/* Center Content Section */}
      <div className="max-w-4xl mx-auto flex flex-col items-center gap-6 sm:gap-8 my-auto">
        {/* Shield Icon Container */}
        <div className="p-6 sm:p-7 rounded-3xl bg-slate-800/40 border border-slate-600/30 backdrop-blur-md shadow-2xl">
          <Shield className="w-16 h-16 sm:w-20 sm:h-20 md:w-24 md:h-24 text-white stroke-[1.5]" />
        </div>

        {/* Headings */}
        <div className="space-y-2 sm:space-y-3">
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-white">
            Welcome to NVUnity
          </h1>
          <p className="text-xl sm:text-2xl md:text-3xl font-medium text-slate-200">
            Northview II Homeowners Association
          </p>
        </div>

        {/* Description */}
        <p className="text-base sm:text-lg md:text-xl text-slate-300 max-w-xl font-normal leading-relaxed">
          Please register as a visitor to notify your host and receive entry access.
        </p>

        {/* Action Buttons (3-Column Layout) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full max-w-3xl pt-4">
          {/* Register Button */}
          <button
            type="button"
            onClick={onNext}
            className="w-full py-4 sm:py-5 px-4 bg-white hover:bg-slate-100 active:scale-[0.98] text-[#0B1F3A] rounded-2xl font-bold text-lg shadow-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <User className="w-5 h-5 text-[#00C4A7]" />
            <span>Register Visitor</span>
          </button>

          {/* View Facilities Button */}
          <button
            type="button"
            onClick={onViewFacilities}
            className="w-full py-4 sm:py-5 px-4 bg-[#00C4A7]/20 border-2 border-[#00C4A7]/60 hover:bg-[#00C4A7]/30 active:scale-[0.98] text-white rounded-2xl font-bold text-lg backdrop-blur-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-5 h-5 text-[#00C4A7]" />
            <span>Facilities</span>
          </button>

          {/* View Schedule Button */}
          <button
            type="button"
            onClick={onViewSchedule}
            className="w-full py-4 sm:py-5 px-4 bg-[#00C4A7]/20 border-2 border-[#00C4A7]/60 hover:bg-[#00C4A7]/30 active:scale-[0.98] text-white rounded-2xl font-bold text-lg backdrop-blur-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Calendar className="w-5 h-5 text-[#00C4A7]" />
            <span>Schedule</span>
          </button>
        </div>
      </div>

      {/* Footer Text */}
      <div className="text-xs sm:text-sm text-teal-300/80 font-medium tracking-wide">
        Touch anywhere to begin
      </div>
    </div>
  );
}

/* ============================================================================
   2. Community Facilities Step
   ============================================================================ */
function FacilitiesStep({ onBack }: { onBack: () => void }) {
  const facilities = [
    { title: "BasketBall Court", hours: "06:00 AM - 10:00 PM", capacity: "150 Max Capacity (Full/half-court)", status: "Open" },
    { title: "Event Hall", hours: "06:00 AM - 11:00 PM", capacity: "100 Max Capacity", status: "Open" },
    { title: "Clubhouse Roof Deck", hours: "07:00 AM - 08:00 PM", capacity: "50 Max Capacity", status: "Open" },
  ];

  return (
    <div className="h-full w-full flex flex-col justify-between p-6 sm:p-10 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-4 border-b border-slate-700/60 pb-4">
        <button
          type="button"
          onClick={onBack}
          className="p-3.5 bg-slate-800/60 border border-slate-700 hover:bg-slate-700/80 rounded-2xl text-white active:scale-95 transition-all cursor-pointer"
        >
          <ArrowLeft className="w-6 h-6" />
        </button>
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold text-white">Community Facilities</h2>
          <p className="text-sm text-slate-300">Current availability and operating hours</p>
        </div>
      </div>

      {/* Facility Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 my-auto py-4">
        {facilities.map((fac, i) => (
          <div
            key={i}
            className="p-6 bg-slate-800/40 border border-slate-700/60 rounded-2xl backdrop-blur-md space-y-3"
          >
            <div className="flex justify-between items-start">
              <h3 className="font-bold text-xl text-white">{fac.title}</h3>
              <span
                className={`text-xs px-3 py-1 rounded-full font-semibold ${
                  fac.status === "Open"
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                    : "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                }`}
              >
                {fac.status}
              </span>
            </div>
            <p className="text-sm text-slate-300 flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#00C4A7]" />
              {fac.hours}
            </p>
            <p className="text-md text-white font-bold">
              <span>• </span>{fac.capacity}
            </p>
          </div>
        ))}
      </div>

      {/* Footer Return Button */}
      <button
        type="button"
        onClick={onBack}
        className="w-full py-4 sm:py-5 bg-white text-[#0B1F3A] hover:bg-slate-100 font-bold text-lg sm:text-xl rounded-2xl shadow-lg active:scale-[0.98] transition-all cursor-pointer"
      >
        Return to Home
      </button>
    </div>
  );
}

/* ============================================================================
   3. Facility Schedule Step
   ============================================================================ */
function ScheduleStep({ onBack }: { onBack: () => void }) {
  const [timeString, setTimeString] = useState("09:37 PM");
  const [dateString, setDateString] = useState("Saturday, May 16, 2026");

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTimeString(
        now.toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        })
      );
      setDateString(
        now.toLocaleDateString("en-US", {
          weekday: "long",
          month: "short",
          day: "numeric",
          year: "numeric",
        })
      );
    };

    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const scheduleData = [
    {
      facility: "Basketball Court",
      slots: [
        { time: "8:00 AM", status: "Available", type: "available" },
        { time: "10:00 AM", status: "Unit 3A", type: "reserved" },
        { time: "12:00 NN", status: "Available", type: "available" },
        { time: "12:00 NN", status: "Unit 5", type: "active", isNow: true },
      ],
    },
    {
      facility: "Event Hall 1",
      slots: [
        { time: "8:00 AM", status: "Available", type: "available" },
        { time: "10:00 AM", status: "Unit 3A", type: "reserved" },
        { time: "12:00 NN", status: "Available", type: "available" },
        { time: "12:00 NN", status: "Unit 5", type: "active", isNow: true },
      ],
    },
    {
      facility: "Event Hall 2",
      slots: [
        { time: "8:00 AM", status: "Available", type: "available" },
        { time: "10:00 AM", status: "Unit 3A", type: "reserved" },
        { time: "12:00 NN", status: "Available", type: "available" },
        { time: "12:00 NN", status: "Unit 5", type: "active", isNow: true },
      ],
    },
  ];

  return (
    <div className="h-full w-full bg-[#EBF0F5] text-slate-900 flex flex-col overflow-y-auto">
      {/* Top Header */}
      <header className="bg-[#0B1F3A] text-white px-6 sm:px-10 py-4 flex items-center justify-between shadow-md">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onBack}
            className="p-3 bg-slate-800 border border-slate-700 hover:bg-slate-700 text-white rounded-xl active:scale-95 transition-all cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="w-11 h-11 rounded-full bg-emerald-600 border-2 border-yellow-400 flex items-center justify-center font-bold text-xs text-center leading-tight shadow-sm">
            <Image src="/NVUnityLogo.png" alt="NVUnity Logo" width={44} height={44} />
          </div>

          <div>
            <h1 className="text-xl sm:text-3xl font-extrabold tracking-wide">
              NVUnity Facility Schedule
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 font-medium">
              Northview II Homeowners Association
            </p>
          </div>
        </div>

        {/* Live Time Display */}
        <div className="flex items-center gap-3 text-right">
          <Clock className="w-8 h-8 text-white stroke-[1.8]" />
          <div className="flex flex-col">
            <span className="text-xl sm:text-2xl font-mono font-bold tracking-wider leading-none">
              {timeString}
            </span>
            <span className="text-xs text-slate-400 mt-1">{dateString}</span>
          </div>
        </div>
      </header>

      {/* Main Schedule Columns */}
      <main className="flex-1 p-6 sm:p-10 max-w-7xl mx-auto w-full flex flex-col justify-between gap-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 w-full">
          {scheduleData.map((col, idx) => (
            <div key={idx} className="flex flex-col">
              {/* Column Header */}
              <div className="bg-[#0B1F3A] text-white py-4 px-6 rounded-t-2xl text-center shadow-md">
                <h2 className="font-mono text-xl font-bold tracking-wider">
                  {col.facility}
                </h2>
              </div>

              {/* Slots List */}
              <div className="bg-white rounded-b-2xl p-4 shadow-sm space-y-3 flex-1">
                {col.slots.map((slot, sIdx) => {
                  if (slot.type === "active") {
                    return (
                      <div
                        key={sIdx}
                        className="bg-[#00C4A7] text-white p-4 rounded-xl relative shadow-sm"
                      >
                        <div className="flex justify-between items-start">
                          <span className="font-mono text-2xl font-bold tracking-wider">
                            {slot.time}
                          </span>
                          {slot.isNow && (
                            <span className="text-xs font-medium flex items-center gap-1 opacity-90">
                              <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                              Now
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-semibold mt-1 opacity-95">
                          {slot.status}
                        </p>
                      </div>
                    );
                  }

                  if (slot.type === "reserved") {
                    return (
                      <div
                        key={sIdx}
                        className="bg-[#FFF4C9] border border-[#F3E29F] p-4 rounded-xl shadow-sm"
                      >
                        <span className="font-mono text-2xl font-bold text-slate-900 tracking-wider block">
                          {slot.time}
                        </span>
                        <p className="text-sm font-bold text-[#4D9235] mt-1">
                          {slot.status}
                        </p>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={sIdx}
                      className="bg-[#EDEDED] p-4 rounded-xl shadow-sm"
                    >
                      <span className="font-mono text-2xl font-bold text-slate-900 tracking-wider block">
                        {slot.time}
                      </span>
                      <p className="text-sm font-bold text-[#4D9235] mt-1">
                        {slot.status}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Bottom Navigation Button */}
        <button
          type="button"
          onClick={onBack}
          className="w-full py-4 bg-[#0B1F3A] hover:bg-[#0f294d] text-white font-bold text-lg rounded-2xl shadow-lg active:scale-[0.98] transition-all cursor-pointer mt-2"
        >
          Return to Home
        </button>
      </main>
    </div>
  );
}

/* ============================================================================
   4. Visitor Registration Form Step
   ============================================================================ */
function FormStep({ onNext, onBack }: { onNext: () => void; onBack: () => void }) {
  return (
    <div className="h-full w-full flex flex-col justify-between p-6 sm:p-10 max-w-4xl mx-auto overflow-y-auto">
      {/* Form Header */}
      <div className="flex items-center justify-between pb-4 border-b border-slate-700/60">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onBack}
            className="p-3.5 bg-slate-800/60 border border-slate-700 hover:bg-slate-700/80 rounded-2xl text-white active:scale-95 transition-all cursor-pointer"
          >
            <ArrowLeft className="w-6 h-6" />
          </button>
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-white">Visitor Registration</h2>
            <p className="text-sm text-slate-300">Enter your details to generate an entry pass</p>
          </div>
        </div>
      </div>

      {/* Touch-Optimized Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onNext();
        }}
        className="grid grid-cols-1 sm:grid-cols-2 gap-5 my-auto py-6"
      >
        {/* 1. Name Section */}
        <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* First Name */}
          <div className="space-y-2">
            <label className="text-sm font-semibold text-slate-200 flex items-center gap-2">
              <User className="w-4 h-4 text-[#00C4A7]" /> First Name *
            </label>
            <input
              required
              type="text"
              placeholder="e.g. Juan"
              className="w-full px-5 py-4 bg-slate-800/60 border border-slate-700 rounded-2xl text-lg text-white placeholder-slate-400 outline-none focus:border-[#00C4A7] focus:ring-1 focus:ring-[#00C4A7]"
            />
          </div>

          {/* Middle Name */}
          <div className="space-y-2">
            <label className="text-sm font-semibold text-slate-200 flex items-center gap-2">
              <User className="w-4 h-4 text-[#00C4A7]" /> Middle Name
            </label>
            <input
              type="text"
              placeholder="e.g. Pedro"
              className="w-full px-5 py-4 bg-slate-800/60 border border-slate-700 rounded-2xl text-lg text-white placeholder-slate-400 outline-none focus:border-[#00C4A7] focus:ring-1 focus:ring-[#00C4A7]"
            />
          </div>

          {/* Last Name */}
          <div className="space-y-2">
            <label className="text-sm font-semibold text-slate-200 flex items-center gap-2">
              <User className="w-4 h-4 text-[#00C4A7]" /> Last Name *
            </label>
            <input
              required
              type="text"
              placeholder="e.g. Dela Cruz"
              className="w-full px-5 py-4 bg-slate-800/60 border border-slate-700 rounded-2xl text-lg text-white placeholder-slate-400 outline-none focus:border-[#00C4A7] focus:ring-1 focus:ring-[#00C4A7]"
            />
          </div>
        </div>

        <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* Mobile Number */}
          <div className="space-y-2">
            <label className="text-sm font-semibold text-slate-200 flex items-center gap-2">
              <Phone className="w-4 h-4 text-[#00C4A7]" /> Mobile Number *
            </label>
            <input
              required
              type="tel"
              placeholder="+1 (555) 000-0000"
              className="w-full px-5 py-4 bg-slate-800/60 border border-slate-700 rounded-2xl text-lg text-white placeholder-slate-400 outline-none focus:border-[#00C4A7] focus:ring-1 focus:ring-[#00C4A7]"
            />
          </div>

          {/* Unit / House # */}
          <div className="space-y-2">
            <label className="text-sm font-semibold text-slate-200 flex items-center gap-2">
              <Home className="w-4 h-4 text-[#00C4A7]" /> Unit / House # *
            </label>
            <input
              required
              type="text"
              placeholder="e.g. Unit 4B - Block 12"
              className="w-full px-5 py-4 bg-slate-800/60 border border-slate-700 rounded-2xl text-lg text-white placeholder-slate-400 outline-none focus:border-[#00C4A7] focus:ring-1 focus:ring-[#00C4A7]"
            />
          </div>

          {/* Vehicle Plate */}
          <div className="space-y-2">
            <label className="text-sm font-semibold text-slate-200 flex items-center gap-2">
              <Car className="w-4 h-4 text-[#00C4A7]" /> Vehicle Plate (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. ABC-1234"
              className="w-full px-5 py-4 bg-slate-800/60 border border-slate-700 rounded-2xl text-lg text-white placeholder-slate-400 outline-none focus:border-[#00C4A7] focus:ring-1 focus:ring-[#00C4A7]"
            />
          </div>

          {/* Purpose of Visit */}
          <div className="sm:col-span-3 space-y-2">
            <label className="text-sm font-semibold text-slate-200 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#00C4A7]" /> Purpose of Visit *
            </label>
            <input
              required
              type="text"
              placeholder="e.g. Visiting a friend, attending a meeting, etc."
              className="w-full px-5 py-4 bg-slate-800/60 border border-slate-700 rounded-2xl text-lg text-white placeholder-slate-400 outline-none focus:border-[#00C4A7] focus:ring-1 focus:ring-[#00C4A7]"
            />
          </div>

          {/* ID Photo Capture */}
          <div className="sm:col-span-3 space-y-2 pt-2">
            <label className="text-sm font-semibold text-slate-200 flex items-center gap-2">
              <Camera className="w-4 h-4 text-[#00C4A7]" /> ID Photo Capture *
            </label>

            <div className="w-full border-2 border-dashed border-slate-700/80 hover:border-[#00C4A7]/60 bg-slate-800/40 rounded-2xl p-6 flex flex-col items-center justify-center gap-3 transition-colors">
              <Camera className="w-10 h-10 text-slate-300" />
              <p className="text-sm sm:text-base text-slate-300 font-medium text-center">
                Position Yourself in Front of Camera
              </p>
              <button
                type="button"
                className="mt-1 px-8 py-3 bg-[#0B1F3A] hover:bg-[#0f294d] active:scale-95 border border-slate-700 text-white font-bold rounded-xl text-base transition-all shadow-md cursor-pointer"
              >
                Capture Photo
              </button>
            </div>
          </div>
        </div>

        {/* Submit Button */}
        <div className="sm:col-span-2 pt-2">
          <button
            type="submit"
            className="w-full py-5 bg-[#00C4A7] hover:bg-[#00b398] active:scale-[0.98] text-[#0B1F3A] font-extrabold text-xl rounded-2xl shadow-xl transition-all cursor-pointer"
          >
            Submit & Generate Pass
          </button>
        </div>
      </form>
    </div>
  );
}

/* ============================================================================
   5. Confirmation Step
   ============================================================================ */
function ConfirmationStep({ onReset }: { onReset: () => void }) {
  return (
    <div className="h-full w-full flex flex-col justify-between items-center p-6 sm:p-10 text-center max-w-2xl mx-auto">
      <div className="h-4 sm:h-8" />

      <div className="my-auto space-y-6 w-full">
        {/* Checkmark */}
        <div className="inline-flex p-6 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 animate-bounce">
          <CheckCircle className="w-20 h-20 sm:w-24 sm:h-24" />
        </div>

        <div className="space-y-2">
          <h2 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight">Access Granted!</h2>
          <p className="text-slate-300 text-base sm:text-lg">
            Your visitor entry pass has been registered and sent to your host.
          </p>
        </div>

        {/* Digital Pass Badge */}
        <div className="bg-slate-800/60 border border-slate-700/80 p-6 rounded-3xl text-left space-y-3 font-mono backdrop-blur-md">
          <div className="flex justify-between border-b border-slate-700 pb-3 text-slate-400 text-base">
            <span>PASS NUMBER</span>
            <span className="text-[#00C4A7] font-bold">VK-89204</span>
          </div>
          <div className="flex justify-between text-slate-300 text-base">
            <span>STATUS</span>
            <span className="text-emerald-400 font-bold">ACTIVE</span>
          </div>
          <div className="flex justify-between text-slate-300 text-base">
            <span>VALID UNTIL</span>
            <span>TODAY, 11:59 PM</span>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onReset}
        className="w-full py-5 bg-white text-[#0B1F3A] hover:bg-slate-100 font-bold text-xl rounded-2xl shadow-xl active:scale-[0.98] transition-all flex items-center justify-center gap-3 cursor-pointer"
      >
        <RefreshCw className="w-6 h-6 text-[#00C4A7]" />
        <span>Return to Start</span>
      </button>
    </div>
  );
}