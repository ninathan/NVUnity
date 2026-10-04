import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireStaff } from "@/lib/auth/staff";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await params;
    const reservationCode = code?.trim();

    if (!reservationCode) {
      return NextResponse.json({ error: "Reservation code is required." }, { status: 400 });
    }

    const supabase = createSupabaseAdminClient();
    const { data, error } = await supabase
      .from("facility_reservations")
      .select("proof_of_payment_uri, archived_at")
      .eq("reservation_code", reservationCode)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (data?.archived_at) {
      const access = await requireStaff();
      if (access.response) return access.response;
    }
    if (!data?.proof_of_payment_uri) {
      return NextResponse.json({ error: "No payment proof found for this reservation." }, { status: 404 });
    }

    const uri = String(data.proof_of_payment_uri);

    if (uri.startsWith("http://") || uri.startsWith("https://")) {
      return NextResponse.json({ url: uri }, { status: 200 });
    }

    const storagePath = uri.replace(/^\/+/, "");
    const { data: urlData } = supabase.storage.from("proof-of-payment").getPublicUrl(storagePath);

    if (!urlData?.publicUrl) {
      return NextResponse.json({ error: "Unable to resolve payment proof URL." }, { status: 404 });
    }

    return NextResponse.json({ url: urlData.publicUrl }, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to load proof of payment.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
