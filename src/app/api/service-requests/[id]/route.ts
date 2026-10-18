import { NextResponse } from "next/server";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { parseCancellationReason } from "@/lib/cancellationReason";
import { requireStaff } from "@/lib/auth/staff";


// ============================================================
// PATCH
// ============================================================

export async function PATCH(req: Request, context: any) {
  const access = await requireStaff(['Admin', 'Security']);
  if (access.response) return access.response;
  const supabase = createSupabaseAdminClient();
  const supabaseServer = await createSupabaseServerClient();

  try {
    // ========================================================
    // 1. AUTHENTICATED USER
    // ========================================================

    const {
      data: { user },
      error: userError,
    } = await supabaseServer.auth.getUser();

    if (userError || !user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }


    // ========================================================
    // 2. STAFF PROFILE
    // ========================================================

    const { data: staff, error: staffError } = await supabase
      .from("admin_users")
      .select("auth_user_id, full_name, role, status")
      .eq("auth_user_id", user.id)
      .single();

    if (staffError || !staff) {
      return NextResponse.json(
        { error: "Staff account not found" },
        { status: 403 }
      );
    }

    if (staff.status !== "Active") {
      return NextResponse.json(
        { error: "Staff account is inactive" },
        { status: 403 }
      );
    }

    const role = String(staff.role ?? "")
      .trim()
      .toLowerCase();

    if (!["admin", "super admin", "security"].includes(role)) {
      return NextResponse.json(
        { error: "Unauthorized role" },
        { status: 403 }
      );
    }


    // ========================================================
    // 3. BODY
    // ========================================================

    const body = await req.json();
    const { status, priority } = body;
    let cancellationReason: string | null = null;
    if (typeof status === "string" && ["cancelled", "canceled"].includes(status.trim().toLowerCase())) {
      try { cancellationReason = parseCancellationReason(body.cancellation_reason); }
      catch (error) { return NextResponse.json({ error: (error as Error).message }, { status: 400 }); }
    }

    const hasStatus =
      typeof status === "string" &&
      status.trim().length > 0;

    const hasPriority =
      typeof priority === "string" &&
      priority.trim().length > 0;

    if (!hasStatus && !hasPriority) {
      return NextResponse.json(
        { error: "Missing status or priority" },
        { status: 400 }
      );
    }


    // ========================================================
    // 4. ID
    // ========================================================

    const params = await context.params;
    const id = params?.id;

    if (!id) {
      return NextResponse.json(
        { error: "Missing id" },
        { status: 400 }
      );
    }


    // ========================================================
    // 5. STATUS MAPPER
    // ========================================================

    const mapStatus = (s: string) => {
      const normalized = s.trim().toLowerCase();

      if (
        normalized === "pending" ||
        normalized === "received"
      ) {
        return "Received";
      }

      if (
        normalized === "in-progress" ||
        normalized === "in progress"
      ) {
        return "In Progress";
      }

      if (normalized === "completed") {
        return "Completed";
      }

      if (normalized === "approved") return "Approved";

      if (
        normalized === "cancelled" ||
        normalized === "canceled"
      ) {
        return "Cancelled";
      }

      return "Received";
    };


    // ========================================================
    // 6. PRIORITY MAPPER
    // ========================================================

    const mapPriority = (p: string) => {
      const normalized = p.trim().toLowerCase();

      if (
        normalized === "high" ||
        normalized === "urgent"
      ) {
        return "urgent";
      }

      if (
        normalized === "medium" ||
        normalized === "normal"
      ) {
        return "normal";
      }

      if (
        normalized === "low" ||
        normalized === "minor"
      ) {
        return "low";
      }

      return "normal";
    };


    // ========================================================
    // 7. CHECK NV_ADMIN TABLE
    // ========================================================

    const { data: oldAdminRequest } = await supabase
      .schema("nv_admin").from("service_requests")
      .select("*")
      .eq("id", id)
      .maybeSingle();


    // ========================================================
    // 8. IF REQUEST EXISTS IN NV_ADMIN
    // ========================================================

    if (oldAdminRequest) {
      if (oldAdminRequest.archived_at && !['admin', 'super admin'].includes(role)) {
        return NextResponse.json({ error: 'Archived requests require admin access.' }, { status: 403 });
      }
      const adminPayload: Record<string, string> = {};

      if (hasStatus) {
        adminPayload.status = status.trim();
        if (cancellationReason) adminPayload.cancellation_reason = cancellationReason;
      }

      if (hasPriority) {
        adminPayload.priority = mapPriority(priority);
      }


      const {
        data: updatedAdminRequest,
        error: adminUpdateError,
      } = await supabase
        .schema("nv_admin").from("service_requests")
        .update(adminPayload)
        .eq("id", id)
        .select()
        .single();


      if (adminUpdateError || !updatedAdminRequest) {
        return NextResponse.json(
          {
            error:
              adminUpdateError?.message ||
              "Failed to update service request",
          },
          { status: 500 }
        );
      }


      // Build changes
      const before: Record<string, unknown> = {};
      const after: Record<string, unknown> = {};


      if (
        oldAdminRequest.status !==
        updatedAdminRequest.status
      ) {
        before.status = oldAdminRequest.status;
        after.status = updatedAdminRequest.status;
      }


      if (
        oldAdminRequest.priority !==
        updatedAdminRequest.priority
      ) {
        before.priority = oldAdminRequest.priority;
        after.priority = updatedAdminRequest.priority;
      }


      // Determine action
      let auditAction = "service_request.updated";

      if (
        oldAdminRequest.status !==
        updatedAdminRequest.status
      ) {
        auditAction =
          "service_request.status_changed";
      } else if (
        oldAdminRequest.priority !==
        updatedAdminRequest.priority
      ) {
        auditAction =
          "service_request.priority_changed";
      }


      // Create audit record
      if (Object.keys(before).length > 0) {
        const { error: auditError } = await supabase
          .from("audit_logs")
          .insert({
            actor_id: user.id,
            actor_name: staff.full_name,
            actor_role: staff.role,

            action: auditAction,

            entity_type: "service_requests",
            entity_id: updatedAdminRequest.id,

            outcome: "success",

            details: {
              reference:
                updatedAdminRequest.request_code,
              before,
              after,
            },
          });


        if (auditError) {
          console.error(
            "Audit log error:",
            auditError
          );
        }
      }


      return NextResponse.json(updatedAdminRequest);
    }


    // ========================================================
    // 9. OTHERWISE CHECK PUBLIC SERVICE_REQUESTS
    // ========================================================

    const {
      data: oldRequest,
      error: oldRequestError,
    } = await supabase
      .from("service_requests")
      .select(
        "id, request_code, status, priority, archived_at"
      )
      .eq("id", id)
      .single();


    if (oldRequestError || !oldRequest) {
      return NextResponse.json(
        {
          error:
            oldRequestError?.message ||
            "Service request not found",
        },
        { status: 404 }
      );
    }


    // ========================================================
    // 10. PUBLIC UPDATE PAYLOAD
    // ========================================================

    if (oldRequest.archived_at && !['admin', 'super admin'].includes(role)) {
      return NextResponse.json({ error: 'Archived requests require admin access.' }, { status: 403 });
    }
    const publicPayload: Record<string, string> = {};

    if (hasStatus) {
      publicPayload.status = mapStatus(status);
      if (cancellationReason) publicPayload.cancellation_reason = cancellationReason;
    }

    if (hasPriority) {
      publicPayload.priority =
        mapPriority(priority);
    }


    // ========================================================
    // 11. UPDATE PUBLIC REQUEST
    // ========================================================

    const {
      data: updatedRequest,
      error: updateError,
    } = await supabase
      .from("service_requests")
      .update(publicPayload)
      .eq("id", id)
      .select()
      .single();


    if (updateError || !updatedRequest) {
      return NextResponse.json(
        {
          error:
            updateError?.message ||
            "Failed to update service request",
        },
        { status: 500 }
      );
    }


    // ========================================================
    // 12. BUILD CHANGES
    // ========================================================

    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};


    if (
      oldRequest.status !==
      updatedRequest.status
    ) {
      before.status = oldRequest.status;
      after.status = updatedRequest.status;
    }


    if (
      oldRequest.priority !==
      updatedRequest.priority
    ) {
      before.priority = oldRequest.priority;
      after.priority = updatedRequest.priority;
    }


    // ========================================================
    // 13. DETERMINE ACTION
    // ========================================================

    let auditAction = "service_request.updated";

    if (
      oldRequest.status !==
      updatedRequest.status
    ) {
      auditAction =
        "service_request.status_changed";
    } else if (
      oldRequest.priority !==
      updatedRequest.priority
    ) {
      auditAction =
        "service_request.priority_changed";
    }


    // ========================================================
    // 14. CREATE AUDIT LOG
    // ========================================================

    if (Object.keys(before).length > 0) {
      const { error: auditError } = await supabase
        .from("audit_logs")
        .insert({
          actor_id: user.id,
          actor_name: staff.full_name,
          actor_role: staff.role,

          action: auditAction,

          entity_type: "service_requests",
          entity_id: updatedRequest.id,

          outcome: "success",

          details: {
            reference:
              updatedRequest.request_code,
            before,
            after,
          },
        });


      if (auditError) {
        console.error(
          "Audit log error:",
          auditError
        );
      }
    }


    return NextResponse.json(updatedRequest);

  } catch (err: unknown) {
    console.error(
      "Service request PATCH error:",
      err
    );

    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Internal server error",
      },
      { status: 500 }
    );
  }
}


