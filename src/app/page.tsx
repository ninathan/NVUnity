"use client";

import { useEffect, useMemo, useState } from "react";
import { Html5QrcodeScanner } from "html5-qrcode";
import QRCode from "react-qr-code";
import {
  ArrowLeft,
  BadgeInfo,
  Building2,
  Calendar,
  CheckCircle,
  Clock,
  MapPin,
  RefreshCw,
  Shield,
  Users,
} from "lucide-react";

type KioskStep = "welcome" | "reserve" | "validate" | "confirmation";

type Facility = {
  name: string;
  hours: string;
  capacity: string;
  location: string;
  status: "Available" | "Booked";
  openingTime: string;
  closingTime: string;
  residentHourlyRate: number;
  visitorHourlyRate: number;
  residentBaseRate?: number;
  visitorBaseRate?: number;
  residentExtensionRate?: number;
  visitorExtensionRate?: number;
  baseDurationMinutes?: number;
};

type ReservationType = "Resident" | "Visitor";

type ReservationStatus = "Pending" | "Confirmed" | "Cancelled";

type ReservationRecord = {
  id: string;
  reservation_code: string;
  reservation_type: ReservationType;
  full_name: string;
  email: string;
  phone: string | null;
  unit_number: string | null;
  facility_name: string;
  reservation_date: string;
  reservation_time: string;
  reservation_end_time: string | null;
  price_per_hour: number;
  total_price: number;
  purpose: string;
  status: ReservationStatus;
  qr_payload: string;
  created_at: string;
};

type ReservationFormState = {
  reservationType: ReservationType;
  fullName: string;
  email: string;
  phone: string;
  unitNumber: string;
  purpose: string;
};

type SubmissionReceipt = {
  reservation: ReservationRecord;
  validationUrl: string;
};

const facilities: Facility[] = [
  {
    name: "Basketball Court",
    hours: "06:00 AM - 10:00 PM",
    capacity: "150 max capacity",
    location: "15 Altis Street, Northview II, Quezon City",
    status: "Available",
    openingTime: "06:00 AM",
    closingTime: "10:00 PM",
    residentHourlyRate: 250,
    visitorHourlyRate: 350,
  },
  {
    name: "Multipurpose Hall",
    hours: "06:00 AM - 11:00 PM",
    capacity: "100 max capacity",
    location: "Almaciga, cor Yakal, Northview II, Quezon City",
    status: "Available",
    openingTime: "06:00 AM",
    closingTime: "11:00 PM",
    residentHourlyRate: 7500,
    visitorHourlyRate: 7500,
    residentBaseRate: 7500,
    visitorBaseRate: 7500,
    residentExtensionRate: 1000,
    visitorExtensionRate: 1000,
    baseDurationMinutes: 180,
  },
  {
    name: "Second Floor Clubhouse",
    hours: "07:00 AM - 08:00 PM",
    capacity: "50 max capacity",
    location: "Almaciga, cor Yakal, Northview II, Quezon City",
    status: "Available",
    openingTime: "07:00 AM",
    closingTime: "08:00 PM",
    residentHourlyRate: 300,
    visitorHourlyRate: 300,
    residentBaseRate: 300,
    visitorBaseRate: 300,
    residentExtensionRate: 300,
    visitorExtensionRate: 300,
  },
];

const reservationTypeOptions: Array<{ label: string; value: ReservationType; description: string }> = [
  { label: "Resident", value: "Resident", description: "For homeowners or tenants" },
  { label: "Visitor", value: "Visitor", description: "For guests and outside visitors" },
];

function getTodayDateInputValue() {
  return new Date().toISOString().slice(0, 10);
}

function isBlockingReservation(status: ReservationStatus) {
  return status === "Confirmed" || status === "Pending";
}

function isPastDate(dateValue: string) {
  return dateValue < getTodayDateInputValue();
}

function extractReservationCode(inputValue: string) {
  const trimmedValue = inputValue.trim();

  if (!trimmedValue) {
    return "";
  }

  try {
    const url = new URL(trimmedValue);
    const codeFromQuery = url.searchParams.get("code");

    if (codeFromQuery) {
      return codeFromQuery.trim();
    }
  } catch {
    // Not a URL; fall through to direct code handling.
  }

  return trimmedValue;
}

function generateTimeSlots(openingTime: string, closingTime: string) {
  const slots: string[] = [];
  const startMinutes = parseTimeToMinutes(openingTime);
  const endMinutes = parseTimeToMinutes(closingTime);

  for (let currentMinutes = startMinutes; currentMinutes < endMinutes; currentMinutes += 30) {
    const currentHour = Math.floor(currentMinutes / 60);
    const currentMinute = currentMinutes % 60;
    const period = currentHour >= 12 ? "PM" : "AM";
    const hour12 = currentHour % 12 === 0 ? 12 : currentHour % 12;

    slots.push(`${hour12.toString().padStart(2, "0")}:${currentMinute.toString().padStart(2, "0")} ${period}`);
  }

  return slots;
}

function parseTimeToMinutes(timeValue: string) {
  const [timePart, period] = timeValue.split(" ");
  const [hoursValue, minutesValue] = timePart.split(":");
  let hours = Number(hoursValue);
  const minutes = Number(minutesValue);

  if (period === "AM") {
    if (hours === 12) {
      hours = 0;
    }
  } else if (hours !== 12) {
    hours += 12;
  }

  return hours * 60 + minutes;
}

function formatReservationRange(startTime: string, endTime: string | null) {
  return endTime ? `${startTime} - ${endTime}` : startTime;
}
// 
function formatDurationLabel(durationMinutes: number) {
  if (durationMinutes < 60) {
    return `${durationMinutes}m`;
  }

  const hours = Math.floor(durationMinutes / 60);
  const minutes = durationMinutes % 60;

  if (minutes === 0) {
    return `${hours}h`;
  }

  return `${hours}h ${minutes}m`;
}

