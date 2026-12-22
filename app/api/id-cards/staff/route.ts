import { NextRequest, NextResponse } from "next/server";
import { isCaller, requireCaller } from "@/lib/ims/require-user";
import { getSupabaseAdmin } from "@/lib/supabase/client";

export const dynamic = "force-dynamic";

const ID_CARD_ROLES = new Set([
  "chairman",
  "managing_director",
  "executive_director",
  "general_manager",
  "director_of_administration",
  "human_resources"
]);

const EXCLUDED_STATUSES = new Set(["dismissed", "resigned", "retired", "terminated", "inactive"]);

async function authorize(request: NextRequest) {
  const host = (request.headers.get("host") || "").split(":")[0];
  const isLocalDev =
    process.env.NODE_ENV === "development" && (host === "localhost" || host === "127.0.0.1");
  if (isLocalDev) return null;

  const caller = await requireCaller(request);
  if (!isCaller(caller)) {
    return NextResponse.json({ error: caller.error }, { status: caller.status });
  }
  if (!ID_CARD_ROLES.has(caller.role)) {
    return NextResponse.json({ error: "You do not have access to staff ID cards" }, { status: 403 });
  }
  return null;
}

export async function GET(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;

  const admin = getSupabaseAdmin();
  const { data, error } = await admin
    .from("staff")
    .select(
      "id, staff_number, full_name, job_title, status, photograph_path, departments(name, subsidiaries(name))"
    )
    .order("staff_number");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const rows = data ?? [];
  const staff = rows
    .filter((row: any) => !EXCLUDED_STATUSES.has(String(row.status || "").toLowerCase()))
    .map((row: any) => {
      const dept = Array.isArray(row.departments) ? row.departments[0] : row.departments;
      const sub = dept
        ? Array.isArray(dept.subsidiaries)
          ? dept.subsidiaries[0]
          : dept.subsidiaries
        : null;
      return {
        id: row.id,
        staffNumber: row.staff_number || "",
        fullName: row.full_name || "",
        jobTitle: row.job_title || "Staff Member",
        status: row.status || "",
        subsidiaryName: sub?.name || "Tanjuriel Corporation",
        departmentName: dept?.name || "—",
        hasPhoto: Boolean(row.photograph_path),
        photoUrl: row.photograph_path ? `/api/id-cards/photo/${row.id}` : null,
        validUntil: "December 2027"
      };
    });

  const excluded = rows
    .filter((row: any) => EXCLUDED_STATUSES.has(String(row.status || "").toLowerCase()))
    .map((row: any) => ({
      staffNumber: row.staff_number,
      fullName: row.full_name,
      status: row.status
    }));

  return NextResponse.json({ staff, excluded });
}
