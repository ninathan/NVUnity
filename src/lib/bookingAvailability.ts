export type OccupiedRange = { start: number; end: number };

export function parseTimeToMinutes(value: string): number {
  const match = value.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
  if (!match) return NaN;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const period = match[3]?.toUpperCase();
  if (minute > 59 || hour > (period ? 12 : 24) || (period && hour < 1) || (hour === 24 && minute !== 0)) return NaN;
  if (period) hour = hour % 12 + (period === "PM" ? 12 : 0);
  return hour * 60 + minute;
}

export function isBlockingReservation(status: string): boolean {
  return !["cancelled", "canceled", "rejected"].includes(status.trim().toLowerCase());
}

export function getTodayDateInputValue() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function getOccupiedTimeSlots(reservations: {
  reservation_time: string; reservation_end_time: string | null; status: string;
}[]): OccupiedRange[] {
  return reservations.filter(row => isBlockingReservation(row.status)).map(row => {
    const start = parseTimeToMinutes(row.reservation_time);
    if (!Number.isFinite(start)) return { start: 0, end: 1440 };
    let end = row.reservation_end_time ? parseTimeToMinutes(row.reservation_end_time) : start + 60;
    // Mobile bookings can end at "12:00 AM" (the end of the selected day).
    if (end === 0 && start > 0) end = 1440;
    if (!Number.isFinite(end) || end <= start) end = Math.min(1440, start + 60);
    return { start, end };
  });
}

export function getAvailableDurations(startTime: string, closingTime: string, occupied: OccupiedRange[]) {
  const start = parseTimeToMinutes(startTime);
  const parsedClose = parseTimeToMinutes(closingTime);
  const close = parsedClose === 0 ? 1440 : parsedClose;
  if (!Number.isFinite(start) || !Number.isFinite(close)) return [];
  const durations: number[] = [];
  for (let duration = 60; start + duration <= close; duration += 60) {
    const end = start + duration;
    if (occupied.some(range => start < range.end && end > range.start)) break;
    durations.push(duration);
  }
  return durations;
}
