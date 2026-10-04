import "server-only";

import { Resend } from "resend";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type NotificationStatus = "sent" | "failed";

type SendNotificationEmailInput = {
    to: string | string[];
    subject: string;
    html: string;
    text?: string;
    category?: string;
    metadata?: Record<string, unknown>;
    replyTo?: string;
    attachments?: Array<{ filename: string; content: Buffer }>;
    idempotencyKey?: string;
};

function getResendClient() {
    const apiKey = process.env.RESEND_API_KEY;

    if (!apiKey) {
        throw new Error("Missing RESEND_API_KEY environment variable.");
    }

    return new Resend(apiKey);
}

function getFromAddress() {
    const fromEmail = process.env.RESEND_FROM_EMAIL;

    if (!fromEmail) {
        throw new Error("Missing RESEND_FROM_EMAIL environment variable.");
    }

    return fromEmail;
}

async function logNotificationDelivery(input: {
    recipientEmail: string;
    subject: string;
    category?: string;
    metadata?: Record<string, unknown>;
    status: NotificationStatus;
    providerMessageId?: string | null;
    errorMessage?: string | null;
}) {
    const supabase = createSupabaseAdminClient();

    await supabase.from("notification_logs").insert({
        channel: "email",
        provider: "resend",
        recipient_email: input.recipientEmail,
        subject: input.subject,
        category: input.category ?? null,
        metadata: input.metadata ?? {},
        status: input.status,
        provider_message_id: input.providerMessageId ?? null,
        error_message: input.errorMessage ?? null,
        sent_at: input.status === "sent" ? new Date().toISOString() : null,
    });
}

export async function sendNotificationEmail(input: SendNotificationEmailInput) {
    const resend = getResendClient();
    const from = getFromAddress();
    const recipients = Array.isArray(input.to) ? input.to : [input.to];
    const response = await resend.emails.send({
        from,
        to: recipients,
        subject: input.subject,
        html: input.html,
        text: input.text,
        attachments: input.attachments,
        replyTo: input.replyTo ?? process.env.RESEND_REPLY_TO_EMAIL,
    }, input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : undefined);

    if (response.error) throw new Error(response.error.message);

    const providerMessageId = response.data?.id ?? null;

    try { await logNotificationDelivery({
        recipientEmail: recipients.join(", "),
        subject: input.subject,
        category: input.category,
        metadata: input.metadata,
        status: "sent",
        providerMessageId,
    }); } catch {
        // Notification delivery should not fail because logging failed.
    }

    return response;
}

export async function sendNotificationEmailSafely(input: SendNotificationEmailInput) {
    try {
        return await sendNotificationEmail(input);
    } catch (error) {
        const recipients = Array.isArray(input.to) ? input.to : [input.to];

        try {
            await logNotificationDelivery({
                recipientEmail: recipients.join(", "),
                subject: input.subject,
                category: input.category,
                metadata: input.metadata,
                status: "failed",
                errorMessage: error instanceof Error ? error.message : "Unable to send notification email.",
            });
        } catch {
            // Logging must never block the original failure.
        }

        throw error;
    }
}
