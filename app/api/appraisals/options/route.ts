import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/client";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const admin = getSupabaseAdmin();
    const [deptResult, staffResult] = await Promise.all([
      admin
        .from("departments")
        .select("id, name, code, subsidiary_id, subsidiaries(id, name, code, sort_order)")
        .order("name"),
      admin
        .from("staff")
        .select("id, full_name, department_id, staff_number, job_title, employment_type, start_date, work_location, status")
        .not("status", "in", "(resigned,retired,dismissed)")
        .order("full_name")
    ]);

    if (deptResult.error) {
      return NextResponse.json({ error: deptResult.error.message }, { status: 400 });
    }

    const departments = (deptResult.data ?? []).map((row: any) => {
      const subsidiary = Array.isArray(row.subsidiaries) ? row.subsidiaries[0] : row.subsidiaries;
      return {
        id: row.id as string,
        name: row.name as string,
        code: (row.code as string | null) ?? null,
        subsidiaryId: (row.subsidiary_id as string | null) ?? subsidiary?.id ?? null,
        subsidiaryName: (subsidiary?.name as string | null) ?? null,
        subsidiaryCode: (subsidiary?.code as string | null) ?? null
      };
    });

    const staff = (staffResult.data ?? []).map((row: any) => ({
      id: row.id as string,
      fullName: row.full_name as string,
      departmentId: (row.department_id as string | null) ?? null,
      staffNumber: (row.staff_number as string | null) ?? null,
      jobTitle: (row.job_title as string | null) ?? null,
      employmentType: (row.employment_type as string | null) ?? null,
      startDate: (row.start_date as string | null) ?? null,
      workLocation: (row.work_location as string | null) ?? null
    }));

    return NextResponse.json({ departments, staff });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not load appraisal options" },
      { status: 500 }
    );
  }
}
