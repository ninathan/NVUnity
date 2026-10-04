export const cancellationTypes = ["booking", "incident", "request"] as const;
export type CancellationType = typeof cancellationTypes[number];
export type CancellationDecision = "Approved" | "Rejected";
export type CancellationRequest = {
    id: string;
    target_type: CancellationType;
    target_id: string;
    target_code: string;
    requested_by: string | null;
    requester_name: string;
    reason: string;
    status: "Pending" | CancellationDecision;
    requested_at: string;
    reviewed_at: string | null;
    review_note: string | null;
};

export function isCancellationType(value: unknown): value is CancellationType {
    return cancellationTypes.some(type => type === value);
}

export function parseCancellationReview(value: unknown) {
    if (!value || typeof value !== "object") throw new Error("Invalid review.");
    const body = value as Record<string, unknown>;
    if (body.decision !== "Approved" && body.decision !== "Rejected") {
        throw new Error("Choose Approve or Reject.");
    }
    if (body.note !== undefined && typeof body.note !== "string") {
        throw new Error("Review note must be text.");
    }
    const note = typeof body.note === "string" ? body.note.trim() : "";
    if (note.length > 500) throw new Error("Review note must be 500 characters or fewer.");
    if (!note) throw new Error(body.decision === "Approved" ? "Enter feedback for the resident before approving." : "Explain why the cancellation was rejected.");
    return { decision: body.decision as CancellationDecision, note };
}
