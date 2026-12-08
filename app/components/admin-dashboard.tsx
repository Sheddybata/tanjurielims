"use client";

import { useEffect, useMemo, useState } from "react";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import { ListLoader } from "@/app/components/list-loader";
import { downloadStaffSheet } from "@/lib/ims/staff-sheet";
import { requestStatusLabel, type RequestStatus } from "@/lib/ims/service";

type StaffPerson = {
  id: string;
  full_name: string;
  staff_number: string;
  job_title: string;
  start_date: string;
  status: string;
  updated_at?: string;
  departments?: { name?: string; subsidiaries?: { name?: string } | Array<{ name?: string }> | null } | null;
};

type LeaveRequest = {
  id: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  working_days?: number;
  status: string;
  staff?: { full_name?: string; staff_number?: string } | Array<{ full_name?: string; staff_number?: string }> | null;
};

type LetterRow = {
  id: string;
  letter_type: string;
  reference_number: string;
  issued_at: string;
  storage_path?: string | null;
  staff?: { full_name?: string; staff_number?: string } | Array<{ full_name?: string; staff_number?: string }> | null;
};

type KpiBrief = {
  id: string;
  measure: string;
  target_value: number;
  unit: string;
  period_start: string;
  period_end: string;
  actual_value: number | null;
  subsidiaries?: { name?: string } | Array<{ name?: string }> | null;
  departments?: { name?: string } | Array<{ name?: string }> | null;
};

type ApplicationRow = {
  id: string;
  full_name?: string;
  job_title?: string;
  status?: string;
  created_at?: string;
};

type ServiceReq = {
  id: string;
  reference_code: string;
  title: string;
  status: string;
  requester?: { full_name?: string } | Array<{ full_name?: string }> | null;
};

type ReportRow = {
  id: string;
  department: string;
  subsidiary?: string;
  date: string;
  status: string;
  submittedBy: string;
};

type TimeRange = "today" | "week" | "month" | "all";

type AdminTargetPage =
  | "Staff Register"
  | "Staff Applications"
  | "Leave"
  | "Letters"
  | "Directorate KPIs"
  | "HQ Attendance"
  | "Requests"
  | "Directory"
  | "Users";

const leftService = new Set(["resigned", "retired", "dismissed"]);
const issueLetters = new Set(["query", "warning", "suspension"]);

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

