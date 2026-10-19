import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const STORAGE_BUCKET = "proof-of-payment";

function normalizeProofPath(input: string): string {
  const uri = input.trim();

  if (!uri) {
    return "";
  }

  if (uri.startsWith("http://") || uri.startsWith("https://")) {
    return uri;
  }

  const withoutLeadingSlashes = uri.replace(/^\/+/, "");

  if (!withoutLeadingSlashes) {
    return "";
  }

  if (withoutLeadingSlashes.startsWith(`${STORAGE_BUCKET}/`)) {
    return withoutLeadingSlashes.replace(`${STORAGE_BUCKET}/`, "");
  }

  if (withoutLeadingSlashes.includes("/storage/v1/object/public/")) {
    const publicPrefix = `/storage/v1/object/public/${STORAGE_BUCKET}/`;
    const rest = withoutLeadingSlashes.split("/storage/v1/object/public/")[1];

    if (rest?.startsWith(`${STORAGE_BUCKET}/`)) {
      return rest.replace(`${STORAGE_BUCKET}/`, "");
    }

    return rest ?? "";
  }

  if (withoutLeadingSlashes.includes("/storage/v1/object/sign/")) {
    const rest = withoutLeadingSlashes.split("/storage/v1/object/sign/")[1];
    if (rest?.startsWith(`${STORAGE_BUCKET}/`)) {
      return rest.replace(`${STORAGE_BUCKET}/`, "");
    }

    return rest ?? "";
  }

  return withoutLeadingSlashes;
}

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
      .select("proof_of_payment_uri")
      .eq("reservation_code", reservationCode)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!data?.proof_of_payment_uri) {
      return NextResponse.json({ error: "No payment proof found for this reservation." }, { status: 404 });
    }

    const rawUri = String(data.proof_of_payment_uri);

    if (rawUri.startsWith("http://") || rawUri.startsWith("https://")) {
      return NextResponse.json({ url: rawUri }, { status: 200 });
    }

    const storagePath = normalizeProofPath(rawUri);

    if (!storagePath) {
      return NextResponse.json({ error: "Payment proof storage path was not found." }, { status: 404 });
    }

    const { data: publicUrlData } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(storagePath);
    if (publicUrlData?.publicUrl) {
      return NextResponse.json({ url: publicUrlData.publicUrl }, { status: 200 });
    }

    const { data: signedUrlData, error: signedUrlError } = await supabase.storage
      .from(STORAGE_BUCKET)
      .createSignedUrl(storagePath, 60 * 60 * 24);

    if (signedUrlError) {
      return NextResponse.json({ error: signedUrlError.message }, { status: 500 });
    }

    if (!signedUrlData?.signedUrl) {
      return NextResponse.json({ error: "Unable to resolve payment proof URL." }, { status: 404 });
    }

    return NextResponse.json({ url: signedUrlData.signedUrl }, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to load proof of payment.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