// ============================================================
// GET
// ============================================================

export async function GET(
  _req: Request,
  context: any
) {
  const access = await requireStaff(['Admin', 'Security']);
  if (access.response) return access.response;
  const supabase = createSupabaseAdminClient();

  try {
    const params = await context.params;
    const id = params?.id;

    if (!id) {
      return NextResponse.json(
        { error: "Missing id" },
        { status: 400 }
      );
    }


    // Check nv_admin first
    const { data: adminData } = await supabase
      .schema("nv_admin").from("service_requests")
      .select("*")
      .eq("id", id)
      .maybeSingle();


    if (adminData) {
      if (adminData.archived_at) {
        const auth = await requireStaff();
        if (auth.response) return auth.response;
      }
      return NextResponse.json(adminData);
    }


    // Otherwise check public table
    const {
      data: publicData,
      error: publicError,
    } = await supabase
      .from("service_requests")
      .select("*")
      .eq("id", id)
      .single();


    if (publicError || !publicData) {
      return NextResponse.json(
        {
          error:
            publicError?.message ||
            "Service request not found",
        },
        { status: 404 }
      );
    }


    if (publicData.archived_at) {
      const auth = await requireStaff();
      if (auth.response) return auth.response;
    }
    return NextResponse.json(publicData);

  } catch (err: unknown) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Internal server error",
      },
      { status: 500 }
    );
  }
}
