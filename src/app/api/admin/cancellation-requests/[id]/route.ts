import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth/staff";
import { parseCancellationReview } from "@/lib/cancellation";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
    try {
        const access = await requireStaff();
        if (access.response) return access.response;
        const { id } = await context.params;
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
            return NextResponse.json({ error: "Invalid cancellation request ID." }, { status: 400 });
        }
        let review;
        try {
            review = parseCancellationReview(await request.json());
        } catch (error) {
            return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid review." }, { status: 400 });
        }
        const { data, error } = await access.supabase.rpc("review_cancellation_request", {
            p_request_id: id,
            p_decision: review.decision,
            p_note: review.note,
            p_reviewer: access.actor.id,
        });
        if (error) {
            const status = error.code === "P0002" ? 404 : error.code === "P0001" ? 409 : error.code === "42501" ? 403 : 500;
            if (status === 500) console.error("Cancellation review failed", error);
            return NextResponse.json({ error: status === 500 ? "Unable to save this review. Please try again." : error.message }, { status });
        }
        return NextResponse.json({ request: {
            id: data.id, status: data.status, target_type: data.target_type, target_id: data.target_id,
            review_note: data.review_note, reviewed_at: data.reviewed_at,
        } });
    } catch (error) {
        console.error("Cancellation review failed", error);
        return NextResponse.json({ error: "Unable to save this review. Please try again." }, { status: 500 });
    }
}