function formatCurrency(amount: number | string | null | undefined) {
  const numericAmount = typeof amount === "number" ? amount : Number(amount ?? 0);

  if (!Number.isFinite(numericAmount)) {
    return new Intl.NumberFormat("en-PH", {
      style: "currency",
      currency: "PHP",
      maximumFractionDigits: 0,
    }).format(0);
  }

  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    maximumFractionDigits: 0,
  }).format(numericAmount);
}

function getFacilityRate(facilityName: string, reservationType: ReservationType) {
  const facility = facilities.find((entry) => entry.name === facilityName);

  if (!facility) {
    return 0;
  }

  return reservationType === "Visitor"
    ? facility.visitorBaseRate ?? facility.visitorHourlyRate
    : facility.residentBaseRate ?? facility.residentHourlyRate;
}

function getFacilityRateDisplay(facilityName: string, reservationType: ReservationType) {
  const facility = facilities.find((entry) => entry.name === facilityName);

  if (!facility) {
    return "₱0/hr";
  }

  if (facility.name === "Multipurpose Hall") {
    return "₱7,500 for first 3 hrs, then ₱1,000/hr";
  }

  if (facility.name === "Second Floor Clubhouse") {
    return "₱300/hr, extension ₱300/hr";
  }

  const hourlyRate = reservationType === "Visitor" ? facility.visitorHourlyRate : facility.residentHourlyRate;
  return `${formatCurrency(hourlyRate)}/hr`;
}

function calculateReservationPrice(facilityName: string, reservationType: ReservationType, durationMinutes: number) {
  const facility = facilities.find((entry) => entry.name === facilityName);

  if (!facility) {
    return 0;
  }

  const baseRate = reservationType === "Visitor"
    ? facility.visitorBaseRate ?? facility.visitorHourlyRate
    : facility.residentBaseRate ?? facility.residentHourlyRate;
  const extensionRate = reservationType === "Visitor"
    ? facility.visitorExtensionRate ?? facility.visitorHourlyRate
    : facility.residentExtensionRate ?? facility.residentHourlyRate;
  const baseDurationMinutes = facility.baseDurationMinutes ?? 0;

  if (baseDurationMinutes > 0 && durationMinutes > baseDurationMinutes) {
    const extraMinutes = durationMinutes - baseDurationMinutes;
    const extraHours = Math.ceil(extraMinutes / 60);
    return baseRate + extraHours * extensionRate;
  }

  if (baseDurationMinutes > 0) {
    return baseRate;
  }

  return Math.round((baseRate * durationMinutes) / 60);
}

function addMinutesToTime(timeValue: string, minutesToAdd: number) {
  const totalMinutes = parseTimeToMinutes(timeValue) + minutesToAdd;
  const hours24 = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const period = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;

  return `${hours12.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")} ${period}`;
}

function findMaxAvailableDuration(startTime: string, closingTime: string, occupiedSlots: Set<string>) {
  const startMinutes = parseTimeToMinutes(startTime);
  const closingMinutes = parseTimeToMinutes(closingTime);
  let maxDuration = 0;

  for (let currentMinutes = startMinutes + 30; currentMinutes <= closingMinutes; currentMinutes += 30) {
    const endTime = addMinutesToTime(startTime, currentMinutes - startMinutes);
    const endMinutes = parseTimeToMinutes(endTime);
    let conflict = false;

    for (let slotMinutes = startMinutes; slotMinutes < endMinutes; slotMinutes += 30) {
      const currentHour = Math.floor(slotMinutes / 60);
      const currentMinute = slotMinutes % 60;
      const period = currentHour >= 12 ? "PM" : "AM";
      const normalizedHour = currentHour % 12 === 0 ? 12 : currentHour % 12;
      const slot = `${normalizedHour.toString().padStart(2, "0")}:${currentMinute.toString().padStart(2, "0")} ${period}`;

      if (occupiedSlots.has(slot)) {
        conflict = true;
        break;
      }
    }

    if (conflict) {
      break;
    }

    maxDuration = endMinutes - startMinutes;
  }

  return maxDuration;
}

function getAvailableDurations(startTime: string, closingTime: string, occupiedSlots: Set<string>) {
  const maxDuration = findMaxAvailableDuration(startTime, closingTime, occupiedSlots);
  const durations: number[] = [];

  // Generate durations in 1-hour increments (60 minutes) up to the maximum available duration
  for (let duration = 60; duration <= maxDuration; duration += 60) {
    durations.push(duration);
  }

  return durations;
}

function getOccupiedTimeSlots(reservations: ReservationRecord[]) {
  const occupied = new Set<string>();

  reservations.forEach((reservation) => {
    const startMinutes = parseTimeToMinutes(reservation.reservation_time);
    const endMinutes = parseTimeToMinutes(reservation.reservation_end_time ?? reservation.reservation_time);

    for (let currentMinutes = startMinutes; currentMinutes < endMinutes; currentMinutes += 30) {
      const currentHour = Math.floor(currentMinutes / 60);
      const currentMinute = currentMinutes % 60;
      const period = currentHour >= 12 ? "PM" : "AM";
      const normalizedHour = currentHour % 12 === 0 ? 12 : currentHour % 12;
      occupied.add(`${normalizedHour.toString().padStart(2, "0")}:${currentMinute.toString().padStart(2, "0")} ${period}`);
    }
  });

  return occupied;
}

