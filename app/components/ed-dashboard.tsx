"use client";

import { useEffect, useMemo, useState } from "react";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import type { DepartmentRow } from "@/lib/ims/data";
import type { ChairmanApprovalAction, ChairmanLead, ChairmanSubmission, ChairmanTimeRange } from "@/app/components/chairman-dashboard";
import { requestStatusLabel, type RequestStatus } from "@/lib/ims/service";

type EdTargetPage =
  | "Department Reports"
  | "Directory"
  | "Staff Register"
  | "Requests"
  | "Leave"
  | "Announcements"
  | "Directorate KPIs"
  | "Marketing Pipeline"
  | "Assets"
  | "Cash Book"
  | "Check-ins"
  | "Jalingo Road Construction";

type LeaveRow = {
  id: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  working_days?: number;
  status: string;
  staff?: { full_name?: string; staff_number?: string } | Array<{ full_name?: string; staff_number?: string }> | null;
};

type ServiceReq = {
  id: string;
  reference_code: string;
  title: string;
  status: string;
  created_at: string;
  requester?: { full_name?: string } | Array<{ full_name?: string }> | null;
};

type KpiRow = {
  id: string;
  measure: string;
  target_value: number;
  unit: string;
  period_start: string;
  period_end: string;
  actual_value: number | null;
  subsidiary_id: string;
  departments?: { name?: string } | Array<{ name?: string }> | null;
};

type AssetLite = {
  id?: string;
  asset_id: string;
  name: string;
  status: string;
};

async function authHeaders() {
  const { data } = await getSupabaseBrowser().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("You must be signed in.");
  return { Authorization: `Bearer ${token}` };
}

function lagosTodayIso() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
}

function lagosDateLabel() {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  }).format(new Date());
}

const HONORIFICS = new Set(["mr", "mrs", "ms", "miss", "dr", "prof", "engr", "chief", "alh", "alhaji", "hajia", "pastor", "rev", "bar", "barr"]);

function greetingName(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "Director";
  const firstClean = parts[0].replace(/[.,]+$/g, "").toLowerCase();
  if (HONORIFICS.has(firstClean) && parts[1]) {
    return `${parts[0].replace(/,+$/, "")} ${parts[1].replace(/,+$/, "")}`;
  }
  return parts[0].replace(/,+$/, "");
}

function lagosGreeting(name: string) {
  const display = greetingName(name);
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Africa/Lagos",
      hour: "2-digit",
      hour12: false
    }).format(new Date())
  );
  if (hour < 12) return `Good morning, ${display}`;
  if (hour < 17) return `Good afternoon, ${display}`;
  return `Good evening, ${display}`;
}

function daysAgoIso(baseIso: string, days: number) {
  const [y, m, d] = baseIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() - days);
  return dt.toISOString().slice(0, 10);
}

function inRange(dateValue: string | null | undefined, range: ChairmanTimeRange, today: string) {
  if (range === "all") return true;
  const iso = String(dateValue ?? "").slice(0, 10);
  if (!iso) return false;
  if (range === "today") return iso === today;
  if (range === "week") return iso >= daysAgoIso(today, 6) && iso <= today;
  if (range === "month") return iso.slice(0, 7) === today.slice(0, 7);
  return true;
}

function formatNaira(value: number) {
  return `₦${Number(value || 0).toLocaleString("en-NG", { maximumFractionDigits: 0 })}`;
}

