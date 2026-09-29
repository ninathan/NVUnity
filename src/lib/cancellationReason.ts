export function parseCancellationReason(value: unknown): string {
    if (typeof value !== "string") throw new Error("Enter a cancellation reason.");
    const reason = value.trim();
    if (!reason) throw new Error("Enter a cancellation reason.");
    if (reason.length > 500) throw new Error("Cancellation reason must be 500 characters or fewer.");
    return reason;
}
