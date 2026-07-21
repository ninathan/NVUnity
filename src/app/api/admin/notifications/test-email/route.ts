import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { sendNotificationEmailSafely } from "@/lib/notifications/sendNotificationEmail";
import { isNvunityEmail } from "@/lib/auth/emailDomain";

function createSupabaseAuthClient(accessToken: string) {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey =
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

    if (!supabaseUrl || !supabaseAnonKey) {
        throw new Error("Missing Supabase public environment variables.");
    }

    return createClient(supabaseUrl, supabaseAnonKey, {
        global: {
            headers: {
                Authorization: `Bearer ${accessToken}`,
            },
        },
        auth: {
            autoRefreshToken: false,
            persistSession: false,
        },
    });
}

export async function POST(request: NextRequest) {
    try {
        const authorization = request.headers.get("authorization");

        if (!authorization?.startsWith("Bearer ")) {
            return NextResponse.json({ error: "Missing authorization token." }, { status: 401 });
        }

        const accessToken = authorization.slice("Bearer ".length);
        const supabase = createSupabaseAuthClient(accessToken);
        const { data: userData, error: userError } = await supabase.auth.getUser();

        if (userError || !userData.user) {
            return NextResponse.json({ error: "Unable to verify session." }, { status: 401 });
        }

        const userEmail = userData.user.email ?? "";

        if (!isNvunityEmail(userEmail)) {
            return NextResponse.json({ error: "Only @nvunity admin accounts can send test emails." }, { status: 403 });
        }

        await sendNotificationEmailSafely({
            to: userEmail,
            subject: "NVUnity test notification",
            html: `
                <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #0B1F3A;">
                    <h2 style="margin: 0 0 12px;">NVUnity Notification Test</h2>
                    <p style="margin: 0 0 12px;">This is a test email from the NVUnity admin panel.</p>
                    <p style="margin: 0; color: #64748B;">If you received this, Resend and Supabase logging are working.</p>
                </div>
            `,
            text: "This is a test email from the NVUnity admin panel. If you received this, Resend and Supabase logging are working.",
            category: "test",
            metadata: {
                triggeredBy: userEmail,
            },
        });

        return NextResponse.json({ ok: true, message: `Test email sent to ${userEmail}.` });
    } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to send test email.";
        return NextResponse.json({ error: message }, { status: 500 });
    }
}