function titleCase(value: string) {
  return String(value || "").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function statusLabel(status: ChairmanSubmission["status"]) {
  if (status === "Pending Chairman Review") return "Waiting on you";
  return status;
}

function statusTone(status: ChairmanSubmission["status"]) {
  if (status === "Approved") return "bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200";
  if (status === "Pending Chairman Review") return "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200";
  if (status === "Returned") return "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200";
  return "bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200";
}

const RANGE_OPTIONS: Array<{ id: ChairmanTimeRange; label: string }> = [
  { id: "today", label: "Today" },
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
  { id: "all", label: "All time" }
];

const RANGE_PHRASE: Record<ChairmanTimeRange, string> = {
  today: "today",
  week: "in the last 7 days",
  month: "this month",
  all: "across all time"
};

export function ExecutiveDirectorDashboard({
  name,
  subsidiaryId,
  subsidiaryName,
  submissions,
  leads,
  assets,
  departmentRows,
  showCash,
  showCheckins,
  showSite,
  onReportOpen,
  onApproveReport,
  onReturnReport,
  onNavigate,
  onOpenReportsFiltered
}: {
  name: string;
  subsidiaryId?: string;
  subsidiaryName?: string;
  submissions: ChairmanSubmission[];
  leads: ChairmanLead[];
  assets: AssetLite[];
  departmentRows: DepartmentRow[];
  showCash?: boolean;
  showCheckins?: boolean;
  showSite?: boolean;
  onReportOpen: (id: string) => void;
  onApproveReport: (id: string) => Promise<void>;
  onReturnReport: (id: string) => void;
  onNavigate: (page: EdTargetPage) => void;
  onOpenReportsFiltered: (filter: {
    department?: string;
    status?: "All" | "Pending Chairman Review" | "Approved" | "Returned";
    exceptionsOnly?: boolean;
  }) => void;
}) {
  const today = useMemo(() => lagosTodayIso(), []);
  const [range, setRange] = useState<ChairmanTimeRange>("all");
  const [rangeTouched, setRangeTouched] = useState(false);
  const [staffCount, setStaffCount] = useState<number | null>(null);
  const [leaveRows, setLeaveRows] = useState<LeaveRow[]>([]);
  const [waitingRequests, setWaitingRequests] = useState<ServiceReq[]>([]);
  const [kpis, setKpis] = useState<KpiRow[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function loadExtras() {
    const headers = await authHeaders();
    const [dirRes, leaveRes, reqRes, kpiRes] = await Promise.all([
      fetch("/api/directory", { headers }),
      fetch("/api/leave", { headers }),
      fetch("/api/service/requests?scope=waiting", { headers }),
      fetch("/api/kpis", { headers })
    ]);
    const [dirData, leaveData, reqData, kpiData] = await Promise.all([
      dirRes.json().catch(() => ({})),
      leaveRes.json().catch(() => ({})),
      reqRes.json().catch(() => ({})),
      kpiRes.json().catch(() => ({}))
    ]);
    if (dirRes.ok) setStaffCount((dirData.people ?? []).length);
    if (leaveRes.ok) setLeaveRows((leaveData.requests ?? []) as LeaveRow[]);
    if (reqRes.ok) setWaitingRequests((reqData.requests ?? []) as ServiceReq[]);
    if (kpiRes.ok) {
      const rows = (kpiData.kpis ?? []) as KpiRow[];
      setKpis(subsidiaryId ? rows.filter((item) => item.subsidiary_id === subsidiaryId) : rows);
    }
  }

  useEffect(() => {
    loadExtras().catch(() => {});
  }, [subsidiaryId]);

  useEffect(() => {
    if (rangeTouched) return;
    const hasMonth = submissions.some((s) => s.status !== "Draft" && inRange(s.date, "month", today));
    setRange(hasMonth ? "month" : "all");
  }, [submissions, today, rangeTouched]);

  const filedAll = useMemo(() => submissions.filter((s) => s.status !== "Draft"), [submissions]);
  const filed = useMemo(() => filedAll.filter((s) => inRange(s.date, range, today)), [filedAll, range, today]);

  const pendingReportsAll = useMemo(
    () => filedAll.filter((s) => s.status === "Pending Chairman Review"),
    [filedAll]
  );
  const pendingLeave = useMemo(
    () => leaveRows.filter((item) => item.status === "pending_executive_director"),
    [leaveRows]
  );

  const totalActionsNeeded = pendingReportsAll.length + pendingLeave.length + waitingRequests.length;

  const deptTotal = departmentRows.length || 1;
  const reportingDeptCount = useMemo(() => {
    const keys = new Set<string>();
    for (const item of filed) keys.add(item.departmentId || item.department);
    return keys.size;
  }, [filed]);
  const reportingPct = Math.min(100, Math.round((reportingDeptCount / deptTotal) * 100));

  const exceptionsCount = useMemo(() => {
    const flaggedReports = filed.filter((item) => item.priority !== "Normal" || item.status === "Returned").length;
    const flaggedAssets = assets.filter((a) =>
      ["Maintenance Required", "Critical Fault", "Under Construction"].includes(a.status)
    ).length;
    return flaggedReports + flaggedAssets;
  }, [filed, assets]);

  const accountRows = useMemo(() => {
    return departmentRows.map((dept) => {
      const rows = filed.filter((item) => item.departmentId === dept.id || item.department === dept.name);
      return {
        id: dept.id,
        name: dept.name,
        count: rows.length,
        billed: rows.reduce((sum, item) => sum + (item.revenue || 0), 0),
        collected: rows.reduce((sum, item) => sum + (item.cashIn || 0), 0),
        spend: rows.reduce((sum, item) => sum + (item.expenses || 0), 0),
        latest: rows[0] ?? null
      };
    });
  }, [departmentRows, filed]);

  async function decideLeave(requestId: string, decision: "approve" | "refuse") {
    setBusyId(`leave:${requestId}`);
    setError("");
    setNotice("");
    try {
      const headers = await authHeaders();
      const response = await fetch("/api/leave", {
        method: "PATCH",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ requestId, decision })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not update leave");
      setNotice(decision === "approve" ? "Leave forwarded to the Director of Administration." : "Leave refused.");
      await loadExtras();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update leave");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Executive Director Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-blue-950 via-blue-800 to-sky-600" />
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-800">
              {subsidiaryName || "Subsidiary Office"} · {lagosDateLabel()}
            </p>
            <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-950 sm:text-[26px]">
              {lagosGreeting(name)}
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
              {departmentRows.length} {departmentRows.length === 1 ? "department" : "departments"} and{" "}
              <span className="font-semibold text-slate-900">
                {staffCount == null ? "…" : `${staffCount} verified staff`}
              </span>{" "}
              under your office. Showing performance <span className="font-semibold text-slate-900">{RANGE_PHRASE[range]}</span>.
            </p>
          </div>

          <div
            role="group"
            aria-label="Time range"
            className="inline-flex self-start rounded-2xl border border-slate-200 bg-slate-50 p-1"
          >
            {RANGE_OPTIONS.map((option) => {
              const active = range === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => {
                    setRangeTouched(true);
                    setRange(option.id);
                  }}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition sm:px-3.5 sm:text-sm ${
                    active
                      ? "bg-white text-blue-900 shadow-sm ring-1 ring-slate-200/80"
                      : "text-slate-600 hover:text-slate-950"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        {(showCash || showCheckins || showSite) && (
          <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
            {showSite && (
              <button type="button" onClick={() => onNavigate("Jalingo Road Construction")} className="secondary-button !py-1.5 text-xs">
                Jalingo Road Construction →
              </button>
            )}
            {showCash && (
              <button type="button" onClick={() => onNavigate("Cash Book")} className="secondary-button !py-1.5 text-xs">
                Cash Book →
              </button>
            )}
            {showCheckins && (
              <button type="button" onClick={() => onNavigate("Check-ins")} className="secondary-button !py-1.5 text-xs">
                Guest Suite Check-ins →
              </button>
            )}
          </div>
        )}
      </section>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {notice && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}

      {/* 4 Interactive KPIs */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => onOpenReportsFiltered({ department: "All", status: "Pending Chairman Review" })}
          className="group rounded-3xl border border-slate-200/90 bg-white p-5 text-left shadow-sm transition hover:border-amber-300 hover:shadow"
        >
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500">Awaiting Your Approval</p>
            <span className={`h-2.5 w-2.5 rounded-full ${totalActionsNeeded > 0 ? "bg-amber-500" : "bg-emerald-500"}`} />
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums text-slate-950">{totalActionsNeeded}</p>
          <p className="mt-3 text-xs text-slate-600">
            {pendingReportsAll.length} reports · {pendingLeave.length} leave · {waitingRequests.length} requests
          </p>
          <p className="mt-1.5 text-xs font-semibold text-blue-800">Review pending queue →</p>
        </button>

        <button
          type="button"
          onClick={() => onOpenReportsFiltered({ department: "All", status: "All" })}
          className="group rounded-3xl border border-slate-200/90 bg-white p-5 text-left shadow-sm transition hover:border-blue-300 hover:shadow"
        >
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500">Reporting Coverage</p>
            <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-blue-800">
              {reportingPct}%
            </span>
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums text-slate-950">
            {reportingDeptCount}
            <span className="text-lg font-medium text-slate-400"> / {deptTotal}</span>
          </p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-blue-700" style={{ width: `${reportingPct}%` }} />
          </div>
          <p className="mt-2.5 text-xs text-slate-500">
            {filed.length} {filed.length === 1 ? "report" : "reports"} filed {RANGE_PHRASE[range]}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("Directory")}
          className="group rounded-3xl border border-slate-200/90 bg-white p-5 text-left shadow-sm transition hover:border-blue-300 hover:shadow"
        >
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500">Subsidiary Staff</p>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">Verified</span>
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums text-slate-950">
            {staffCount == null ? "—" : staffCount}
          </p>
          <p className="mt-3 text-xs text-slate-600">Across {departmentRows.length} desks in your subsidiary</p>
          <p className="mt-1.5 text-xs font-semibold text-blue-800">Open directory →</p>
        </button>

        <button
          type="button"
          onClick={() => onOpenReportsFiltered({ department: "All", status: "All", exceptionsOnly: true })}
          className="group rounded-3xl border border-slate-200/90 bg-white p-5 text-left shadow-sm transition hover:border-rose-300 hover:shadow"
        >
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500">Exceptions &amp; Alerts</p>
            {exceptionsCount > 0 && (
              <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">Attention</span>
            )}
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums text-slate-950">{exceptionsCount}</p>
          <p className="mt-3 text-xs text-slate-600">Returned/critical reports &amp; flagged assets</p>
          <p className="mt-1.5 text-xs font-semibold text-blue-800">Inspect exceptions →</p>
        </button>
      </section>

      {/* Unified Approvals Queue — Action Needed Today */}
      <section className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-blue-800">Action Needed</p>
            <h3 className="mt-1 text-lg font-semibold tracking-tight text-slate-950">
              Pending your decision
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Approve or return department reports, review leave requests, and clear service requests without switching screens.
            </p>
          </div>
          <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
            {totalActionsNeeded} waiting
          </span>
        </div>

        {totalActionsNeeded === 0 ? (
          <p className="mt-4 rounded-2xl border border-dashed border-emerald-200 bg-emerald-50/40 px-4 py-8 text-center text-sm font-medium text-emerald-900">
            All caught up. Nothing is waiting on your approval right now.
          </p>
        ) : (
          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            {/* Pending Department Reports */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">
                  Department Reports ({pendingReportsAll.length})
                </p>
                {pendingReportsAll.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onOpenReportsFiltered({ status: "Pending Chairman Review" })}
                    className="text-xs font-semibold text-blue-800 hover:underline"
                  >
                    See all →
                  </button>
                )}
              </div>
              {pendingReportsAll.length ? (
                <div className="space-y-2.5">
                  {pendingReportsAll.slice(0, 5).map((report) => (
                    <div
                      key={report.id}
                      className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-950">{report.department}</p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {report.submittedBy} · {report.date}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onReportOpen(report.id)}
                          className="shrink-0 text-xs font-semibold text-blue-800 hover:underline"
                        >
                          Open
                        </button>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busyId === report.id}
                          onClick={async () => {
                            setBusyId(report.id);
                            try {
                              await onApproveReport(report.id);
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => onReturnReport(report.id)}
                          className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                        >
                          Return
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="rounded-2xl border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
                  No reports waiting on your approval.
                </p>
              )}
            </div>

            {/* Pending Leave + Service Requests */}
            <div className="space-y-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">
                    Leave Requests ({pendingLeave.length})
                  </p>
                  <button type="button" onClick={() => onNavigate("Leave")} className="text-xs font-semibold text-blue-800 hover:underline">
                    Open Leave →
                  </button>
                </div>
                {pendingLeave.length ? (
                  pendingLeave.slice(0, 4).map((item) => {
                    const person = Array.isArray(item.staff) ? item.staff[0] : item.staff;
                    return (
                      <div key={item.id} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                        <p className="text-sm font-semibold text-slate-950">
                          {person?.full_name || "Staff"} · {titleCase(item.leave_type)}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {item.start_date} to {item.end_date}
                          {item.working_days ? ` · ${item.working_days} working days` : ""}
                        </p>
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busyId === `leave:${item.id}`}
                            onClick={() => void decideLeave(item.id, "approve")}
                            className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={busyId === `leave:${item.id}`}
                            onClick={() => void decideLeave(item.id, "refuse")}
                            className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                          >
                            Refuse
                          </button>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="rounded-2xl border border-dashed border-slate-200 px-4 py-5 text-center text-xs text-slate-500">
                    No leave requests waiting on you.
                  </p>
                )}
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">
                    Service Requests ({waitingRequests.length})
                  </p>
                  <button type="button" onClick={() => onNavigate("Requests")} className="text-xs font-semibold text-blue-800 hover:underline">
                    Open Requests →
                  </button>
                </div>
                {waitingRequests.length ? (
                  waitingRequests.slice(0, 4).map((req) => {
                    const who = Array.isArray(req.requester) ? req.requester[0] : req.requester;
                    return (
                      <button
                        key={req.id}
                        type="button"
                        onClick={() => onNavigate("Requests")}
                        className="flex w-full items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3 text-left transition hover:border-blue-300"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-950">{req.title}</p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {req.reference_code}
                            {who?.full_name ? ` · ${who.full_name}` : ""}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200">
                          {requestStatusLabel[req.status as RequestStatus] ?? req.status}
                        </span>
                      </button>
                    );
                  })
                ) : (
                  <p className="rounded-2xl border border-dashed border-slate-200 px-4 py-5 text-center text-xs text-slate-500">
                    No service requests waiting on you.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Department Accounts & KPIs */}
      <section className="grid gap-6 xl:grid-cols-5">
        <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6 xl:col-span-3">
          <div className="border-b border-slate-100 pb-4">
            <h3 className="text-base font-semibold text-slate-950">Department Accounts &amp; Filing</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Each desk inside {subsidiaryName || "your subsidiary"} banks with you. Figures come from submitted reports {RANGE_PHRASE[range]}.
            </p>
          </div>
          <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200">
            <table className="min-w-[540px] w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-bold">Department</th>
                  <th className="px-4 py-3 font-bold">Reports</th>
                  <th className="px-4 py-3 font-bold">Billed</th>
                  <th className="px-4 py-3 font-bold">Collected</th>
                  <th className="px-4 py-3 font-bold">Spend</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {accountRows.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => onOpenReportsFiltered({ department: row.name, status: "All" })}
                    className="cursor-pointer transition hover:bg-blue-50/40"
                  >
                    <td className="px-4 py-3 font-semibold text-slate-950">{row.name}</td>
                    <td className="px-4 py-3 tabular-nums text-slate-700">{row.count}</td>
                    <td className="px-4 py-3 tabular-nums text-slate-900">{formatNaira(row.billed)}</td>
                    <td className="px-4 py-3 tabular-nums text-emerald-700 font-medium">{formatNaira(row.collected)}</td>
                    <td className="px-4 py-3 tabular-nums text-amber-800 font-medium">{formatNaira(row.spend)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-6 xl:col-span-2">
          <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
              <h3 className="text-base font-semibold text-slate-950">Directorate KPIs</h3>
              <button type="button" onClick={() => onNavigate("Directorate KPIs")} className="text-xs font-semibold text-blue-800 hover:underline">
                Open KPIs →
              </button>
            </div>
            {kpis.length ? (
              <div className="mt-4 space-y-3.5">
                {kpis.slice(0, 4).map((kpi) => {
                  const target = Number(kpi.target_value || 0);
                  const actual = kpi.actual_value == null ? null : Number(kpi.actual_value);
                  const pct = actual != null && target > 0 ? Math.min(100, Math.round((actual / target) * 100)) : 0;
                  return (
                    <div key={kpi.id}>
                      <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-medium text-slate-800">{kpi.measure}</span>
                        <span className="shrink-0 font-semibold tabular-nums text-slate-700">
                          {actual == null ? "Not entered" : `${pct}%`}
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full ${pct >= 100 ? "bg-emerald-600" : "bg-blue-700"}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="mt-4 text-sm text-slate-500">No directorate KPIs set for this subsidiary yet.</p>
            )}
          </div>

          <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
              <h3 className="text-base font-semibold text-slate-950">Marketing Pipeline</h3>
              <button type="button" onClick={() => onNavigate("Marketing Pipeline")} className="text-xs font-semibold text-blue-800 hover:underline">
                View all ({leads.length}) →
              </button>
            </div>
            {leads.length ? (
              <div className="mt-3 space-y-2.5">
                {leads.slice(0, 3).map((lead) => (
                  <div key={lead.id} className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 px-3.5 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-950">{lead.client}</p>
                      <p className="truncate text-xs text-slate-500">{lead.proposal}</p>
                    </div>
                    <span className="shrink-0 text-xs font-semibold tabular-nums text-slate-900">
                      {formatNaira(lead.quotation)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-4 text-sm text-slate-500">No marketing leads assigned to this subsidiary yet.</p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

export function ExecutiveDirectorReportsWorkspace({
  subsidiaryName,
  submissions,
  approvalActions,
  departmentRows,
  selectedDepartment,
  selectedStatus,
  exceptionsOnly,
  onSelectedDepartmentChange,
  onSelectedStatusChange,
  onExceptionsOnlyChange,
  onReportOpen,
  onApproveReport,
  onReturnReport
}: {
  subsidiaryName?: string;
  submissions: ChairmanSubmission[];
  approvalActions: ChairmanApprovalAction[];
  departmentRows: DepartmentRow[];
  selectedDepartment: string;
  selectedStatus: "All" | "Pending Chairman Review" | "Approved" | "Returned";
  exceptionsOnly: boolean;
  onSelectedDepartmentChange: (value: string) => void;
  onSelectedStatusChange: (value: "All" | "Pending Chairman Review" | "Approved" | "Returned") => void;
  onExceptionsOnlyChange: (value: boolean) => void;
  onReportOpen: (id: string) => void;
  onApproveReport: (id: string) => Promise<void>;
  onReturnReport: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"register" | "departments" | "audit">("register");
  const [busyId, setBusyId] = useState<string | null>(null);

  const submittedAll = useMemo(() => submissions.filter((item) => item.status !== "Draft"), [submissions]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return submittedAll.filter((item) => {
      if (selectedDepartment !== "All" && item.department !== selectedDepartment) return false;
      if (selectedStatus !== "All" && item.status !== selectedStatus) return false;
      if (exceptionsOnly && item.priority === "Normal" && item.status !== "Returned") return false;
      if (!needle) return true;
      return [item.id, item.department, item.submittedBy, item.date, item.summary]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [submittedAll, selectedDepartment, selectedStatus, exceptionsOnly, query]);

  const filteredAudit = useMemo(() => {
    return approvalActions.filter((action) => {
      if (selectedDepartment !== "All" && action.department !== selectedDepartment) return false;
      return true;
    });
  }, [approvalActions, selectedDepartment]);

  const hasFilters = selectedDepartment !== "All" || selectedStatus !== "All" || exceptionsOnly || query.trim().length > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-blue-800">{subsidiaryName || "Subsidiary"}</p>
          <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-950">Department Reports</h2>
          <p className="mt-1 text-sm text-slate-600">
            Review, approve, or return daily reports across your subsidiary. Compliance and exceptions live here together.
          </p>
        </div>

        <div className="inline-flex self-start rounded-2xl border border-slate-200 bg-slate-50 p-1">
          {(
            [
              ["register", `Reports (${filtered.length})`],
              ["departments", "Compliance"],
              ["audit", `Audit Trail (${filteredAudit.length})`]
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
                view === id
                  ? "bg-white text-blue-900 shadow-sm ring-1 ring-slate-200/80"
                  : "text-slate-600 hover:text-slate-950"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="rounded-3xl border border-slate-200/90 bg-white p-4 shadow-sm">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <input
            className="form-control"
            placeholder="Search department, officer, code, date"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <select
            className="form-control"
            value={selectedDepartment}
            onChange={(event) => onSelectedDepartmentChange(event.target.value)}
            aria-label="Filter by department"
          >
            <option value="All">All departments</option>
            {departmentRows.map((dept) => (
              <option key={dept.id} value={dept.name}>
                {dept.name}
              </option>
            ))}
          </select>
          <select
            className="form-control"
            value={selectedStatus}
            onChange={(event) =>
              onSelectedStatusChange(
                event.target.value as "All" | "Pending Chairman Review" | "Approved" | "Returned"
              )
            }
            aria-label="Filter by status"
          >
            <option value="All">All statuses</option>
            <option value="Pending Chairman Review">Waiting on you</option>
            <option value="Approved">Approved</option>
            <option value="Returned">Returned</option>
          </select>
          <button
            type="button"
            onClick={() => onExceptionsOnlyChange(!exceptionsOnly)}
            className={
              exceptionsOnly
                ? "rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-sm font-semibold text-rose-800"
                : "rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            }
          >
            {exceptionsOnly ? "Showing exceptions only" : "Exceptions only"}
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <p className="font-semibold text-slate-700">
            Showing {filtered.length} of {submittedAll.length} submitted reports
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                onSelectedDepartmentChange("All");
                onSelectedStatusChange("All");
                onExceptionsOnlyChange(false);
              }}
              className="font-semibold text-blue-800 hover:underline"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {view === "register" && (
        <section className="rounded-3xl border border-slate-200/90 bg-white p-4 shadow-sm sm:p-5">
          {filtered.length ? (
            <>
              <div className="space-y-3 lg:hidden">
                {filtered.map((item) => (
                  <div key={item.id} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <button type="button" onClick={() => onReportOpen(item.id)} className="min-w-0 text-left">
                        <p className="truncate font-semibold text-slate-950">{item.department}</p>
                        <p className="mt-1 text-xs text-slate-500">
                          {item.date} · {item.submittedBy}
                        </p>
                      </button>
                      <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusTone(item.status)}`}>
                        {statusLabel(item.status)}
                      </span>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onReportOpen(item.id)}
                        className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-800"
                      >
                        Open
                      </button>
                      {item.status === "Pending Chairman Review" && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={async () => {
                              setBusyId(item.id);
                              try {
                                await onApproveReport(item.id);
                              } finally {
                                setBusyId(null);
                              }
                            }}
                            className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => onReturnReport(item.id)}
                            className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700"
                          >
                            Return
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 lg:block">
                <table className="min-w-[860px] w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-bold">Department</th>
                      <th className="px-4 py-3 font-bold">Submitted By</th>
                      <th className="px-4 py-3 font-bold">Date</th>
                      <th className="px-4 py-3 font-bold">Billed / Spend</th>
                      <th className="px-4 py-3 font-bold">Status</th>
                      <th className="px-4 py-3 font-bold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filtered.map((item) => (
                      <tr
                        key={item.id}
                        onClick={() => onReportOpen(item.id)}
                        className="cursor-pointer transition hover:bg-blue-50/35"
                      >
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-slate-950">{item.department}</p>
                          <p className="mt-0.5 text-xs text-slate-500">{item.id}</p>
                        </td>
                        <td className="px-4 py-3.5 text-slate-700">{item.submittedBy}</td>
                        <td className="px-4 py-3.5 whitespace-nowrap tabular-nums text-slate-600">{item.date}</td>
                        <td className="px-4 py-3.5 whitespace-nowrap tabular-nums">
                          {item.financeReport ? (
                            <span className="font-semibold text-slate-900">Spend {formatNaira(item.expenses)}</span>
                          ) : item.revenue > 0 ? (
                            <span className="font-semibold text-slate-900">{formatNaira(item.revenue)}</span>
                          ) : item.expenses > 0 ? (
                            <span className="text-slate-700">Spend {formatNaira(item.expenses)}</span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusTone(item.status)}`}>
                            {statusLabel(item.status)}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => onReportOpen(item.id)}
                              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-50"
                            >
                              Open
                            </button>
                            {item.status === "Pending Chairman Review" && (
                              <>
                                <button
                                  type="button"
                                  disabled={busyId === item.id}
                                  onClick={async () => {
                                    setBusyId(item.id);
                                    try {
                                      await onApproveReport(item.id);
                                    } finally {
                                      setBusyId(null);
                                    }
                                  }}
                                  className="rounded-xl bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onReturnReport(item.id)}
                                  className="rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                                >
                                  Return
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <p className="rounded-2xl border border-dashed border-slate-200 px-4 py-12 text-center text-sm text-slate-500">
              No reports match the current filters.
            </p>
          )}
        </section>
      )}

      {view === "departments" && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {departmentRows.map((dept) => {
            const matches = submittedAll.filter((sub) => sub.department === dept.name);
            const latest = matches[0];
            const waiting = matches.filter((sub) => sub.status === "Pending Chairman Review").length;
            return (
              <button
                key={dept.id}
                type="button"
                onClick={() => {
                  onSelectedDepartmentChange(dept.name);
                  setView("register");
                }}
                className="rounded-3xl border border-slate-200/90 bg-white p-5 text-left shadow-sm transition hover:border-blue-300 hover:shadow"
              >
                <p className="text-sm font-semibold text-slate-950">{dept.name}</p>
                <p className="mt-2 text-3xl font-semibold tabular-nums text-blue-800">{matches.length}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {matches.length === 1 ? "report on file" : "reports on file"}
                  {waiting > 0 ? ` · ${waiting} waiting on you` : ""}
                </p>
                <div className="mt-4">
                  {latest ? (
                    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusTone(latest.status)}`}>
                      {statusLabel(latest.status)}
                    </span>
                  ) : (
                    <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-500">
                      No report yet
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {view === "audit" && (
        <section className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm">
          {filteredAudit.length ? (
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="min-w-[680px] w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-bold">Department</th>
                    <th className="px-4 py-3 font-bold">Decision</th>
                    <th className="px-4 py-3 font-bold">Officer</th>
                    <th className="px-4 py-3 font-bold">Comment</th>
                    <th className="px-4 py-3 font-bold">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAudit.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 font-medium text-slate-900">{row.department}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusTone(row.action)}`}>
                          {statusLabel(row.action)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{row.actor}</td>
                      <td className="px-4 py-3 text-slate-600">{row.comment}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-500">
                        {new Date(row.createdAt).toLocaleString("en-GB")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="rounded-2xl border border-dashed border-slate-200 px-4 py-10 text-center text-sm text-slate-500">
              No decisions recorded for this scope yet.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