function formatReservationDate(dateValue: string) {
  return new Date(`${dateValue}T00:00:00`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function KioskPage() {
  const [step, setStep] = useState<KioskStep>("welcome");
  const [reservations, setReservations] = useState<ReservationRecord[]>([]);
  const [loadingReservations, setLoadingReservations] = useState(false);
  const [reservationError, setReservationError] = useState("");
  const [validationCode, setValidationCode] = useState("");
  const [validationLoading, setValidationLoading] = useState(false);
  const [validationMessage, setValidationMessage] = useState("");
  const [validationResult, setValidationResult] = useState<ReservationRecord | null>(null);
  const [validationScannerActive, setValidationScannerActive] = useState(false);
  const [submission, setSubmission] = useState<SubmissionReceipt | null>(null);
  const [selectedFacility, setSelectedFacility] = useState<Facility>(facilities[0]);
  const [selectedDate, setSelectedDate] = useState(getTodayDateInputValue());
  const [selectedTime, setSelectedTime] = useState("");
  const [selectedDurationMinutes, setSelectedDurationMinutes] = useState(60);
  const [formState, setFormState] = useState<ReservationFormState>({
    reservationType: "Resident",
    fullName: "",
    email: "",
    phone: "",
    unitNumber: "",
    purpose: "",
  });

  const loadReservations = async () => {
    setLoadingReservations(true);
    setReservationError("");

    try {
      const response = await fetch("/api/reservations", { cache: "no-store" });
      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error || "Unable to load reservations.");
      }

      setReservations(payload.reservations ?? []);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to load reservations.";
      setReservationError(message);
    } finally {
      setLoadingReservations(false);
    }
  };

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void loadReservations();
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, []);

  const allScheduledReservations = useMemo(
    () =>
      [...reservations].sort((left, right) => {
        const leftStamp = `${left.reservation_date}T${left.reservation_time}`;
        const rightStamp = `${right.reservation_date}T${right.reservation_time}`;
        return leftStamp.localeCompare(rightStamp);
      }),
    [reservations],
  );

  const selectedFacilityReservations = useMemo(
    () =>
      reservations.filter(
        (reservation) =>
          reservation.facility_name === selectedFacility.name &&
          reservation.reservation_date === selectedDate &&
          isBlockingReservation(reservation.status),
      ),
    [reservations, selectedDate, selectedFacility.name],
  );

  const occupiedTimeSlots = useMemo(() => getOccupiedTimeSlots(selectedFacilityReservations), [selectedFacilityReservations]);

  const allTimeSlots = useMemo(
    () => generateTimeSlots(selectedFacility.openingTime, selectedFacility.closingTime).slice(0, -1),
    [selectedFacility.openingTime, selectedFacility.closingTime],
  );


  const availableTimeSlots = useMemo(() => {
    return allTimeSlots.filter(
      (slot) => getAvailableDurations(slot, selectedFacility.closingTime, occupiedTimeSlots).length > 0,
    );
  }, [allTimeSlots, occupiedTimeSlots, selectedFacility.closingTime]);

  const effectiveSelectedTime =
    selectedTime && availableTimeSlots.includes(selectedTime)
      ? selectedTime
      : availableTimeSlots[0] ?? "";

  const availableDurationOptions = useMemo(() => {
    if (!effectiveSelectedTime) {
      return [];
    }

    return getAvailableDurations(effectiveSelectedTime, selectedFacility.closingTime, occupiedTimeSlots);
  }, [effectiveSelectedTime, occupiedTimeSlots, selectedFacility.closingTime]);

  const effectiveSelectedDurationMinutes =
    availableDurationOptions.includes(selectedDurationMinutes)
      ? selectedDurationMinutes
      : availableDurationOptions[0] ?? 0;

  const effectiveSelectedEndTime = effectiveSelectedTime
    ? addMinutesToTime(effectiveSelectedTime, effectiveSelectedDurationMinutes)
    : "";

  const effectiveSelectedPricePerHour = getFacilityRate(selectedFacility.name, formState.reservationType);
  const effectiveSelectedTotalPrice = effectiveSelectedTime
    ? calculateReservationPrice(selectedFacility.name, formState.reservationType, effectiveSelectedDurationMinutes)
    : 0;

  const availableFacilities = useMemo(() => {
    return facilities.map((facility) => {
      const bookedCount = reservations.filter(
        (reservation) =>
          reservation.facility_name === facility.name &&
          reservation.reservation_date === selectedDate &&
          reservation.status !== "Cancelled",
      ).length;

      return {
        ...facility,
        bookedCount,
        openSlots: Math.max(generateTimeSlots(facility.openingTime, facility.closingTime).length - bookedCount, 0),
      };
    });
  }, [reservations, selectedDate]);

  const handleSubmitReservation = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setReservationError("");

    if (isPastDate(selectedDate)) {
      setReservationError("Please choose today or a future date for your reservation.");
      return;
    }

    if (!formState.fullName || !formState.email || !formState.purpose) {
      setReservationError("Please complete the required fields.");
      return;
    }

    if (!effectiveSelectedTime) {
      setReservationError("Please select an available time slot.");
      return;
    }

    if (!effectiveSelectedDurationMinutes) {
      setReservationError("Please select a reservation duration.");
      return;
    }

    try {
      const response = await fetch("/api/reservations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          reservationType: formState.reservationType,
          fullName: formState.fullName,
          email: formState.email,
          phone: formState.phone,
          unitNumber: formState.unitNumber,
          facilityName: selectedFacility.name,
          reservationDate: selectedDate,
          reservationTime: effectiveSelectedTime,
          reservationEndTime: effectiveSelectedEndTime,
          pricePerHour: effectiveSelectedPricePerHour,
          totalPrice: effectiveSelectedTotalPrice,
          purpose: formState.purpose,
        }),
      });

      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error || "Unable to submit reservation.");
      }

      setSubmission({
        reservation: payload.reservation,
        validationUrl: payload.validationUrl,
      });
      setStep("confirmation");
      await loadReservations();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to submit reservation.";
      setReservationError(message);
    }
  };

  const validateReservationCode = async (inputValue: string) => {
    const normalizedCode = extractReservationCode(inputValue);

    if (!normalizedCode) {
      setValidationMessage("Enter a reservation code or scan a QR code to validate.");
      setValidationResult(null);
      return;
    }

    setValidationCode(normalizedCode);
    setValidationLoading(true);
    setValidationMessage("");

    try {
      const response = await fetch(`/api/reservations/${encodeURIComponent(normalizedCode)}`, { cache: "no-store" });
      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error || "Unable to validate reservation.");
      }

      setValidationResult(payload.reservation as ReservationRecord);
      setValidationMessage("Reservation validated successfully.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to validate reservation.";
      setValidationResult(null);
      setValidationMessage(message);
    } finally {
      setValidationLoading(false);
    }
  };

  const resetAll = () => {
    setStep("welcome");
    setSubmission(null);
    setValidationCode("");
    setValidationMessage("");
    setValidationResult(null);
    setValidationScannerActive(false);
    setSelectedFacility(facilities[0]);
    setSelectedDate(getTodayDateInputValue());
    setSelectedTime("");
    setSelectedDurationMinutes(60);
    setFormState({
      reservationType: "Resident",
      fullName: "",
      email: "",
      phone: "",
      unitNumber: "",
      purpose: "",
    });
    void loadReservations();
  };

  return (
    <main className="h-screen w-screen overflow-hidden bg-gradient-to-br from-[#081225] via-[#0a1e30] to-[#0d7364] text-white select-none">
      {step === "welcome" && <WelcomeStep onReserve={() => setStep("reserve")} onValidate={() => setStep("validate")} />}
      {step === "validate" && (
        <ValidateReservationStep
          validationCode={validationCode}
          setValidationCode={setValidationCode}
          validationLoading={validationLoading}
          validationMessage={validationMessage}
          validationResult={validationResult}
          validationScannerActive={validationScannerActive}
          setValidationScannerActive={setValidationScannerActive}
          setValidationMessage={setValidationMessage}
          setValidationResult={setValidationResult}
          onBack={() => setStep("welcome")}
          onValidate={validateReservationCode}
        />
      )}
      {step === "reserve" && (
        <ReserveFacilitiesStep
          selectedFacility={selectedFacility}
          setSelectedFacility={setSelectedFacility}
          selectedDate={selectedDate}
          occupiedTimeSlots={occupiedTimeSlots}
          setSelectedDate={setSelectedDate}
          selectedTime={selectedTime}
          setSelectedTime={setSelectedTime}
          setSelectedDurationMinutes={setSelectedDurationMinutes}
          formState={formState}
          setFormState={setFormState}
          loadingReservations={loadingReservations}
          reservationError={reservationError}
          availableFacilities={availableFacilities}
          availableTimeSlots={availableTimeSlots}
          availableDurationOptions={availableDurationOptions}
          allScheduledReservations={allScheduledReservations}
          onBack={() => setStep("welcome")}
          onSubmit={handleSubmitReservation}
          effectiveSelectedTime={effectiveSelectedTime}
          effectiveSelectedEndTime={effectiveSelectedEndTime}
          effectiveSelectedDurationMinutes={effectiveSelectedDurationMinutes}
          effectiveSelectedPricePerHour={effectiveSelectedPricePerHour}
          effectiveSelectedTotalPrice={effectiveSelectedTotalPrice}
        />
      )}
      {step === "confirmation" && (
        <ConfirmationStep submission={submission} onReset={resetAll} />
      )}
    </main>
  );
}