function greetingName(fullName?: string) {
  const parts = String(fullName || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "Director";
  const firstClean = parts[0].replace(/[.,]+$/g, "").toLowerCase();
  if (HONORIFICS.has(firstClean) && parts[1]) {
    return `${parts[0].replace(/,+$/, "")} ${parts[1].replace(/,+$/, "")}`;
  }
  return parts[0].replace(/,+$/, "");
}

function lagosGreeting(name?: string) {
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

function inRange(dateValue: string | null | undefined, range: TimeRange, today: string) {
  if (range === "all") return true;
  const iso = String(dateValue ?? "").slice(0, 10);
  if (!iso) return false;
  if (range === "today") return iso === today;
  if (range === "week") return iso >= daysAgoIso(today, 6) && iso <= today;
  if (range === "month") return iso.slice(0, 7) === today.slice(0, 7);
  return true;
}

function titleCase(value: string) {
  return String(value || "").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function shortSubsidiary(name: string) {
  return name.replace(/^Tanjuriel\s+/i, "");
}

function subsidiaryName(department?: StaffPerson["departments"]) {
  const nested = Array.isArray(department?.subsidiaries) ? department?.subsidiaries[0] : department?.subsidiaries;
  return nested?.name || "Unassigned";
}

function one<T>(value: T | T[] | null | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

async function authHeaders() {
  const { data } = await getSupabaseBrowser().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("You must be signed in.");
  return { Authorization: `Bearer ${token}` };
}

const RANGE_OPTIONS: Array<{ id: TimeRange; label: string }> = [
  { id: "today", label: "Today" },
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
  { id: "all", label: "All time" }
];

const RANGE_PHRASE: Record<TimeRange, string> = {
  today: "today",
  week: "in the last 7 days",
  month: "this month",
  all: "across all time"
};

export function AdminDashboard({
  name,
  reports,
  onOpen
}: {
  name?: string;
  reports: ReportRow[];
  onOpen: (page: AdminTargetPage) => void;
}) {
  const todayIso = useMemo(() => lagosTodayIso(), []);
  const [range, setRange] = useState<TimeRange>("month");
  const [staff, setStaff] = useState<StaffPerson[]>([]);
  const [leave, setLeave] = useState<LeaveRequest[]>([]);
  const [letters, setLetters] = useState<LetterRow[]>([]);
  const [kpis, setKpis] = useState<KpiBrief[]>([]);
  const [applications, setApplications] = useState<ApplicationRow[]>([]);
  const [waitingRequests, setWaitingRequests] = useState<ServiceReq[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [busyLeaveId, setBusyLeaveId] = useState<string | null>(null);

  async function loadAll() {
    const headers = await authHeaders();
    const [staffRes, leaveRes, letterRes, kpiRes, appRes, reqRes] = await Promise.all([
      fetch("/api/staff", { headers }),
      fetch("/api/leave", { headers }),
      fetch("/api/letters", { headers }),
      fetch("/api/kpis", { headers }),
      fetch("/api/apply/review", { headers }),
      fetch("/api/service/requests?scope=waiting", { headers })
    ]);
    const [staffPayload, leavePayload, letterPayload, kpiPayload, appPayload, reqPayload] = await Promise.all([
      staffRes.json().catch(() => ({})),
      leaveRes.json().catch(() => ({})),
      letterRes.json().catch(() => ({})),
      kpiRes.json().catch(() => ({})),
      appRes.json().catch(() => ({})),
      reqRes.json().catch(() => ({}))
    ]);
    if (!staffRes.ok) throw new Error(staffPayload.error || "Failed to load staff");
    if (!leaveRes.ok) throw new Error(leavePayload.error || "Failed to load leave");
    if (!letterRes.ok) throw new Error(letterPayload.error || "Failed to load letters");
    setStaff(staffPayload.staff ?? []);
    setLeave(leavePayload.requests ?? []);
    setLetters(letterPayload.letters ?? []);
    if (kpiRes.ok) setKpis(kpiPayload.kpis ?? []);
    if (appRes.ok) setApplications(appPayload.applications ?? []);
    if (reqRes.ok) setWaitingRequests(reqPayload.requests ?? []);
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    loadAll()
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load dashboard");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const activeStaff = useMemo(() => staff.filter((person) => !leftService.has(person.status)), [staff]);
  const starters = useMemo(
    () => activeStaff.filter((person) => inRange(person.start_date, range, todayIso)),
    [activeStaff, range, todayIso]
  );
  const exits = useMemo(
    () => staff.filter((person) => leftService.has(person.status) && inRange(person.updated_at, range, todayIso)),
    [staff, range, todayIso]
  );
  const onLeaveToday = useMemo(
    () => leave.filter((r) => r.status === "approved" && r.start_date <= todayIso && r.end_date >= todayIso),
    [leave, todayIso]
  );
  const hisLeaveApprovals = useMemo(
    () => leave.filter((r) => r.status === "pending_director_of_administration"),
    [leave]
  );
  const pendingApplications = useMemo(
    () => applications.filter((app) => !["approved", "rejected"].includes(String(app.status || "").toLowerCase())),
    [applications]
  );
  const unfiledLetters = useMemo(() => letters.filter((letter) => !letter.storage_path), [letters]);
  const suspended = useMemo(() => activeStaff.filter((person) => person.status === "suspended"), [activeStaff]);
  const issueLetterRows = useMemo(
    () => letters.filter((letter) => issueLetters.has(letter.letter_type) && inRange(letter.issued_at, range, todayIso)),
    [letters, range, todayIso]
  );

  const staffBySubsidiary = useMemo(() => {
    const counts = new Map<string, number>();
    for (const person of activeStaff) {
      const sub = subsidiaryName(person.departments);
      counts.set(sub, (counts.get(sub) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([subsidiary, count]) => ({ subsidiary, count }))
      .sort((a, b) => b.count - a.count || a.subsidiary.localeCompare(b.subsidiary));
  }, [activeStaff]);
  const staffMax = useMemo(() => Math.max(1, ...staffBySubsidiary.map((r) => r.count)), [staffBySubsidiary]);

  const scopedReports = useMemo(
    () => reports.filter((r) => r.status !== "Draft" && inRange(r.date, range, todayIso)),
    [reports, range, todayIso]
  );
  const reportBySub = useMemo(() => {
    const names = Array.from(new Set(scopedReports.map((r) => r.subsidiary || r.department))).sort((a, b) =>
      a.localeCompare(b)
    );
    return names.map((sub) => {
      const rows = scopedReports.filter((r) => (r.subsidiary || r.department) === sub);
      const approved = rows.filter((r) => r.status === "Approved").length;
      const pending = rows.filter((r) => r.status === "Pending Chairman Review").length;
      const returned = rows.filter((r) => r.status === "Returned").length;
      return { name: sub, total: rows.length, approved, pending, returned };
    });
  }, [scopedReports]);

  const currentKpis = useMemo(
    () => kpis.filter((kpi) => kpi.period_start <= todayIso && kpi.period_end >= todayIso),
    [kpis, todayIso]
  );
  const kpiEntered = useMemo(() => currentKpis.filter((kpi) => kpi.actual_value != null).length, [currentKpis]);

  const actionTotal = hisLeaveApprovals.length + pendingApplications.length + waitingRequests.length + unfiledLetters.length;

  async function exportStaffList() {
    setExporting(true);
    setError("");
    try {
      await downloadStaffSheet(activeStaff);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not prepare the staff list");
    } finally {
      setExporting(false);
    }
  }

  async function decideLeave(requestId: string, decision: "approve" | "refuse") {
    setBusyLeaveId(requestId);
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
      setNotice(decision === "approve" ? "Leave approved." : "Leave refused.");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update leave");
    } finally {
      setBusyLeaveId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Command Centre Header */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-blue-950 via-blue-800 to-sky-600" />
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-800">{lagosDateLabel()}</p>
            <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-950 sm:text-[26px]">
              {lagosGreeting(name)}
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
              Live administration command centre covering{" "}
              <span className="font-semibold text-slate-900">{activeStaff.length} serving staff</span> across{" "}
              <span className="font-semibold text-slate-900">{staffBySubsidiary.length} subsidiaries</span>. Showing activity{" "}
              <span className="font-semibold text-slate-900">{RANGE_PHRASE[range]}</span>.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <div
              role="group"
              aria-label="Time range"
              className="inline-flex rounded-2xl border border-slate-200 bg-slate-50 p-1"
            >
              {RANGE_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setRange(option.id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition sm:px-3.5 sm:text-sm ${
                    range === option.id
                      ? "bg-white text-blue-900 shadow-sm ring-1 ring-slate-200/80"
                      : "text-slate-600 hover:text-slate-950"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="primary-button whitespace-nowrap"
              disabled={exporting || !activeStaff.length}
              onClick={() => void exportStaffList()}
            >
              {exporting ? "Preparing PDF…" : "Export staff list"}
            </button>
          </div>
        </div>
      </section>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {notice && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}

      {loading ? (
        <ListLoader label="Loading administration dashboard…" variant="cards" />
      ) : (
        <>
          {/* 4 Interactive KPIs */}
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <button
              type="button"
              onClick={() => onOpen("Staff Register")}
              className="group rounded-3xl border border-slate-200/90 bg-white p-5 text-left shadow-sm transition hover:border-blue-300 hover:shadow"
            >
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500">Serving Workforce</p>
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-800">Live</span>
              </div>
              <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums text-slate-950">{activeStaff.length}</p>
              <p className="mt-3 text-xs text-slate-600">
                +{starters.length} joined · {exits.length} exited · {onLeaveToday.length} on leave today
              </p>
              <p className="mt-1.5 text-xs font-semibold text-blue-800">Open Staff Register →</p>
            </button>

            <button
              type="button"
              onClick={() => onOpen(hisLeaveApprovals.length ? "Leave" : pendingApplications.length ? "Staff Applications" : "Letters")}
              className="group rounded-3xl border border-slate-200/90 bg-white p-5 text-left shadow-sm transition hover:border-amber-300 hover:shadow"
            >
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500">Awaiting Your Action</p>
                <span className={`h-2.5 w-2.5 rounded-full ${actionTotal > 0 ? "bg-amber-500" : "bg-emerald-500"}`} />
              </div>
              <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums text-slate-950">{actionTotal}</p>
              <p className="mt-3 text-xs text-slate-600">
                {hisLeaveApprovals.length} leave · {pendingApplications.length} apps · {unfiledLetters.length} unfiled letters
              </p>
              <p className="mt-1.5 text-xs font-semibold text-blue-800">Review items →</p>
            </button>

            <button
              type="button"
              onClick={() => onOpen("HQ Attendance")}
              className="group rounded-3xl border border-slate-200/90 bg-white p-5 text-left shadow-sm transition hover:border-blue-300 hover:shadow"
            >
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500">HQ Attendance</p>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">K40 Pro</span>
              </div>
              <p className="mt-3 text-xl font-semibold tracking-tight text-slate-950">Live Biometric Register</p>
              <p className="mt-2.5 text-xs text-slate-600">
                Inspect sign-in, sign-out, and late arrivals from the HQ clock.
              </p>
              <p className="mt-2 text-xs font-semibold text-blue-800">Open HQ Attendance →</p>
            </button>

            <button
              type="button"
              onClick={() => onOpen("Directorate KPIs")}
              className="group rounded-3xl border border-slate-200/90 bg-white p-5 text-left shadow-sm transition hover:border-blue-300 hover:shadow"
            >
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500">Directorate KPIs</p>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-slate-700">
                  {currentKpis.length} active
                </span>
              </div>
              <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums text-slate-950">
                {kpiEntered}
                <span className="text-lg font-medium text-slate-400"> / {currentKpis.length}</span>
              </p>
              <p className="mt-3 text-xs text-slate-600">
                {currentKpis.length ? "Results entered on active targets" : "Set new directorate targets"}
              </p>
              <p className="mt-1.5 text-xs font-semibold text-blue-800">Manage KPIs →</p>
            </button>
          </section>

          {/* Administration Action Queue */}
          <section className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-blue-800">Admin Queue</p>
                <h3 className="mt-1 text-lg font-semibold tracking-tight text-slate-950">Items needing your office</h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Final leave approvals, incoming staff applications, unfiled letter copies, and service requests.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => onOpen("Staff Applications")} className="secondary-button !py-1.5 text-xs">
                  Applications ({pendingApplications.length})
                </button>
                <button type="button" onClick={() => onOpen("Letters")} className="secondary-button !py-1.5 text-xs">
                  Letters ({unfiledLetters.length} unfiled)
                </button>
                <button type="button" onClick={() => onOpen("Users")} className="secondary-button !py-1.5 text-xs">
                  Users
                </button>
              </div>
            </div>

            <div className="mt-5 grid gap-5 lg:grid-cols-2">
              {/* Final Leave Approvals */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">
                    Leave for Final Approval ({hisLeaveApprovals.length})
                  </p>
                  <button type="button" onClick={() => onOpen("Leave")} className="text-xs font-semibold text-blue-800 hover:underline">
                    Open Leave →
                  </button>
                </div>
                {hisLeaveApprovals.length ? (
                  hisLeaveApprovals.slice(0, 5).map((req) => {
                    const person = one(req.staff);
                    return (
                      <div key={req.id} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                        <p className="text-sm font-semibold text-slate-950">
                          {person?.full_name || "Staff"} · {titleCase(req.leave_type)}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {req.start_date} to {req.end_date}
                          {req.working_days ? ` · ${req.working_days} working days` : ""}
                        </p>
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busyLeaveId === req.id}
                            onClick={() => void decideLeave(req.id, "approve")}
                            className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={busyLeaveId === req.id}
                            onClick={() => void decideLeave(req.id, "refuse")}
                            className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                          >
                            Refuse
                          </button>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="rounded-2xl border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
                    No leave requests waiting for final approval.
                  </p>
                )}
              </div>

              {/* Staff Applications + Waiting Service Requests */}
              <div className="space-y-4">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">
                      Pending Staff Applications ({pendingApplications.length})
                    </p>
                    <button type="button" onClick={() => onOpen("Staff Applications")} className="text-xs font-semibold text-blue-800 hover:underline">
                      Review →
                    </button>
                  </div>
                  {pendingApplications.length ? (
                    pendingApplications.slice(0, 3).map((app) => (
                      <button
                        key={app.id}
                        type="button"
                        onClick={() => onOpen("Staff Applications")}
                        className="flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-left hover:border-blue-300"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-950">{app.full_name || "Applicant"}</p>
                          <p className="truncate text-xs text-slate-500">{app.job_title || "Role pending"}</p>
                        </div>
                        <span className="shrink-0 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                          {titleCase(app.status || "Pending")}
                        </span>
                      </button>
                    ))
                  ) : (
                    <p className="rounded-2xl border border-dashed border-slate-200 px-4 py-5 text-center text-xs text-slate-500">
                      No staff applications waiting for verification.
                    </p>
                  )}
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">
                      Service Requests Waiting ({waitingRequests.length})
                    </p>
                    <button type="button" onClick={() => onOpen("Requests")} className="text-xs font-semibold text-blue-800 hover:underline">
                      Open Requests →
                    </button>
                  </div>
                  {waitingRequests.length ? (
                    waitingRequests.slice(0, 3).map((req) => {
                      const who = one(req.requester);
                      return (
                        <button
                          key={req.id}
                          type="button"
                          onClick={() => onOpen("Requests")}
                          className="flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-left hover:border-blue-300"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-950">{req.title}</p>
                            <p className="truncate text-xs text-slate-500">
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
                      No service requests waiting on your office.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Visual Insights: Workforce + Subsidiary Reporting */}
          <section className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-950">Workforce by Subsidiary</h3>
                  <p className="mt-0.5 text-xs text-slate-500">Active serving staff across the corporation.</p>
                </div>
                <button type="button" onClick={() => onOpen("Staff Register")} className="text-xs font-semibold text-blue-800 hover:underline">
                  Staff Register →
                </button>
              </div>
              <div className="mt-4 space-y-3">
                {staffBySubsidiary.map((row) => {
                  const share = activeStaff.length ? Math.round((row.count / activeStaff.length) * 100) : 0;
                  return (
                    <div key={row.subsidiary}>
                      <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                        <span className="truncate font-medium text-slate-700">{shortSubsidiary(row.subsidiary)}</span>
                        <span className="shrink-0 text-xs font-semibold tabular-nums text-slate-900">
                          {row.count} <span className="font-normal text-slate-400">({share}%)</span>
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-blue-700" style={{ width: `${(row.count / staffMax) * 100}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
              <div className="border-b border-slate-100 pb-4">
                <h3 className="text-base font-semibold text-slate-950">Subsidiary Reporting Pulse</h3>
                <p className="mt-0.5 text-xs text-slate-500">Submitted reports {RANGE_PHRASE[range]} by subsidiary.</p>
              </div>
              {reportBySub.length ? (
                <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200">
                  <table className="min-w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-3 font-bold">Subsidiary</th>
                        <th className="px-4 py-3 font-bold">Filed</th>
                        <th className="px-4 py-3 font-bold">Approved</th>
                        <th className="px-4 py-3 font-bold">Pending</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {reportBySub.map((row) => (
                        <tr key={row.name}>
                          <td className="px-4 py-3 font-medium text-slate-950">{shortSubsidiary(row.name)}</td>
                          <td className="px-4 py-3 tabular-nums text-slate-700">{row.total}</td>
                          <td className="px-4 py-3 tabular-nums text-emerald-700 font-semibold">{row.approved}</td>
                          <td className="px-4 py-3 tabular-nums text-amber-800 font-semibold">{row.pending}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="mt-4 rounded-2xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500">
                  No submitted reports {RANGE_PHRASE[range]}.
                </p>
              )}
            </div>
          </section>

          {/* People Movement & Active KPIs */}
          <section className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6 space-y-4">
              <div className="border-b border-slate-100 pb-3.5">
                <h3 className="text-base font-semibold text-slate-950">People Movement &amp; Issues</h3>
                <p className="mt-0.5 text-xs text-slate-500">Starters, exits, staff on leave today, and disciplinary notices.</p>
              </div>
              <CompactList
                title={`New starters (${starters.length})`}
                rows={starters.slice(0, 6).map((p) => `${p.full_name} · ${p.job_title}`)}
                empty={`No new starters ${RANGE_PHRASE[range]}.`}
              />
              <CompactList
                title={`On approved leave today (${onLeaveToday.length})`}
                rows={onLeaveToday.map((r) => `${one(r.staff)?.full_name ?? "Staff"} · ${titleCase(r.leave_type)} until ${r.end_date}`)}
                empty="No one is on approved leave today."
              />
              <CompactList
                title={`Suspended & disciplinary letters (${suspended.length + issueLetterRows.length})`}
                rows={[
                  ...suspended.map((p) => `${p.full_name} · Suspended · ${shortSubsidiary(subsidiaryName(p.departments))}`),
                  ...issueLetterRows.map((l) => `${one(l.staff)?.full_name ?? "Staff"} · ${titleCase(l.letter_type)} · ${l.reference_number}`)
                ]}
                empty="No suspended staff or disciplinary letters in this window."
              />
            </div>

            <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
                <div>
                  <h3 className="text-base font-semibold text-slate-950">Active Directorate KPIs</h3>
                  <p className="mt-0.5 text-xs text-slate-500">Progress against targets currently in force.</p>
                </div>
                <button type="button" onClick={() => onOpen("Directorate KPIs")} className="text-xs font-semibold text-blue-800 hover:underline">
                  Manage →
                </button>
              </div>
              {currentKpis.length ? (
                <div className="mt-4 space-y-4">
                  {currentKpis.slice(0, 5).map((kpi) => {
                    const sub = one(kpi.subsidiaries)?.name ?? "Subsidiary";
                    const dept = one(kpi.departments)?.name;
                    const target = Number(kpi.target_value || 0);
                    const actual = kpi.actual_value == null ? null : Number(kpi.actual_value);
                    const pct = actual != null && target > 0 ? Math.min(100, Math.round((actual / target) * 100)) : 0;
                    return (
                      <div key={kpi.id}>
                        <div className="mb-1 flex items-center justify-between gap-3 text-xs">
                          <span className="truncate font-semibold text-slate-900">
                            {kpi.measure} · <span className="font-normal text-slate-500">{shortSubsidiary(sub)}{dept ? ` (${dept})` : ""}</span>
                          </span>
                          <span className="shrink-0 font-semibold tabular-nums text-slate-700">
                            {actual == null ? "Pending" : `${pct}%`}
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${pct >= 100 ? "bg-emerald-600" : actual == null ? "bg-slate-200" : "bg-blue-700"}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-4 rounded-2xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500">
                  No directorate targets are active today. Open Directorate KPIs to set one.
                </p>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function CompactList({ title, rows, empty }: { title: string; rows: string[]; empty: string }) {
  return (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500">{title}</p>
      {rows.length ? (
        <ul className="mt-2 space-y-1.5 text-sm text-slate-700">
          {rows.map((row) => (
            <li key={row} className="rounded-xl bg-slate-50 px-3 py-2">
              {row}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1.5 text-xs text-slate-500">{empty}</p>
      )}
    </div>
  );
}
