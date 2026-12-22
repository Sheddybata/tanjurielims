import { NextRequest, NextResponse } from "next/server";
import { isCaller, requireCaller } from "@/lib/ims/require-user";
import { getSupabaseAdmin } from "@/lib/supabase/client";
import {
  STAFF_PHOTO_BUCKET,
  STAFF_PHOTO_MAX_BYTES,
  STAFF_PHOTO_TYPES,
  STAFF_PHOTO_WRITE_ROLES,
  staffPhotoPath
} from "@/lib/ims/staff-photo";

export const dynamic = "force-dynamic";

const ID_CARD_ROLES = new Set([
  "chairman",
  "managing_director",
  "executive_director",
  "general_manager",
  "director_of_administration",
  "human_resources"
]);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isLocalDev(request: NextRequest) {
  const host = (request.headers.get("host") || "").split(":")[0];
  return process.env.NODE_ENV === "development" && (host === "localhost" || host === "127.0.0.1");
}

export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  if (!isLocalDev(request)) {
    const caller = await requireCaller(request);
    if (!isCaller(caller)) {
      return NextResponse.json({ error: caller.error }, { status: caller.status });
    }
    if (!ID_CARD_ROLES.has(caller.role)) {
      return NextResponse.json({ error: "You do not have access to staff ID cards" }, { status: 403 });
    }
  }

  if (!UUID_RE.test(params.id)) {
    return NextResponse.json({ error: "Photo not found" }, { status: 404 });
  }

  const admin = getSupabaseAdmin();
  const { data: staff } = await admin
    .from("staff")
    .select("photograph_path")
    .eq("id", params.id)
    .maybeSingle();

  if (!staff?.photograph_path) {
    return NextResponse.json({ error: "Photo not found" }, { status: 404 });
  }

  const { data: blob, error } = await admin.storage.from(STAFF_PHOTO_BUCKET).download(staff.photograph_path);

  if (error || !blob) {
    return NextResponse.json({ error: error?.message || "Photo could not be loaded" }, { status: 404 });
  }

  const bytes = Buffer.from(await blob.arrayBuffer());
  return new NextResponse(bytes, {
    headers: {
      "Content-Type": blob.type || "image/jpeg",
      "Cache-Control": "private, no-store"
    }
  });
}

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const caller = await requireCaller(request);
  if (!isCaller(caller)) {
    return NextResponse.json(
      { error: "Sign in to the IMS as Director of Administration, Human Resources, or General Manager to replace a photo." },
      { status: 401 }
    );
  }
  if (!STAFF_PHOTO_WRITE_ROLES.has(caller.role)) {
    return NextResponse.json(
      { error: "Only Director of Administration, Human Resources, or General Manager can replace staff photos." },
      { status: 403 }
    );
  }

  if (!UUID_RE.test(params.id)) {
    return NextResponse.json({ error: "Staff record was not found" }, { status: 404 });
  }

  const form = await request.formData();
  const file = form.get("photo");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "Choose a photo to upload" }, { status: 400 });
  }

  const extension = STAFF_PHOTO_TYPES[file.type];
  if (!extension) {
    return NextResponse.json({ error: "Upload a JPG, PNG, or WebP image" }, { status: 400 });
  }
  if (file.size > STAFF_PHOTO_MAX_BYTES) {
    return NextResponse.json({ error: "The photo must be 5MB or smaller" }, { status: 400 });
  }

  const admin = getSupabaseAdmin();
  const { data: staff } = await admin
    .from("staff")
    .select("id, full_name, photograph_path")
    .eq("id", params.id)
    .maybeSingle();
  if (!staff) {
    return NextResponse.json({ error: "Staff record was not found" }, { status: 404 });
  }

  const path = staffPhotoPath(staff.id, extension);
  const bytes = Buffer.from(await file.arrayBuffer());
  const { error: uploadError } = await admin.storage.from(STAFF_PHOTO_BUCKET).upload(path, bytes, {
    contentType: file.type,
    upsert: false
  });
  if (uploadError) {
    return NextResponse.json({ error: uploadError.message }, { status: 400 });
  }

  const { error: updateError } = await admin
    .from("staff")
    .update({ photograph_path: path, updated_at: new Date().toISOString() })
    .eq("id", staff.id);

  if (updateError) {
    await admin.storage.from(STAFF_PHOTO_BUCKET).remove([path]);
    return NextResponse.json({ error: updateError.message }, { status: 400 });
  }

  await admin.from("staff_documents").insert({
    staff_id: staff.id,
    doc_type: "passport_photograph",
    storage_path: `${STAFF_PHOTO_BUCKET}/${path}`,
    uploaded_by: caller.userId
  });

  return NextResponse.json({
    ok: true,
    fullName: staff.full_name,
    photoUrl: `/api/id-cards/photo/${staff.id}?v=${Date.now()}`
  });
}