function WelcomeStep({ onReserve, onValidate }: { onReserve: () => void; onValidate: () => void }) {
  return (
    <div className="h-full w-full flex flex-col justify-between items-center p-6 sm:p-10 md:p-14 text-center">
      <div className="h-4 sm:h-8" />
      <div className="max-w-4xl mx-auto flex flex-col items-center gap-6 sm:gap-8 my-auto">
        <div className="p-6 sm:p-7 rounded-3xl bg-slate-800/40 border border-slate-600/30 backdrop-blur-md shadow-2xl">
          <Shield className="w-16 h-16 sm:w-20 sm:h-20 md:w-24 md:h-24 text-white stroke-[1.5]" />
        </div>
        <div className="space-y-2 sm:space-y-3">
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-white">Welcome to NVUnity</h1>
          <p className="text-xl sm:text-2xl md:text-3xl font-medium text-slate-200">Northview II Homeowners Association</p>
        </div>
        <p className="text-base sm:text-lg md:text-xl text-slate-300 max-w-xl font-normal leading-relaxed">
          Reserve community facilities, choose an available time, and submit your booking request in one place.
        </p>
        <div className="grid grid-cols-1 gap-4 w-full max-w-2xl pt-4">
          <button
            type="button"
            onClick={onReserve}
            className="w-full py-4 sm:py-5 px-4 bg-white hover:bg-slate-100 active:scale-[0.98] text-[#0B1F3A] rounded-2xl font-bold text-lg shadow-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Building2 className="w-5 h-5 text-[#00C4A7]" />
            <span>Reserve Facilities</span>
          </button>
          <button
            type="button"
            onClick={onValidate}
            className="w-full py-4 sm:py-5 px-4 bg-slate-800/80 hover:bg-slate-700/90 active:scale-[0.98] text-white rounded-2xl font-bold text-lg shadow-xl transition-all flex items-center justify-center gap-2 cursor-pointer border border-white/10"
          >
            <Shield className="w-5 h-5 text-[#00C4A7]" />
            <span>Validate QR Code</span>
          </button>
        </div>
      </div>
      <div className="text-xs sm:text-sm text-teal-300/80 font-medium tracking-wide">Touch anywhere to begin</div>
    </div>
  );
}

function ValidateReservationStep({
  validationCode,
  setValidationCode,
  validationLoading,
  validationMessage,
  validationResult,
  validationScannerActive,
  setValidationScannerActive,
  setValidationMessage,
  setValidationResult,
  onBack,
  onValidate,
}: {
  validationCode: string;
  setValidationCode: React.Dispatch<React.SetStateAction<string>>;
  validationLoading: boolean;
  validationMessage: string;
  validationResult: ReservationRecord | null;
  validationScannerActive: boolean;
  setValidationScannerActive: React.Dispatch<React.SetStateAction<boolean>>;
  setValidationMessage: React.Dispatch<React.SetStateAction<string>>;
  setValidationResult: React.Dispatch<React.SetStateAction<ReservationRecord | null>>;
  onBack: () => void;
  onValidate: (inputValue: string) => Promise<void>;
}) {
  useEffect(() => {
    if (!validationScannerActive) {
      return;
    }

    const scanner = new Html5QrcodeScanner(
      "reservation-qr-scanner",
      {
        fps: 10,
        qrbox: { width: 240, height: 240 },
        rememberLastUsedCamera: true,
      },
      false,
    );

    scanner.render(
      (decodedText) => {
        setValidationCode(decodedText);
        setValidationScannerActive(false);
        scanner.clear().catch(() => undefined);
        void onValidate(decodedText);
      },
      () => undefined,
    );

    return () => {
      scanner.clear().catch(() => undefined);
    };
  }, [onValidate, setValidationCode, setValidationScannerActive, validationScannerActive]);

  return (
    <div className="h-full w-full overflow-y-auto px-6 py-8 sm:px-10 sm:py-12">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/15"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to kiosk
          </button>
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-slate-200">Validate</span>
        </div>

        <div className="rounded-[2rem] border border-white/10 bg-slate-900/65 p-6 shadow-2xl backdrop-blur-md sm:p-8">
          <div className="flex items-center gap-3 border-b border-white/10 pb-4">
            <div className="rounded-2xl bg-white/10 p-3">
              <Shield className="h-6 w-6 text-[#00C4A7]" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Validate Reservation</h1>
              <p className="text-sm text-slate-300">Scan a QR code or enter a reservation code manually.</p>
            </div>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1fr]">
            <div className="space-y-4 rounded-[2rem] border border-white/10 bg-white/5 p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-white">QR Scanner</h2>
                <button
                  type="button"
                  onClick={() => setValidationScannerActive((current) => !current)}
                  className="rounded-full bg-[#00C4A7] px-4 py-2 text-sm font-bold text-[#0B1F3A] transition hover:bg-[#00b398]"
                >
                  {validationScannerActive ? "Stop Scanner" : "Start Scanner"}
                </button>
              </div>

              <div id="reservation-qr-scanner" className="min-h-[320px] overflow-hidden rounded-[1.5rem] border border-white/10 bg-slate-950/40" />

              <div className="space-y-3">
                <label className="text-sm font-semibold text-slate-200">Reservation code or QR payload</label>
                <input
                  value={validationCode}
                  onChange={(event) => setValidationCode(event.target.value)}
                  type="text"
                  placeholder="Scan a QR code or type the reservation code"
                  className="w-full rounded-2xl border border-slate-700 bg-slate-950/50 px-4 py-3 text-white outline-none transition focus:border-[#00C4A7]"
                />
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => void onValidate(validationCode)}
                    className="rounded-2xl bg-white px-4 py-3 text-sm font-bold text-[#0B1F3A] transition hover:bg-slate-100"
                  >
                    {validationLoading ? "Validating..." : "Validate Code"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setValidationCode("");
                      setValidationMessage("");
                      setValidationResult(null);
                    }}
                    className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 text-sm font-bold text-white transition hover:bg-white/15"
                  >
                    Clear
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-4 rounded-[2rem] border border-white/10 bg-white/5 p-5">
              <h2 className="text-lg font-bold text-white">Validation Result</h2>

              {validationMessage ? (
                <div className="rounded-2xl border border-white/10 bg-slate-950/40 p-4 text-sm text-slate-200">{validationMessage}</div>
              ) : (
                <div className="rounded-2xl border border-dashed border-white/10 bg-slate-950/30 p-4 text-sm text-slate-300">
                  Scan a QR code or enter a reservation code to verify the booking.
                </div>
              )}

              {validationResult ? (
                <div className="space-y-3 rounded-2xl border border-emerald-400/30 bg-emerald-400/10 p-4 text-sm text-slate-100">
                  <p><span className="font-semibold text-white">Code:</span> {validationResult.reservation_code}</p>
                  <p><span className="font-semibold text-white">Facility:</span> {validationResult.facility_name}</p>
                  <p><span className="font-semibold text-white">Date:</span> {formatReservationDate(validationResult.reservation_date)}</p>
                  <p><span className="font-semibold text-white">Time:</span> {formatReservationRange(validationResult.reservation_time, validationResult.reservation_end_time)}</p>
                  <p><span className="font-semibold text-white">Type:</span> {validationResult.reservation_type}</p>
                  <p><span className="font-semibold text-white">Total:</span> {formatCurrency(validationResult.total_price)}</p>
                  <p><span className="font-semibold text-white">Status:</span> {validationResult.status}</p>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ReserveFacilitiesStep({
  selectedFacility,
  setSelectedFacility,
  occupiedTimeSlots,
  selectedDate,
  setSelectedDate,
  selectedTime,
  setSelectedTime,
  setSelectedDurationMinutes,
  formState,
  setFormState,
  loadingReservations,
  reservationError,
  availableFacilities,
  availableTimeSlots,
  availableDurationOptions,
  allScheduledReservations,
  effectiveSelectedTime,
  effectiveSelectedEndTime,
  effectiveSelectedDurationMinutes,
  effectiveSelectedPricePerHour,
  effectiveSelectedTotalPrice,
  onBack,
  onSubmit,
}: {
  selectedFacility: Facility;
  occupiedTimeSlots: Set<string>;
  setSelectedFacility: React.Dispatch<React.SetStateAction<Facility>>;
  selectedDate: string;
  setSelectedDate: React.Dispatch<React.SetStateAction<string>>;
  selectedTime: string;
  setSelectedTime: React.Dispatch<React.SetStateAction<string>>;
  setSelectedDurationMinutes: React.Dispatch<React.SetStateAction<number>>;
  formState: ReservationFormState;
  setFormState: React.Dispatch<React.SetStateAction<ReservationFormState>>;
  loadingReservations: boolean;
  reservationError: string;
  availableFacilities: Array<Facility & { bookedCount: number; openSlots: number }>;
  availableTimeSlots: string[];
  availableDurationOptions: number[];
  allScheduledReservations: ReservationRecord[];
  effectiveSelectedTime: string;
  effectiveSelectedEndTime: string;
  effectiveSelectedDurationMinutes: number;
  effectiveSelectedPricePerHour: number;
  effectiveSelectedTotalPrice: number;
  onBack: () => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
}) {
  const selectedFacilityDetails = availableFacilities.find((facility) => facility.name === selectedFacility.name) ?? {
    ...selectedFacility,
    bookedCount: 0,
    openSlots: generateTimeSlots(selectedFacility.openingTime, selectedFacility.closingTime).length,
  };

  return (
    <div className="h-full w-full flex flex-col lg:flex-row gap-6 p-6 sm:p-10 max-w-7xl mx-auto overflow-y-auto">
      <div className="flex-1 flex flex-col gap-6">
        <div className="space-y-6">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onBack}
              className="p-3.5 bg-slate-800/80 border border-slate-700 hover:bg-slate-700/90 rounded-2xl text-white active:scale-95 transition-all cursor-pointer"
            >
              <ArrowLeft className="w-6 h-6" />
            </button>
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-white">Reserve Facilities</h2>
              <p className="text-sm text-slate-300">Choose an available facility and time slot</p>
            </div>
          </div>

          <div className="rounded-3xl border border-slate-700/60 bg-slate-800/40 p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-teal-300/80">Selected facility</p>
                <h3 className="text-2xl font-bold text-white mt-1">{selectedFacilityDetails.name}</h3>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-semibold border bg-emerald-500/20 text-emerald-300 border-emerald-500/40">
                {selectedFacilityDetails.openSlots} open
              </span>
            </div>

            <div className="space-y-3 text-sm text-slate-200">
              <p className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#00C4A7]" />
                {selectedFacilityDetails.hours}
              </p>
              <p className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#00C4A7]" />
                {selectedFacilityDetails.capacity}
              </p>
              <p className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#00C4A7]" />
                {selectedFacilityDetails.location}
              </p>
            </div>

            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-slate-400 mb-3">Available times</p>
              <div className="flex flex-wrap  gap-2">
                {generateTimeSlots(selectedFacility.openingTime, selectedFacility.closingTime)
                  .slice(0, -1)
                  .map((time) => {
                    const isOccupied =
                      getAvailableDurations(time, selectedFacility.closingTime, occupiedTimeSlots).length === 0;
                    const isActive = effectiveSelectedTime === time;

                    return (
                      <button
                        key={time}
                        type="button"
                        disabled={isOccupied}
                        onClick={() => {
                          if (isOccupied) return;
                          setSelectedTime(time);
                          setSelectedDurationMinutes(60);
                        }}
                        className={`px-3 py-2 rounded-xl text-sm font-semibold transition-all border ${isOccupied
                            ? "bg-red-100 text-red-700 border-red-300 cursor-not-allowed"
                            : isActive
                              ? "bg-[#00C4A7] text-[#0B1F3A] border-[#00C4A7]"
                              : "bg-slate-800/60 text-slate-200 border-slate-700 hover:border-[#00C4A7]/60"
                          }`}
                        title={isOccupied ? "Already occupied" : "Available"}
                      >
                        {time}
                      </button>
                    );
                  })}
              </div>

              <div className="mt-3 flex items-center gap-4 text-xs">
                <span className="inline-flex items-center gap-2 text-slate-300">
                  <span className="h-3 w-3 rounded-full bg-[#00C4A7]" /> Available
                </span>
                <span className="inline-flex items-center gap-2 text-red-300">
                  <span className="h-3 w-3 rounded-full bg-red-400" /> Occupied
                </span>
              </div>

              <p className="mt-3 text-xs text-slate-400">
                Choose a start time, then select how long you want to reserve the facility.
              </p>
            </div>

            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-slate-400 mb-3">Duration</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {availableDurationOptions.map((duration) => {
                  const isActive = effectiveSelectedDurationMinutes === duration;

                  return (
                    <button
                      key={duration}
                      type="button"
                      onClick={() => setSelectedDurationMinutes(duration)}
                      className={`rounded-2xl border px-3 py-3 text-sm font-semibold transition-all ${isActive
                        ? "border-[#00C4A7] bg-[#00C4A7] text-[#0B1F3A]"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:border-[#00C4A7]/60"
                        }`}
                    >
                      {formatDurationLabel(duration)}
                    </button>
                  );
                })}
              </div>
              <p className="mt-3 text-xs text-slate-400">End time is calculated automatically from the selected duration and the facility closing time.</p>
            </div>
          </div>

          <div>
            <p className="text-sm font-semibold text-slate-200 mb-3">Available facilities</p>
            <div className="space-y-3">
              {availableFacilities.map((facility) => {
                const isSelected = selectedFacility.name === facility.name;

                return (
                  <button
                    key={facility.name}
                    type="button"
                    onClick={() => setSelectedFacility(facility)}
                    className={`w-full text-left p-4 rounded-2xl border transition-all ${isSelected
                      ? "bg-[#00C4A7]/15 border-[#00C4A7]/60"
                      : "bg-slate-800/35 border-slate-700/60 hover:border-[#00C4A7]/35"
                      }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h4 className="font-bold text-white">{facility.name}</h4>
                        <p className="text-xs text-slate-300 mt-1">{facility.location}</p>
                      </div>
                      <span className="text-xs font-semibold text-emerald-300">Open</span>
                    </div>
                    <p className="text-xs text-slate-300 mt-3 flex items-center gap-2">
                      <BadgeInfo className="w-4 h-4 text-[#00C4A7]" />
                      {facility.hours} · {facility.capacity} · {getFacilityRateDisplay(facility.name, formState.reservationType)}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onBack}
          className="mt-6 w-full py-4 bg-white text-[#0B1F3A] hover:bg-slate-100 font-bold text-lg rounded-2xl shadow-lg active:scale-[0.98] transition-all cursor-pointer"
        >
          Return to Home
        </button>
      </div>

      <div className="lg:flex-1 flex flex-col gap-6">
        <form
          onSubmit={onSubmit}
          className="rounded-[2rem] bg-white text-slate-900 p-6 sm:p-8 shadow-2xl border border-slate-200/70 space-y-6"
        >
          <div className="flex items-center gap-3 pb-4 border-b border-slate-200">
            <div className="p-3 rounded-2xl bg-[#0B1F3A] text-white">
              <Calendar className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-xl sm:text-2xl font-bold text-[#0B1F3A]">Reservation details</h3>
              <p className="text-sm text-slate-500">Residents and visitors may reserve facilities</p>
            </div>
          </div>

          {reservationError && (
            <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
              {reservationError}
            </div>
          )}

          {loadingReservations && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-500">
              Loading current reservations...
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2 sm:col-span-2">
              <label className="text-sm font-semibold text-[#0B1F3A]">Reservation Type *</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {reservationTypeOptions.map((option) => {
                  const isSelected = formState.reservationType === option.value;

                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setFormState((current) => ({ ...current, reservationType: option.value }))}
                      className={`text-left p-4 rounded-2xl border transition-all ${isSelected
                        ? "bg-[#00C4A7]/10 border-[#00C4A7]"
                        : "bg-slate-50 border-slate-200 hover:border-[#00C4A7]/40"
                        }`}
                    >
                      <p className="font-bold text-[#0B1F3A]">{option.label}</p>
                      <p className="text-xs text-slate-500 mt-1">{option.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-semibold text-[#0B1F3A]">Full Name *</label>
              <input
                required
                value={formState.fullName}
                onChange={(event) => setFormState((current) => ({ ...current, fullName: event.target.value }))}
                type="text"
                placeholder="Juan Dela Cruz"
                className="w-full px-4 py-3 rounded-2xl border border-slate-200 bg-slate-50 outline-none focus:border-[#00C4A7] focus:bg-white transition-all"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-semibold text-[#0B1F3A]">Email Address *</label>
              <input
                required
                value={formState.email}
                onChange={(event) => setFormState((current) => ({ ...current, email: event.target.value }))}
                type="email"
                placeholder="jane@example.com"
                className="w-full px-4 py-3 rounded-2xl border border-slate-200 bg-slate-50 outline-none focus:border-[#00C4A7] focus:bg-white transition-all"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-semibold text-[#0B1F3A]">Phone Number</label>
              <input
                value={formState.phone}
                onChange={(event) => setFormState((current) => ({ ...current, phone: event.target.value }))}
                type="tel"
                placeholder="09123456789"
                className="w-full px-4 py-3 rounded-2xl border border-slate-200 bg-slate-50 outline-none focus:border-[#00C4A7] focus:bg-white transition-all"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-semibold text-[#0B1F3A]">Unit / Host Unit</label>
              <input
                value={formState.unitNumber}
                onChange={(event) => setFormState((current) => ({ ...current, unitNumber: event.target.value }))}
                type="text"
                placeholder="Optional for visitors"
                className="w-full px-4 py-3 rounded-2xl border border-slate-200 bg-slate-50 outline-none focus:border-[#00C4A7] focus:bg-white transition-all"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-semibold text-[#0B1F3A]">Reservation Date *</label>
              <input
                required
                value={selectedDate}
                onChange={(event) => setSelectedDate(event.target.value)}
                type="date"
                min={getTodayDateInputValue()}
                className="w-full px-4 py-3 rounded-2xl border border-slate-200 bg-slate-50 outline-none focus:border-[#00C4A7] focus:bg-white transition-all"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-semibold text-[#0B1F3A]">Time Slot *</label>
              <select
                required
                value={selectedTime}
                onChange={(event) => setSelectedTime(event.target.value)}
                className="w-full px-4 py-3 rounded-2xl border border-slate-200 bg-slate-50 outline-none focus:border-[#00C4A7] focus:bg-white transition-all"
              >
                <option value="" disabled>
                  Select an available time
                </option>
                {availableTimeSlots.map((time) => (
                  <option key={time} value={time}>
                    {time}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-semibold text-[#0B1F3A]">Purpose of Reservation *</label>
            <textarea
              required
              value={formState.purpose}
              onChange={(event) => setFormState((current) => ({ ...current, purpose: event.target.value }))}
              placeholder="e.g. Birthday gathering, family meeting, sports practice"
              rows={4}
              className="w-full px-4 py-3 rounded-2xl border border-slate-200 bg-slate-50 outline-none focus:border-[#00C4A7] focus:bg-white transition-all resize-none"
            />
          </div>

          <div className="rounded-3xl bg-slate-50 border border-slate-200 p-5 space-y-3">
            <h4 className="text-sm font-bold text-[#0B1F3A]">Reservation summary</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-slate-600">
              <p><span className="font-semibold text-slate-900">Facility:</span> {selectedFacility.name}</p>
              <p><span className="font-semibold text-slate-900">Time:</span> {formatReservationRange(effectiveSelectedTime, effectiveSelectedEndTime) || "Select a slot"}</p>
              <p><span className="font-semibold text-slate-900">Duration:</span> {formatDurationLabel(effectiveSelectedDurationMinutes || 0)}</p>
              <p><span className="font-semibold text-slate-900">Rate:</span> {getFacilityRateDisplay(selectedFacility.name, formState.reservationType)}</p>
              <p><span className="font-semibold text-slate-900">Estimated Total:</span> {formatCurrency(effectiveSelectedTotalPrice)}</p>
              <p><span className="font-semibold text-slate-900">Date:</span> {selectedDate ? formatReservationDate(selectedDate) : "Select a date"}</p>
              <p><span className="font-semibold text-slate-900">Type:</span> {formState.reservationType}</p>
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-4 bg-[#00C4A7] hover:bg-[#00b398] active:scale-[0.98] text-[#0B1F3A] font-extrabold text-xl rounded-2xl shadow-xl transition-all cursor-pointer"
          >
            Submit Reservation Request
          </button>
        </form>

        <div className="rounded-[2rem] bg-white/95 text-slate-900 p-6 sm:p-8 shadow-xl border border-slate-200/70">
          <div className="flex items-center justify-between gap-4 mb-5 pb-4 border-b border-slate-200">
            <div>
              <h3 className="text-xl font-bold text-[#0B1F3A]">Current scheduled reservations</h3>
              <p className="text-sm text-slate-500">All current facility reservations across dates</p>
            </div>
            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-[#0B1F3A] text-white">
              {allScheduledReservations.length} total
            </span>
          </div>

          <div className="space-y-3 max-h-[18rem] overflow-y-auto pr-1">
            {allScheduledReservations.length > 0 ? (
              allScheduledReservations.map((reservation) => (
                <div
                  key={`${reservation.facility_name}-${reservation.reservation_date}-${reservation.reservation_time}-${reservation.unit_number ?? reservation.email}`}
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4"
                >
                  <div>
                    <p className="text-sm font-bold text-[#0B1F3A]">{reservation.facility_name}</p>
                    <p className="text-xs text-slate-500 mt-1">
                      {formatReservationDate(reservation.reservation_date)} • {reservation.full_name} • {reservation.unit_number || reservation.reservation_type}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-sm font-semibold text-slate-700">
                    <span>{formatReservationRange(reservation.reservation_time, reservation.reservation_end_time)}</span>
                    <span>{formatCurrency(reservation.total_price)}</span>
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-bold ${reservation.status === "Confirmed"
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-slate-200 text-slate-700"
                        }`}
                    >
                      {reservation.status}
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">
                No scheduled reservations yet.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ConfirmationStep({
  submission,
  onReset,
}: {
  submission: SubmissionReceipt | null;
  onReset: () => void;
}) {
  const downPaymentAmount = submission ? Math.round(submission.reservation.total_price / 2) : 0;

  return (
    <div className="h-full w-full flex flex-col justify-between items-center p-6 sm:p-10 text-center max-w-4xl mx-auto overflow-y-auto">
      <div className="h-4 sm:h-8" />

      <div className="my-auto space-y-6 w-full">
        <div className="inline-flex p-6 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/40 animate-bounce">
          <CheckCircle className="w-20 h-20 sm:w-24 sm:h-24" />
        </div>

        <div className="space-y-2">
          <h2 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight">Reservation Pending</h2>
          <p className="text-slate-300 text-base sm:text-lg">
            Your reservation request has been received. Please pay 50% of the total amount first before it can be finalized.
          </p>
        </div>

        {submission ? (
          <div className="grid grid-cols-1 lg:grid-cols-[auto_1fr] gap-6 items-stretch">
            <div className="bg-white text-slate-900 rounded-[2rem] p-6 shadow-2xl border border-slate-200 flex items-center justify-center">
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                <QRCode value={submission.validationUrl} size={220} />
              </div>
            </div>

            <div className="bg-slate-800/60 border border-slate-700/80 p-6 sm:p-8 rounded-[2rem] text-left space-y-4 backdrop-blur-md">
              <div className="flex justify-between gap-4 border-b border-slate-700 pb-3 text-slate-400 text-sm sm:text-base">
                <span>RESERVATION CODE</span>
                <span className="text-[#00C4A7] font-bold break-all text-right">{submission.reservation.reservation_code}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm sm:text-base text-slate-200">
                <p><span className="font-semibold text-white">Facility:</span> {submission.reservation.facility_name}</p>
                <p><span className="font-semibold text-white">Date:</span> {formatReservationDate(submission.reservation.reservation_date)}</p>
                <p><span className="font-semibold text-white">Time:</span> {formatReservationRange(submission.reservation.reservation_time, submission.reservation.reservation_end_time)}</p>
                <p><span className="font-semibold text-white">Duration:</span> {submission.reservation.reservation_end_time ? `${Math.round((parseTimeToMinutes(submission.reservation.reservation_end_time) - parseTimeToMinutes(submission.reservation.reservation_time)) / 30) * 30}m` : "30m"}</p>
                <p><span className="font-semibold text-white">Total:</span> {formatCurrency(submission.reservation.total_price)}</p>
                <p><span className="font-semibold text-white">Type:</span> {submission.reservation.reservation_type}</p>
                <p><span className="font-semibold text-white">Name:</span> {submission.reservation.full_name}</p>
                <p><span className="font-semibold text-white">Email:</span> {submission.reservation.email}</p>
              </div>
              <div className="rounded-2xl bg-slate-900/60 border border-slate-700 p-4 text-sm text-slate-300 space-y-2">
                <p><span className="font-semibold text-white">Down payment:</span> {formatCurrency(downPaymentAmount)} ({submission.reservation.total_price > 0 ? "50% of total" : "No total yet"})</p>
                <p><span className="font-semibold text-white">Payment location:</span> Northview 2 Clubhouse Cashier</p>
                <p>Your reservation will remain pending until the admin updates it after payment is received.</p>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-3xl bg-slate-800/60 border border-slate-700/80 p-6 text-slate-200">
            Reservation data is unavailable. Please return and submit again.
          </div>
        )}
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
