import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendNotificationEmailSafely } from "@/lib/notifications/sendNotificationEmail";

const announcementTypes = new Set(["important", "maintenance", "reminder", "event"]);

function validatePayload(body: Record<string, unknown>) {
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const content = typeof body.content === "string" ? body.content.trim() : "";
    const type = typeof body.type === "string" ? body.type : "important";
    const status = body.status === "published" ? "published" : "draft";

    if (!title || !content) {
        return { error: "Title and content are required." };
    }

    if (!announcementTypes.has(type)) {
        return { error: "Invalid announcement type." };
    }

    return { title, content, type, status };
}

function escapeHtml(value: string) {
    return value
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

async function emailResidents(
    supabase: ReturnType<typeof createSupabaseAdminClient>,
    announcement: { id: string; title: string; content: string; type: string },
) {
    const { data: residents, error } = await supabase
        .from("admin_users")
        .select("email, role, status")
        .eq("status", "Active");

    if (error) throw new Error(`Unable to load resident email addresses: ${error.message}`);

    const recipients = Array.from(new Set(
        (residents ?? [])
            .filter((resident) => String(resident.role ?? "").trim().toLowerCase() !== "admin")
            .map((resident) => String(resident.email ?? "").trim().toLowerCase())
            .filter((email) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)),
    ));

    if (recipients.length === 0) {
        return "Announcement saved, but no active resident email addresses were found.";
    }

    const title = escapeHtml(announcement.title);
    const content = escapeHtml(announcement.content).replaceAll("\n", "<br />");

    const emailContent = `
        <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #0B1F3A;">
            <p style="margin: 0 0 8px; color: #64748B; text-transform: uppercase;">${escapeHtml(announcement.type)}</p>
            <h2 style="margin: 0 0 12px;">${title}</h2>
            <p style="margin: 0;">${content}</p>
        </div>
    `;

    // Send one delivery per resident so email clients never expose the full recipient list.
    await Promise.all(recipients.map((recipientEmail) => sendNotificationEmailSafely({
        to: recipientEmail,
        subject: announcement.title,
        html: emailContent,
        text: `${announcement.title}\n\n${announcement.content}`,
        category: "announcement",
        metadata: { announcementId: announcement.id, recipientCount: 1 },
    })));

    return null;
}

export async function GET() {
    try {
        const supabase = createSupabaseAdminClient();
        const { data, error } = await supabase
            .from("announcements")
            .select("id, title, content, type, status, author_name, published_at, created_at, updated_at")
            .order("created_at", { ascending: false });

        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        return NextResponse.json({ announcements: data ?? [] });
    } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to load announcements.";
        return NextResponse.json({ error: message }, { status: 500 });
    }
}

export async function POST(request: NextRequest) {
    try {
        const body = (await request.json()) as Record<string, unknown>;
        const payload = validatePayload(body);
        if ("error" in payload) return NextResponse.json({ error: payload.error }, { status: 400 });

        const supabase = createSupabaseAdminClient();
        const { data, error } = await supabase
            .from("announcements")
            .insert({
                title: payload.title,
                content: payload.content,
                type: payload.type,
                status: payload.status,
                author_name: typeof body.author_name === "string" && body.author_name.trim() ? body.author_name.trim() : "Admin",
                published_at: payload.status === "published" ? new Date().toISOString() : null,
            })
            .select("id, title, content, type, status, author_name, published_at, created_at, updated_at")
            .single();

        if (error || !data) return NextResponse.json({ error: error?.message ?? "Unable to save announcement." }, { status: 500 });

        let notificationWarning: string | null = null;
        if (payload.status === "published") {
            try {
                notificationWarning = await emailResidents(supabase, data);
            } catch (notificationError) {
                notificationWarning = notificationError instanceof Error ? notificationError.message : "Unable to send announcement email.";
            }
        }

        return NextResponse.json({ announcement: data, ...(notificationWarning ? { warning: notificationWarning } : {}) }, { status: 201 });
    } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to save announcement.";
        return NextResponse.json({ error: message }, { status: 500 });
    }
}

export async function PATCH(request: NextRequest) {
    try {
        const body = (await request.json()) as Record<string, unknown>;
        const id = typeof body.id === "string" ? body.id : "";
        const payload = validatePayload(body);
        if (!id) return NextResponse.json({ error: "Announcement id is required." }, { status: 400 });
        if ("error" in payload) return NextResponse.json({ error: payload.error }, { status: 400 });

        const supabase = createSupabaseAdminClient();
        const { data, error } = await supabase
            .from("announcements")
            .update({
                title: payload.title,
                content: payload.content,
                type: payload.type,
                status: payload.status,
                published_at: payload.status === "published" ? new Date().toISOString() : null,
                updated_at: new Date().toISOString(),
            })
            .eq("id", id)
            .select("id, title, content, type, status, author_name, published_at, created_at, updated_at")
            .single();

        if (error || !data) return NextResponse.json({ error: error?.message ?? "Announcement not found." }, { status: 404 });

        let notificationWarning: string | null = null;
        if (payload.status === "published") {
            try {
                notificationWarning = await emailResidents(supabase, data);
            } catch (notificationError) {
                notificationWarning = notificationError instanceof Error ? notificationError.message : "Unable to send announcement email.";
            }
        }

        return NextResponse.json({ announcement: data, ...(notificationWarning ? { warning: notificationWarning } : {}) });
    } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to update announcement.";
        return NextResponse.json({ error: message }, { status: 500 });
    }
}

export async function DELETE(request: NextRequest) {
    try {
        const id = request.nextUrl.searchParams.get("id");
        if (!id) return NextResponse.json({ error: "Announcement id is required." }, { status: 400 });

        const supabase = createSupabaseAdminClient();
        const { error } = await supabase.from("announcements").delete().eq("id", id);
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });

        return NextResponse.json({ ok: true });
    } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to delete announcement.";
        return NextResponse.json({ error: message }, { status: 500 });
    }
}