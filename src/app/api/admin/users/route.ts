import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth/staff";
import { sendNotificationEmailSafely } from "@/lib/notifications/sendNotificationEmail";

const NVUNITY_EMAIL_PATTERN = /^[^@\s]+@nvunity\.[^@\s]+$/i;
const MANAGED_ROLES = new Set(['Resident', 'Security', 'Maintenance', 'Admin']);

function requiresNvunityEmail(role: string) {
    return role.trim().toLowerCase() === "admin";
}

type AdminUserRecord = {
    id: string;
    auth_user_id: string;
    full_name: string;
    unit: string;
    email: string;
    phone: string;
    role: string;
    status: "Active" | "Inactive";
    created_at: string;
};

type AdminUserPayload = {
    fullName: string;
    unit: string;
    email: string;
    phone: string;
    role: string;
    password: string;
    status?: "Active" | "Inactive";
};

type AdminUserUpdatePayload = {
    id: string;
    fullName?: string;
    unit?: string;
    email?: string;
    phone?: string;
    role?: string;
    password?: string;
    status?: "Active" | "Inactive";
};

function formatAdminUser(row: Record<string, unknown>): AdminUserRecord {
    return {
        id: String(row.id),
        auth_user_id: String(row.auth_user_id),
        full_name: String(row.full_name),
        unit: String(row.unit),
        email: String(row.email),
        phone: String(row.phone),
        role: String(row.role),
        status: row.status === "Inactive" ? "Inactive" : "Active",
        created_at: String(row.created_at),
    };
}

export async function GET() {
    try {
        const staff = await requireStaff();
        if (staff.response) return staff.response;
        const supabase = staff.supabase;
        const { data, error } = await supabase
            .from("admin_users")
            .select("id, auth_user_id, full_name, unit, email, phone, role, status, created_at")
            .neq('role', 'Super Admin')
            .order("created_at", { ascending: false });

        if (error) {
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        return NextResponse.json({ users: (data ?? []).map(formatAdminUser) });
    } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to load users.";
        return NextResponse.json({ error: message }, { status: 500 });
    }
}

export async function POST(request: NextRequest) {
    try {
        const body = (await request.json()) as Partial<AdminUserPayload>;
        const fullName = body.fullName?.trim();
        const unit = body.unit?.trim();
        const email = body.email?.trim().toLowerCase();
        const phone = body.phone?.trim();
        const role = body.role?.trim();
        const password = body.password ?? "";
        const status = body.status === "Inactive" ? "Inactive" : "Active";

        if (!fullName || !unit || !email || !phone || !role || !password) {
            return NextResponse.json({ error: "All fields are required." }, { status: 400 });
        }

        if (!MANAGED_ROLES.has(role)) {
            return NextResponse.json({ error: "This role cannot be created in User Management." }, { status: 403 });
        }
        if (requiresNvunityEmail(role) && !NVUNITY_EMAIL_PATTERN.test(email)) {
            return NextResponse.json({ error: "Admin accounts must use an @nvunity email address." }, { status: 400 });
        }

        if (password.length < 8) {
            return NextResponse.json({ error: "Password must be at least 8 characters." }, { status: 400 });
        }

        const staff = await requireStaff();
        if (staff.response) return staff.response;
        const supabase = staff.supabase;
        const { data: authData, error: authError } = await supabase.auth.admin.createUser({
            email,
            password,
            email_confirm: true,
            user_metadata: {
                full_name: fullName,
                unit,
                role,
                phone,
            },
        });

        if (authError || !authData.user) {
            return NextResponse.json({ error: authError?.message ?? "Unable to create auth user." }, { status: 400 });
        }

        const { data: insertedUser, error: insertError } = await supabase
            .from("admin_users")
            .insert({
                auth_user_id: authData.user.id,
                full_name: fullName,
                unit,
                email,
                phone,
                role,
                status,
            })
            .select("id, auth_user_id, full_name, unit, email, phone, role, status, created_at")
            .single();

        if (insertError || !insertedUser) {
            await supabase.auth.admin.deleteUser(authData.user.id);
            return NextResponse.json({ error: insertError?.message ?? "Unable to save user profile." }, { status: 400 });
        }

        const welcomeMessage = `
            <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #0B1F3A;">
                <h2 style="margin: 0 0 12px;">Your NVUnity account is ready</h2>
                <p style="margin: 0 0 12px;">Hello ${fullName}, your NVUnity account has been created successfully.</p>
                <table style="border-collapse: collapse; margin: 0 0 16px;">
                    <tr>
                        <td style="padding: 4px 12px 4px 0; font-weight: 700;">Email</td>
                        <td style="padding: 4px 0;">${email}</td>
                    </tr>
                    <tr>
                        <td style="padding: 4px 12px 4px 0; font-weight: 700;">Unit</td>
                        <td style="padding: 4px 0;">${unit}</td>
                    </tr>
                    <tr>
                        <td style="padding: 4px 12px 4px 0; font-weight: 700;">Role</td>
                        <td style="padding: 4px 0;">${role}</td>
                    </tr>
                </table>
                <p style="margin: 0; color: #64748B;">You can now sign in to the NVUnity portal using your email and the password provided by the admin team.</p>
            </div>
        `;

        let notificationWarning: string | null = null;

        try {
            await sendNotificationEmailSafely({
                to: email,
                subject: "Your NVUnity account has been created",
                html: welcomeMessage,
                text: `Your NVUnity account has been created. Email: ${email}. Unit: ${unit}. Role: ${role}. Sign in using your email and the password provided by the admin team.`,
                category: "account-created",
                metadata: {
                    fullName,
                    unit,
                    role,
                    createdBy: "admin-panel",
                },
            });
        } catch (error) {
            notificationWarning = error instanceof Error ? error.message : "Unable to send the account-created email.";
        }

        return NextResponse.json(
            {
                user: formatAdminUser(insertedUser as Record<string, unknown>),
                ...(notificationWarning ? { warning: notificationWarning } : {}),
            },
            { status: 201 },
        );
    } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to create user.";
        return NextResponse.json({ error: message }, { status: 500 });
    }
}

