import { NextRequest, NextResponse } from "next/server";
import { isCaller, requireCaller } from "@/lib/ims/require-user";
import { admin } from "@/lib/ims/service-server";
import { isMissingTableError } from "@/lib/ims/service";

export async function GET(request: NextRequest) {
  const caller = await requireCaller(request);
  if (!isCaller(caller)) return NextResponse.json({ error: caller.error }, { status: caller.status });
  if (caller.role !== "chairman") {
    return NextResponse.json({ error: "Chairman overview is restricted to the Board Chairman" }, { status: 403 });
  }

  const db = admin();

  const [staffRes, cashRes, suitesRes, reqRes, annRes, leaveRes] = await Promise.all([
    db
      .from("staff")
      .select("id, status, departments(name, subsidiaries(name))")
      .not("status", "in", "(resigned,retired,dismissed)")
      .range(0, 4999),
    db
      .from("cash_entries")
      .select("id, entry_date, opening_balance, cash_in, cash_out, closing_balance, source, purpose, department_id")
      .order("entry_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(200),
    db
      .from("suite_checkins")
      .select("id, check_in_date, amount_paid, suite_name, guest_name, payment_method")
      .order("check_in_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(200),
    db
      .from("service_requests")
      .select(
        "id, reference_code, title, status, created_at, subsidiaries(name), departments:departments!department_id(name, subsidiaries(name)), requester:profiles!service_requests_requester_id_fkey(full_name)"
      )
      .order("created_at", { ascending: false })
      .limit(50),
    db
      .from("announcements")
      .select("id, title, body, audience, is_pinned, created_at")
      .eq("is_published", true)
      .order("is_pinned", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(4),
    db
      .from("leave_requests")
      .select("id, status")
      .in("status", ["pending_executive_director", "pending_director_of_administration"])
  ]);

  const staffRows = staffRes.error ? [] : (staffRes.data ?? []);
  const bySub = new Map<string, number>();
  for (const row of staffRows as any[]) {
    const dept = Array.isArray(row.departments) ? row.departments[0] : row.departments;
    const sub = Array.isArray(dept?.subsidiaries) ? dept.subsidiaries[0] : dept?.subsidiaries;
    const name = sub?.name || "Unassigned";
    bySub.set(name, (bySub.get(name) ?? 0) + 1);
  }
  const staffBySubsidiary = Array.from(bySub.entries())
    .map(([subsidiary, count]) => ({ subsidiary, count }))
    .sort((a, b) => b.count - a.count || a.subsidiary.localeCompare(b.subsidiary));

  const cashEntries = cashRes.error && isMissingTableError(cashRes.error) ? [] : (cashRes.data ?? []);
  const suiteCheckins = suitesRes.error && isMissingTableError(suitesRes.error) ? [] : (suitesRes.data ?? []);
  const allRequests = reqRes.error && isMissingTableError(reqRes.error) ? [] : (reqRes.data ?? []);
  const openStatuses = new Set(["draft", "submitted", "under_review", "needs_information", "approved", "in_progress"]);
  const openRequestsCount = (allRequests as any[]).filter((r) => openStatuses.has(r.status)).length;
  const recentRequests = (allRequests as any[]).slice(0, 6).map((item) => {
    const directSub = Array.isArray(item.subsidiaries) ? item.subsidiaries[0] : item.subsidiaries;
    const dept = Array.isArray(item.departments) ? item.departments[0] : item.departments;
    const deptSub = Array.isArray(dept?.subsidiaries) ? dept.subsidiaries[0] : dept?.subsidiaries;
    const requester = Array.isArray(item.requester) ? item.requester[0] : item.requester;
    return {
      id: item.id,
      referenceCode: item.reference_code,
      title: item.title,
      status: item.status,
      createdAt: item.created_at,
      subsidiary: directSub?.name || deptSub?.name || "",
      department: dept?.name || "",
      requester: requester?.full_name || ""
    };
  });

  const announcements = annRes.error && isMissingTableError(annRes.error) ? [] : (annRes.data ?? []);
  const pendingLeaveCount = leaveRes.error ? 0 : (leaveRes.data ?? []).length;

  return NextResponse.json({
    staffTotal: staffRows.length,
    staffBySubsidiary,
    cashEntries,
    suiteCheckins,
    openRequestsCount,
    recentRequests,
    announcements,
    pendingLeaveCount
  });
}
