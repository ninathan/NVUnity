export const VISITOR_PROOF_BUCKET = "proof-of-payment";
export const MAX_VISITOR_PROOF_BYTES = 3 * 1024 * 1024;

export function isVisitorFullyPaid(amount: number | null, total: number): boolean {
    return amount != null && Number.isFinite(amount) && Number.isFinite(total)
        && total >= 0 && Math.round(amount * 100) === Math.round(total * 100);
}

export function visitorPaymentStatus(amount: number | null, total: number): string {
    if (amount == null || !Number.isFinite(amount) || amount <= 0 || !Number.isFinite(total) || total < 0) return "Not paid";
    return Math.round(amount * 100) >= Math.round(total * 100) ? "Paid" : "Partially paid";
}

export function recordedBookingRevenue(bookings: { status: string; downpayment_amount: number | null; total_price: number }[]): number {
    return bookings.reduce((cents, booking) => {
        const amount = booking.downpayment_amount;
        if (booking.status === 'Cancelled' || amount == null || !Number.isFinite(amount) || amount <= 0
            || !Number.isFinite(booking.total_price) || booking.total_price < 0) return cents;
        return cents + Math.round(Math.min(amount, booking.total_price) * 100);
    }, 0) / 100;
}

export function parsePaymentAmount(value: unknown): number {
    if (typeof value !== "string" || !/^\d{1,10}(\.\d{1,2})?$/.test(value.trim())) {
        throw new Error("Enter a valid amount with at most two decimal places.");
    }
    const amount = Number(value);
    if (amount <= 0) throw new Error("Amount paid must be greater than zero.");
    return amount;
}

export function proofExtension(bytes: Uint8Array, type: string): string {
    if (type === "image/jpeg" && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
    if (type === "image/png" && [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte)) return "png";
    if (type === "image/webp" && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "webp";
    throw new Error("Upload a JPG, PNG, or WebP receipt image.");
}