export async function PATCH(request: NextRequest) {
    try {
        const body = (await request.json()) as AdminUserUpdatePayload;
        const id = body.id?.trim();

        if (!id) {
            return NextResponse.json({ error: "User id is required." }, { status: 400 });
        }

        const staff = await requireStaff();
        if (staff.response) return staff.response;
        const supabase = staff.supabase;
        const { data: existingUser, error: fetchError } = await supabase
            .from("admin_users")
            .select("id, auth_user_id, email, role")
            .eq("id", id)
            .single();

        if (fetchError || !existingUser) {
            return NextResponse.json({ error: fetchError?.message ?? "User not found." }, { status: 404 });
        }

        const updates: Record<string, unknown> = {};
        if (existingUser.role === 'Super Admin' || (body.role !== undefined && !MANAGED_ROLES.has(body.role.trim()))) {
            return NextResponse.json({ error: "This account or role cannot be changed in User Management." }, { status: 403 });
        }
        const authUpdates: Record<string, unknown> = {};

        const metadataUpdates: Record<string, string> = {};
        if (body.fullName) {
            const fullName = body.fullName.trim();
            if (!fullName) return NextResponse.json({ error: "Full name is required." }, { status: 400 });
            updates.full_name = fullName;
            metadataUpdates.full_name = fullName;
        }
        if (body.unit) updates.unit = body.unit.trim();
        const nextRole = (body.role ?? existingUser.role ?? "").trim();

        if (body.email) {
            const email = body.email.trim().toLowerCase();
            if (requiresNvunityEmail(nextRole) && !NVUNITY_EMAIL_PATTERN.test(email)) {
                return NextResponse.json({ error: "Admin accounts must use an @nvunity email address." }, { status: 400 });
            }
            updates.email = email;
            authUpdates.email = email;
        }
        if (body.phone) updates.phone = body.phone.trim();
        if (body.role) {
            updates.role = body.role.trim();
            metadataUpdates.role = body.role.trim();
        }
        if (Object.keys(metadataUpdates).length > 0) authUpdates.user_metadata = metadataUpdates;
        if (body.status) updates.status = body.status;
        if (body.password) {
            if (body.password.length < 8) {
                return NextResponse.json({ error: "Password must be at least 8 characters." }, { status: 400 });
            }
            authUpdates.password = body.password;
        }

        if (Object.keys(authUpdates).length > 0) {
            const { error: authUpdateError } = await supabase.auth.admin.updateUserById(String(existingUser.auth_user_id), authUpdates);

            if (authUpdateError) {
                return NextResponse.json({ error: authUpdateError.message }, { status: 400 });
            }
        }

        const { data, error } = await supabase
            .from("admin_users")
            .update(updates)
            .eq("id", id)
            .select("id, auth_user_id, full_name, unit, email, phone, role, status, created_at")
            .single();

        if (error || !data) {
            return NextResponse.json({ error: error?.message ?? "Unable to update user." }, { status: 400 });
        }

        return NextResponse.json({ user: formatAdminUser(data as Record<string, unknown>) });
    } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to update user.";
        return NextResponse.json({ error: message }, { status: 500 });
    }
}

export async function DELETE(request: NextRequest) {
    try {
        const { searchParams } = new URL(request.url);
        const id = searchParams.get("id");

        if (!id) {
            return NextResponse.json({ error: "User id is required." }, { status: 400 });
        }

        const staff = await requireStaff();
        if (staff.response) return staff.response;
        const supabase = staff.supabase;
        const { data: existingUser, error: fetchError } = await supabase
            .from("admin_users")
            .select("id, auth_user_id, role")
            .eq("id", id)
            .single();

        if (fetchError || !existingUser) {
            return NextResponse.json({ error: fetchError?.message ?? "User not found." }, { status: 404 });
        }

        if (existingUser.role === 'Super Admin') {
            return NextResponse.json({ error: "Super Admin accounts cannot be deleted in User Management." }, { status: 403 });
        }
        const { error: deleteProfileError } = await supabase.from("admin_users").delete().eq("id", id);
        if (deleteProfileError) {
            return NextResponse.json({ error: deleteProfileError.message }, { status: 400 });
        }

        if (existingUser.auth_user_id) {
            await supabase.auth.admin.deleteUser(existingUser.auth_user_id);
        }

        return NextResponse.json({ ok: true });
    } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to delete user.";
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
