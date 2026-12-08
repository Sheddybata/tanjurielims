"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import type { DepartmentRow } from "@/lib/ims/data";
import { groupBySubsidiary } from "@/app/components/org-select";
import { financeReportTotals, formatMoney, type FinanceReportForm } from "@/lib/ims/finance-report";
import type { RoadMonitoringForm } from "@/lib/ims/road-monitoring";
import { requestStatusLabel, type RequestStatus } from "@/lib/ims/service";

export type ChairmanTimeRange = "today" | "week" | "month" | "all";

export type ChairmanSubmission = {
  id: string;
  dbId?: string;
  department: string;
  departmentId?: string;
  subsidiary?: string;
  submittedBy: string;
  date: string;
  status: "Draft" | "Pending Chairman Review" | "Approved" | "Returned";
  priority: "Normal" | "Attention" | "Critical";
  revenue: number;
  cashIn: number;
  expenses: number;
  activeOperations: number;
  assetsFlagged: number;
  summary: string;
  departmentUpdate?: string;
  financeReport?: FinanceReportForm | null;
  roadMonitoring?: RoadMonitoringForm | null;
};

export type ChairmanApprovalAction = {
  id: string;
  reportId: string;
  department: string;
  subsidiary?: string;
  action: "Pending Chairman Review" | "Approved" | "Returned";
  actor: string;
  comment: string;
  createdAt: string;
};

export type ChairmanLead = {
  id: string;
  client: string;
  proposal: string;
  quotation: number;
  assignedDepartment: string;
  status: "New" | "Quoted" | "Assigned" | "Follow-up";
  visitDate: string;
};

export type ChairmanSummaryBrief = {
  generatedAt: string;
  dateLabel: string;
  departmentsReporting: number;
  departmentsTotal: number;
  pendingApprovals: number;
  totalRevenue: number;
  totalCash: number;
  totalExpenses: number;
  alerts: number;
};

type OverviewPayload = {
  staffTotal: number;
  staffBySubsidiary: Array<{ subsidiary: string; count: number }>;
  cashEntries: Array<{
    id: string;
    entry_date: string;
    opening_balance: number;
    cash_in: number;
    cash_out: number;
    closing_balance: number;
    source?: string | null;
    purpose?: string | null;
  }>;
  suiteCheckins: Array<{
    id: string;
    check_in_date: string;
    amount_paid: number;
    suite_name: string;
    guest_name: string;
  }>;
  openRequestsCount: number;
  recentRequests: Array<{
    id: string;
    referenceCode: string;
    title: string;
    status: string;
    createdAt: string;
    subsidiary: string;
    department: string;
    requester: string;
  }>;
  announcements: Array<{
    id: string;
    title: string;
    body: string;
    audience: string;
    is_pinned: boolean;
    created_at: string;
  }>;
  pendingLeaveCount: number;
};

type ChairmanTargetPage =
  | "Department Reports"
  | "Directory"
  | "Requests"
  | "Announcements"
  | "Cash Book"
  | "Check-ins"
  | "Jalingo Road Construction"
  | "HQ Attendance"
  | "Leave";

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

function lagosGreeting() {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Africa/Lagos",
      hour: "2-digit",
      hour12: false
    }).format(new Date())
  );
  if (hour < 12) return "Good morning, Chairman";
  if (hour < 17) return "Good afternoon, Chairman";
  return "Good evening, Chairman";
}

function daysAgoIso(baseIso: string, days: number) {
  const [y, m, d] = baseIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() - days);
  return dt.toISOString().slice(0, 10);
}

function inTimeRange(dateValue: string | null | undefined, range: ChairmanTimeRange, today: string) {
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

function shortSubsidiary(name: string) {
  return name.replace(/^Tanjuriel\s+/i, "");
}

function statusLabel(status: ChairmanSubmission["status"]) {
  if (status === "Pending Chairman Review") return "Pending Executive Director";
  return status;
}

function statusTone(status: ChairmanSubmission["status"]) {
  if (status === "Approved") return "bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200";
  if (status === "Pending Chairman Review") return "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200";
  if (status === "Returned") return "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200";
  return "bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200";
}

function placeText(department: string, subsidiary?: string) {
  if (!subsidiary) return department;
  return `${shortSubsidiary(subsidiary)} · ${department}`;
}

const RANGE_OPTIONS: Array<{ id: ChairmanTimeRange; label: string }> = [
  { id: "today", label: "Today" },
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
  { id: "all", label: "All time" }
];

const RANGE_CAPTION: Record<ChairmanTimeRange, string> = {
  today: "Today",
  week: "Last 7 days",
  month: "This month",
  all: "All time"
};

const RANGE_PHRASE: Record<ChairmanTimeRange, string> = {
  today: "today",
  week: "in the last 7 days",
  month: "this month",
  all: "across all time"
};

export function ChairmanExecutiveDashboard({
  submissions,
  leads,
  approvalActions,
  departmentRows,
  summaryData,
  onGenerateSummary,
  onPreviewSummary,
  onReportOpen,
  onNavigate,
  onOpenReportsFiltered
}: {
  submissions: ChairmanSubmission[];
  leads: ChairmanLead[];
  approvalActions: ChairmanApprovalAction[];
  departmentRows: DepartmentRow[];
  summaryData: ChairmanSummaryBrief | null;
  onGenerateSummary: (filtered?: ChairmanSubmission[]) => void;
  onPreviewSummary: () => void;
  onReportOpen: (id: string) => void;
  onNavigate: (page: ChairmanTargetPage) => void;
  onOpenReportsFiltered: (filter: { subsidiary?: string; department?: string; status?: "All" | "Pending Chairman Review" | "Approved" | "Returned" }) => void;
}) {
  const today = useMemo(() => lagosTodayIso(), []);
  const [range, setRange] = useState<ChairmanTimeRange>("all");
  const [rangeTouched, setRangeTouched] = useState(false);
  const [detailTab, setDetailTab] = useState<"health" | "audit" | "pipeline">("health");
  const [overview, setOverview] = useState<OverviewPayload | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const summaryRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      setOverviewLoading(true);
      try {
        const headers = await authHeaders();
        const res = await fetch("/api/chairman/overview", { headers });
        const payload = await res.json();
        if (active && res.ok) setOverview(payload);
      } catch {
        // Keep dashboard resilient if overview request fails
      } finally {
        if (active) setOverviewLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Automatically pick "This month" if there are filings this month and the Chairman has not picked another range yet
  useEffect(() => {
    if (rangeTouched) return;
    const filedThisMonth = submissions.some((s) => s.status !== "Draft" && inTimeRange(s.date, "month", today));
    setRange(filedThisMonth ? "month" : "all");
  }, [submissions, today, rangeTouched]);

  useEffect(() => {
    if (!summaryData) return;
    summaryRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [summaryData]);

  const filedAll = useMemo(() => submissions.filter((item) => item.status !== "Draft"), [submissions]);
  const filed = useMemo(
    () => filedAll.filter((item) => inTimeRange(item.date, range, today)),
    [filedAll, range, today]
  );

  const pending = useMemo(() => filed.filter((item) => item.status === "Pending Chairman Review"), [filed]);
  const approved = useMemo(() => filed.filter((item) => item.status === "Approved"), [filed]);
  const returned = useMemo(() => filed.filter((item) => item.status === "Returned"), [filed]);

  const deptTotal = departmentRows.length || 1;
  const reportingDeptCount = useMemo(() => {
    const keys = new Set<string>();
    for (const item of filed) {
      keys.add(item.departmentId || `${item.subsidiary || ""}:${item.department}`);
    }
    return keys.size;
  }, [filed]);
  const reportingPct = Math.min(100, Math.round((reportingDeptCount / deptTotal) * 100));

  const totalRevenue = useMemo(() => filed.reduce((sum, item) => sum + (item.revenue || 0), 0), [filed]);
  const totalCash = useMemo(() => filed.reduce((sum, item) => sum + (item.cashIn || 0), 0), [filed]);
  const totalExpenses = useMemo(() => filed.reduce((sum, item) => sum + (item.expenses || 0), 0), [filed]);
  const totalAlerts = useMemo(() => filed.reduce((sum, item) => sum + (item.assetsFlagged || 0), 0), [filed]);

  // Consolidated Cash Book metrics for selected range
  const cashMetrics = useMemo(() => {
    const entries = overview?.cashEntries ?? [];
    const scoped = entries.filter((row) => inTimeRange(row.entry_date, range, today));
    const cashIn = scoped.reduce((sum, row) => sum + Number(row.cash_in || 0), 0);
    const cashOut = scoped.reduce((sum, row) => sum + Number(row.cash_out || 0), 0);
    const latestClosing = entries.length ? Number(entries[0].closing_balance || 0) : null;
    const latestDate = entries.length ? entries[0].entry_date : null;
    return { count: scoped.length, totalEntries: entries.length, cashIn, cashOut, latestClosing, latestDate };
  }, [overview?.cashEntries, range, today]);

  // Consolidated Suite Check-ins metrics for selected range
  const suiteMetrics = useMemo(() => {
    const entries = overview?.suiteCheckins ?? [];
    const scoped = entries.filter((row) => inTimeRange(row.check_in_date, range, today));
    const collected = scoped.reduce((sum, row) => sum + Number(row.amount_paid || 0), 0);
    return { count: scoped.length, totalEntries: entries.length, collected };
  }, [overview?.suiteCheckins, range, today]);

  // Latest Jalingo Finance Report from submissions
  const latestJalingoFinance = useMemo(() => {
    const found = filedAll.find((item) => Boolean(item.financeReport));
    if (!found?.financeReport) return null;
    const totals = financeReportTotals(found.financeReport);
    const period = [found.financeReport.periodStart, found.financeReport.periodEnd].filter(Boolean).join(" to ");
    return {
      reportId: found.id,
      date: found.date,
      period: period || found.date,
      closing: totals.closing,
      expenditure: totals.expenditure,
      receipts: totals.receipts
    };
  }, [filedAll]);

  // Subsidiary reporting progress
  const subsidiaryGroups = useMemo(() => {
    return groupBySubsidiary(departmentRows).map((group) => {
      const reported = group.departments.filter((dept) =>
        filed.some((item) => item.department === dept.name && (!item.subsidiary || item.subsidiary === group.name))
      ).length;
      return {
        fullName: group.name,
        shortName: shortSubsidiary(group.name),
        reported,
        total: group.departments.length
      };
    });
  }, [departmentRows, filed]);

  const statusBars = [
    {
      label: "Waiting on Executive Director",
      value: pending.length,
      color: "bg-amber-500",
      status: "Pending Chairman Review" as const
    },
    { label: "Approved", value: approved.length, color: "bg-emerald-600", status: "Approved" as const },
    { label: "Returned for correction", value: returned.length, color: "bg-rose-500", status: "Returned" as const }
  ];
  const statusMax = Math.max(1, ...statusBars.map((item) => item.value));

  const staffMax = useMemo(
    () => Math.max(1, ...(overview?.staffBySubsidiary ?? []).map((item) => item.count)),
    [overview?.staffBySubsidiary]
  );

  const recentReports = useMemo(() => filed.slice(0, 6), [filed]);
  const recentAudit = useMemo(
    () => approvalActions.filter((a) => inTimeRange(a.createdAt, range, today)).slice(0, 20),
    [approvalActions, range, today]
  );

  return (
    <div className="space-y-6">
      {/* Executive Header */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-blue-950 via-blue-800 to-sky-600" />
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-800">{lagosDateLabel()}</p>
            <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-950 sm:text-[26px]">
              {lagosGreeting()}
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
              Corporation pulse across{" "}
              <span className="font-semibold text-slate-900">{subsidiaryGroups.length || 7} subsidiaries</span> and{" "}
              <span className="font-semibold text-slate-900">
                {overviewLoading ? "…" : `${overview?.staffTotal ?? 0} verified staff`}
              </span>
              . Showing activity <span className="font-semibold text-slate-900">{RANGE_PHRASE[range]}</span>.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <div
              role="group"
              aria-label="Time range"
              className="inline-flex rounded-2xl border border-slate-200 bg-slate-50 p-1"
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

            <button
              type="button"
              onClick={() => onGenerateSummary(filed)}
              className="primary-button whitespace-nowrap"
            >
              Executive Summary PDF
            </button>
          </div>
        </div>

        {summaryData && (
          <div
            ref={summaryRef}
            className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-100 bg-blue-50/60 px-4 py-3"
          >
            <div>
              <p className="text-sm font-semibold text-slate-950">Executive Summary PDF ready</p>
              <p className="mt-0.5 text-xs text-slate-600">
                Generated {new Date(summaryData.generatedAt).toLocaleString("en-GB")} · {summaryData.departmentsReporting} departments ·{" "}
                {formatNaira(summaryData.totalRevenue)} billed
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={onPreviewSummary} className="secondary-button !py-1.5 text-xs">
                Preview PDF
              </button>
              <button type="button" onClick={() => onGenerateSummary(filed)} className="primary-button !py-1.5 text-xs">
                Refresh
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Primary KPI Strip */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => onOpenReportsFiltered({ subsidiary: "All", department: "All", status: "All" })}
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
            <div className="h-full rounded-full bg-blue-700 transition-all" style={{ width: `${reportingPct}%` }} />
          </div>
          <p className="mt-2.5 text-xs text-slate-500 group-hover:text-blue-800">
            {filed.length} {filed.length === 1 ? "report" : "reports"} filed · {RANGE_CAPTION[range]}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onOpenReportsFiltered({ subsidiary: "All", department: "All", status: "Pending Chairman Review" })}
          className="group rounded-3xl border border-slate-200/90 bg-white p-5 text-left shadow-sm transition hover:border-amber-300 hover:shadow"
        >
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500">Pending Executive Directors</p>
            <span
              className={`h-2.5 w-2.5 rounded-full ${pending.length > 0 ? "bg-amber-500" : "bg-emerald-500"}`}
              aria-hidden="true"
            />
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums text-slate-950">{pending.length}</p>
          <p className="mt-3 text-xs text-slate-600">
            {approved.length} approved · {returned.length} returned
          </p>
          <p className="mt-1.5 text-xs font-semibold text-blue-800 opacity-85 group-hover:opacity-100">
            Inspect reports →
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("Directory")}
          className="group rounded-3xl border border-slate-200/90 bg-white p-5 text-left shadow-sm transition hover:border-blue-300 hover:shadow"
        >
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500">Corporation Workforce</p>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">Verified</span>
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums text-slate-950">
            {overviewLoading ? "—" : overview?.staffTotal ?? 0}
          </p>
          <p className="mt-3 text-xs text-slate-600">
            Across {overview?.staffBySubsidiary.length || subsidiaryGroups.length} subsidiaries
          </p>
          <p className="mt-1.5 text-xs font-semibold text-blue-800 opacity-85 group-hover:opacity-100">
            Open directory →
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("Requests")}
          className="group rounded-3xl border border-slate-200/90 bg-white p-5 text-left shadow-sm transition hover:border-blue-300 hover:shadow"
        >
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500">Open Requests & Alerts</p>
            {totalAlerts > 0 && (
              <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-rose-700">
                {totalAlerts} {totalAlerts === 1 ? "alert" : "alerts"}
              </span>
            )}
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums text-slate-950">
            {overviewLoading ? "—" : overview?.openRequestsCount ?? 0}
          </p>
          <p className="mt-3 text-xs text-slate-600">
            {overview?.pendingLeaveCount ? `${overview.pendingLeaveCount} leave pending · ` : ""}
            {totalAlerts} equipment/asset alerts
          </p>
          <p className="mt-1.5 text-xs font-semibold text-blue-800 opacity-85 group-hover:opacity-100">
            Review requests →
          </p>
        </button>
      </section>

      {/* Consolidated Financial Pulse */}
      <section className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-blue-800">Financial Pulse</p>
            <h3 className="mt-1 text-lg font-semibold tracking-tight text-slate-950">
              All money streams in one view
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Department reports, Banking &amp; Finance cash book, Guest Suite check-ins, and Jalingo Road Construction finance kept separate by source.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
            Window: {RANGE_CAPTION[range]}
          </span>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {/* 1. Department Reports */}
          <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Department Reports</p>
              <div className="mt-3 space-y-2 text-sm">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-slate-600">Billed</span>
                  <span className="font-semibold tabular-nums text-slate-950">{formatNaira(totalRevenue)}</span>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-slate-600">Collected</span>
                  <span className="font-semibold tabular-nums text-emerald-700">{formatNaira(totalCash)}</span>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-slate-600">Spend reported</span>
                  <span className="font-semibold tabular-nums text-amber-800">{formatNaira(totalExpenses)}</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenReportsFiltered({ subsidiary: "All", department: "All", status: "All" })}
              className="mt-4 text-left text-xs font-semibold text-blue-800 hover:text-blue-950"
            >
              Open department reports →
            </button>
          </div>

          {/* 2. Banking & Finance Cash Book */}
          <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Cash Book</p>
              <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-slate-950">
                {overviewLoading
                  ? "—"
                  : cashMetrics.latestClosing !== null
                    ? formatNaira(cashMetrics.latestClosing)
                    : "No entries"}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {cashMetrics.latestDate ? `Latest closing balance (${cashMetrics.latestDate})` : "Banking & Finance ledger"}
              </p>
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-200/70 pt-2.5 text-xs">
                <span className="text-emerald-700 font-semibold tabular-nums">In: {formatNaira(cashMetrics.cashIn)}</span>
                <span className="text-amber-800 font-semibold tabular-nums">Out: {formatNaira(cashMetrics.cashOut)}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("Cash Book")}
              className="mt-4 text-left text-xs font-semibold text-blue-800 hover:text-blue-950"
            >
              Open cash book →
            </button>
          </div>

          {/* 3. Guest Suite Check-ins */}
          <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Guest Suites</p>
              <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-slate-950">
                {overviewLoading ? "—" : formatNaira(suiteMetrics.collected)}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {suiteMetrics.count} {suiteMetrics.count === 1 ? "check-in" : "check-ins"} {RANGE_PHRASE[range]}
              </p>
              <p className="mt-3 border-t border-slate-200/70 pt-2.5 text-xs text-slate-600">
                {suiteMetrics.totalEntries} total check-ins recorded on file
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("Check-ins")}
              className="mt-4 text-left text-xs font-semibold text-blue-800 hover:text-blue-950"
            >
              Open check-ins →
            </button>
          </div>

          {/* 4. Jalingo Road Construction Finance */}
          <div className="flex flex-col justify-between rounded-2xl border border-blue-100 bg-blue-50/40 p-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-900">Jalingo Finance</p>
              {latestJalingoFinance ? (
                <>
                  <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-slate-950">
                    {formatMoney(latestJalingoFinance.closing)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    Closing bank balance · {latestJalingoFinance.period}
                  </p>
                  <p className="mt-3 border-t border-blue-100 pt-2.5 text-xs text-slate-700 tabular-nums">
                    Expenditure: <span className="font-semibold text-slate-950">{formatMoney(latestJalingoFinance.expenditure)}</span>
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-2 text-lg font-semibold text-slate-700">No period report yet</p>
                  <p className="mt-1 text-xs text-slate-500">
                    When Finance &amp; Procurement files a Jalingo financial report, its balance appears here.
                  </p>
                </>
              )}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              {latestJalingoFinance && (
                <button
                  type="button"
                  onClick={() => onReportOpen(latestJalingoFinance.reportId)}
                  className="text-left text-xs font-semibold text-blue-800 hover:text-blue-950"
                >
                  Read latest report →
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate("Jalingo Road Construction")}
                className="text-left text-xs font-semibold text-slate-600 hover:text-slate-950"
              >
                Jalingo desk →
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Corporation at a Glance (Charts) */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
          <div className="border-b border-slate-100 pb-4">
            <h3 className="text-base font-semibold text-slate-950">Reporting by Subsidiary</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Click any subsidiary to inspect its department reports ({RANGE_CAPTION[range].toLowerCase()}).
            </p>
          </div>

          <div className="mt-4 space-y-3">
            {subsidiaryGroups.map((item) => {
              const pct = item.total ? Math.round((item.reported / item.total) * 100) : 0;
              return (
                <button
                  key={item.fullName}
                  type="button"
                  onClick={() => onOpenReportsFiltered({ subsidiary: item.fullName, department: "All", status: "All" })}
                  className="group block w-full rounded-xl p-1.5 -mx-1.5 text-left transition hover:bg-slate-50"
                >
                  <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                    <span className="truncate font-medium text-slate-700 group-hover:text-blue-900">
                      {item.shortName}
                    </span>
                    <span className="shrink-0 text-xs font-semibold tabular-nums text-slate-900">
                      {item.reported}/{item.total} desks
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-blue-700 transition-all group-hover:bg-blue-800"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-6 border-t border-slate-100 pt-5">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500">Approval Status</p>
            <div className="mt-3 space-y-2.5">
              {statusBars.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onOpenReportsFiltered({ subsidiary: "All", department: "All", status: item.status })}
                  className="group block w-full text-left"
                >
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 group-hover:text-slate-950">{item.label}</span>
                    <span className="font-semibold tabular-nums text-slate-950">{item.value}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${item.color} transition-all`}
                      style={{ width: `${(item.value / statusMax) * 100}%` }}
                    />
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-950">Workforce by Subsidiary</h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Active verified staff distribution across Tanjuriel Corporation.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("Directory")}
              className="shrink-0 text-xs font-semibold text-blue-800 hover:text-blue-950"
            >
              Directory →
            </button>
          </div>

          {overviewLoading ? (
            <div className="mt-6 space-y-3">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-7 animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : overview?.staffBySubsidiary.length ? (
            <div className="mt-4 space-y-3.5">
              {overview.staffBySubsidiary.map((row) => {
                const share = overview.staffTotal ? Math.round((row.count / overview.staffTotal) * 100) : 0;
                return (
                  <div key={row.subsidiary}>
                    <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                      <span className="truncate font-medium text-slate-700">{shortSubsidiary(row.subsidiary)}</span>
                      <span className="shrink-0 text-xs font-semibold tabular-nums text-slate-900">
                        {row.count} <span className="font-normal text-slate-400">({share}%)</span>
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-slate-800 transition-all"
                        style={{ width: `${(row.count / staffMax) * 100}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="mt-6 text-sm text-slate-500">No verified staff records available.</p>
          )}

          <div className="mt-6 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => onNavigate("HQ Attendance")}
              className="secondary-button !py-1.5 text-xs"
            >
              HQ Attendance
            </button>
            <button
              type="button"
              onClick={() => onNavigate("Leave")}
              className="secondary-button !py-1.5 text-xs"
            >
              Leave register
            </button>
          </div>
        </div>
      </section>

      {/* Recent Activity Split */}
      <section className="grid gap-6 xl:grid-cols-5">
        {/* Latest Department Reports */}
        <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6 xl:col-span-3">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-950">Latest Department Reports</h3>
              <p className="mt-0.5 text-xs text-slate-500">Click any submission to read the full report.</p>
            </div>
            <button
              type="button"
              onClick={() => onOpenReportsFiltered({ subsidiary: "All", department: "All", status: "All" })}
              className="shrink-0 text-xs font-semibold text-blue-800 hover:text-blue-950"
            >
              View all ({filed.length}) →
            </button>
          </div>

          {recentReports.length ? (
            <div className="mt-3 divide-y divide-slate-100">
              {recentReports.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onReportOpen(item.id)}
                  className="flex w-full items-start justify-between gap-4 py-3.5 text-left transition hover:bg-slate-50/80 px-2 -mx-2 rounded-xl"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-slate-950">
                        {placeText(item.department, item.subsidiary)}
                      </p>
                      {item.financeReport && (
                        <span className="rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-blue-800">
                          Finance
                        </span>
                      )}
                      {item.roadMonitoring && (
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-700">
                          Road
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {item.submittedBy} · {item.date}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusTone(item.status)}`}>
                      {statusLabel(item.status)}
                    </span>
                    {(item.revenue > 0 || item.expenses > 0) && (
                      <span className="text-xs font-medium tabular-nums text-slate-600">
                        {item.revenue > 0 ? formatNaira(item.revenue) : `Spend ${formatNaira(item.expenses)}`}
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="mt-4 rounded-2xl border border-dashed border-slate-200 px-4 py-10 text-center">
              <p className="text-sm font-medium text-slate-700">No reports filed {RANGE_PHRASE[range]}</p>
              {range !== "all" && (
                <button
                  type="button"
                  onClick={() => {
                    setRangeTouched(true);
                    setRange("all");
                  }}
                  className="mt-2 text-xs font-semibold text-blue-800 hover:underline"
                >
                  Switch to All time ({filedAll.length} reports)
                </button>
              )}
            </div>
          )}
        </div>

        {/* Requests & Announcements */}
        <div className="space-y-6 xl:col-span-2">
          <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
              <h3 className="text-base font-semibold text-slate-950">Recent Requests</h3>
              <button
                type="button"
                onClick={() => onNavigate("Requests")}
                className="text-xs font-semibold text-blue-800 hover:text-blue-950"
              >
                All requests →
              </button>
            </div>
            {overview?.recentRequests.length ? (
              <div className="mt-3 space-y-2.5">
                {overview.recentRequests.slice(0, 4).map((req) => (
                  <button
                    key={req.id}
                    type="button"
                    onClick={() => onNavigate("Requests")}
                    className="flex w-full items-start justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5 text-left transition hover:border-blue-200"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-950">{req.title}</p>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {[req.requester, shortSubsidiary(req.subsidiary)].filter(Boolean).join(" · ") || req.referenceCode}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200">
                      {requestStatusLabel[req.status as RequestStatus] ?? req.status}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="mt-4 text-sm text-slate-500">No corporation requests on file yet.</p>
            )}
          </div>

          <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
              <h3 className="text-base font-semibold text-slate-950">Announcements</h3>
              <button
                type="button"
                onClick={() => onNavigate("Announcements")}
                className="text-xs font-semibold text-blue-800 hover:text-blue-950"
              >
                Manage →
              </button>
            </div>
            {overview?.announcements.length ? (
              <div className="mt-3 space-y-2.5">
                {overview.announcements.slice(0, 3).map((notice) => (
                  <div key={notice.id} className="rounded-2xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-slate-950">{notice.title}</p>
                      {notice.is_pinned && (
                        <span className="shrink-0 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-blue-800">
                          Pinned
                        </span>
                      )}
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-600">{notice.body}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-4 text-sm text-slate-500">No announcements published yet.</p>
            )}
          </div>
        </div>
      </section>

      {/* Secondary Executive Deep-Dive Tabs */}
      <section className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-950">Executive Registers</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Departmental health, Executive Director audit trail, and business development pipeline.
            </p>
          </div>
          <div className="inline-flex rounded-2xl border border-slate-200 bg-slate-50 p-1">
            {(
              [
                ["health", "Departmental Health"],
                ["audit", `Audit Trail (${recentAudit.length})`],
                ["pipeline", `Marketing Pipeline (${leads.length})`]
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setDetailTab(id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  detailTab === id
                    ? "bg-white text-blue-900 shadow-sm ring-1 ring-slate-200/80"
                    : "text-slate-600 hover:text-slate-950"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {detailTab === "health" && (
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {departmentRows.map((dept) => {
              const latest = filed.find(
                (item) =>
                  item.department === dept.name &&
                  (!item.subsidiary || !dept.subsidiaryName || item.subsidiary === dept.subsidiaryName)
              );
              return (
                <button
                  key={dept.id}
                  type="button"
                  onClick={() =>
                    onOpenReportsFiltered({
                      subsidiary: dept.subsidiaryName || "All",
                      department: dept.name,
                      status: "All"
                    })
                  }
                  className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 text-left transition hover:border-blue-300 hover:bg-white"
                >
                  <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    {dept.subsidiaryName ? shortSubsidiary(dept.subsidiaryName) : "Corporation"}
                  </p>
                  <p className="mt-1 truncate text-sm font-semibold text-slate-950">{dept.name}</p>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    {latest ? (
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusTone(latest.status)}`}>
                        {statusLabel(latest.status)}
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                        Not filed
                      </span>
                    )}
                    {latest && <span className="text-[11px] text-slate-400">{latest.date}</span>}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {detailTab === "audit" && (
          <div className="mt-5">
            {recentAudit.length ? (
              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="min-w-[680px] w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-bold">Department</th>
                      <th className="px-4 py-3 font-bold">Decision</th>
                      <th className="px-4 py-3 font-bold">Officer</th>
                      <th className="px-4 py-3 font-bold">Note</th>
                      <th className="px-4 py-3 font-bold">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recentAudit.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/60">
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {placeText(row.department, row.subsidiary)}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusTone(row.action)}`}>
                            {statusLabel(row.action)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{row.actor}</td>
                        <td className="px-4 py-3 text-slate-600">{row.comment}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-500">
                          {new Date(row.createdAt).toLocaleDateString("en-GB")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="rounded-2xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500">
                No Executive Director decisions recorded in {RANGE_CAPTION[range].toLowerCase()}.
              </p>
            )}
          </div>
        )}

        {detailTab === "pipeline" && (
          <div className="mt-5">
            {leads.length ? (
              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="min-w-[680px] w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-bold">Client</th>
                      <th className="px-4 py-3 font-bold">Proposal</th>
                      <th className="px-4 py-3 font-bold">Assigned Arm</th>
                      <th className="px-4 py-3 font-bold">Quotation</th>
                      <th className="px-4 py-3 font-bold">Stage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {leads.map((lead) => (
                      <tr key={lead.id} className="hover:bg-slate-50/60">
                        <td className="px-4 py-3 font-semibold text-slate-950">{lead.client}</td>
                        <td className="px-4 py-3 text-slate-700">{lead.proposal}</td>
                        <td className="px-4 py-3 text-slate-600">{lead.assignedDepartment}</td>
                        <td className="px-4 py-3 font-semibold tabular-nums text-slate-900">
                          {formatNaira(lead.quotation)}
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-800">
                            {lead.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="rounded-2xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500">
                No marketing leads recorded yet.
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

export function ChairmanReportsWorkspace({
  submissions,
  approvalActions,
  departmentRows,
  selectedSubsidiary,
  selectedDepartment,
  selectedStatus,
  onSelectedSubsidiaryChange,
  onSelectedDepartmentChange,
  onSelectedStatusChange,
  onReportOpen
}: {
  submissions: ChairmanSubmission[];
  approvalActions: ChairmanApprovalAction[];
  departmentRows: DepartmentRow[];
  selectedSubsidiary: string;
  selectedDepartment: string;
  selectedStatus: "All" | "Pending Chairman Review" | "Approved" | "Returned";
  onSelectedSubsidiaryChange: (value: string) => void;
  onSelectedDepartmentChange: (value: string) => void;
  onSelectedStatusChange: (value: "All" | "Pending Chairman Review" | "Approved" | "Returned") => void;
  onReportOpen: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"register" | "subsidiaries" | "audit">("register");

  const groups = useMemo(() => groupBySubsidiary(departmentRows), [departmentRows]);
  const innerDepartments = useMemo(
    () =>
      selectedSubsidiary === "All"
        ? departmentRows
        : departmentRows.filter((item) => item.subsidiaryName === selectedSubsidiary),
    [departmentRows, selectedSubsidiary]
  );

  const submittedAll = useMemo(() => submissions.filter((item) => item.status !== "Draft"), [submissions]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return submittedAll.filter((item) => {
      if (selectedSubsidiary !== "All" && item.subsidiary !== selectedSubsidiary) return false;
      if (selectedDepartment !== "All" && item.department !== selectedDepartment) return false;
      if (selectedStatus !== "All" && item.status !== selectedStatus) return false;
      if (!needle) return true;
      return [item.id, item.department, item.subsidiary, item.submittedBy, item.date, item.summary]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [submittedAll, selectedSubsidiary, selectedDepartment, selectedStatus, query]);

  const filteredAudit = useMemo(() => {
    return approvalActions.filter((action) => {
      if (selectedSubsidiary !== "All" && action.subsidiary !== selectedSubsidiary) return false;
      if (selectedDepartment !== "All" && action.department !== selectedDepartment) return false;
      return true;
    });
  }, [approvalActions, selectedSubsidiary, selectedDepartment]);

  const hasFilters =
    selectedSubsidiary !== "All" ||
    selectedDepartment !== "All" ||
    selectedStatus !== "All" ||
    query.trim().length > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-blue-800">Executive Oversight</p>
          <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-950">Department Reports</h2>
          <p className="mt-1 text-sm text-slate-600">
            Every submitted report across subsidiaries, Executive Director decisions, and audit history in one workspace.
          </p>
        </div>

        <div className="inline-flex self-start rounded-2xl border border-slate-200 bg-slate-50 p-1">
          {(
            [
              ["register", `All Reports (${filtered.length})`],
              ["subsidiaries", "By Subsidiary"],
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

      {/* Unified Filter Bar */}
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
            value={selectedSubsidiary}
            onChange={(event) => {
              onSelectedSubsidiaryChange(event.target.value);
              onSelectedDepartmentChange("All");
            }}
            aria-label="Filter by subsidiary"
          >
            <option value="All">All subsidiaries</option>
            {groups.map((group) => (
              <option key={group.id} value={group.name}>
                {group.name}
              </option>
            ))}
          </select>
          <select
            className="form-control"
            value={selectedDepartment}
            onChange={(event) => onSelectedDepartmentChange(event.target.value)}
            aria-label="Filter by department"
          >
            <option value="All">All departments</option>
            {innerDepartments.map((dept) => (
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
            <option value="Pending Chairman Review">Pending Executive Director</option>
            <option value="Approved">Approved</option>
            <option value="Returned">Returned</option>
          </select>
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
                onSelectedSubsidiaryChange("All");
                onSelectedDepartmentChange("All");
                onSelectedStatusChange("All");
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
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onReportOpen(item.id)}
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-left transition hover:border-blue-300"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-950">
                          {placeText(item.department, item.subsidiary)}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {item.date} · {item.submittedBy}
                        </p>
                      </div>
                      <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusTone(item.status)}`}>
                        {statusLabel(item.status)}
                      </span>
                    </div>
                    <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
                      <span>
                        {item.revenue > 0
                          ? `Billed ${formatNaira(item.revenue)}`
                          : item.expenses > 0
                            ? `Spend ${formatNaira(item.expenses)}`
                            : item.id}
                      </span>
                      <span className="font-semibold text-blue-800">Open →</span>
                    </div>
                  </button>
                ))}
              </div>

              <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 lg:block">
                <table className="min-w-[860px] w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-bold">Subsidiary · Department</th>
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
                          <p className="font-semibold text-slate-950">{placeText(item.department, item.subsidiary)}</p>
                          <p className="mt-0.5 text-xs text-slate-500">{item.id}</p>
                        </td>
                        <td className="px-4 py-3.5 text-slate-700">{item.submittedBy}</td>
                        <td className="px-4 py-3.5 whitespace-nowrap text-slate-600 tabular-nums">{item.date}</td>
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
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              onReportOpen(item.id);
                            }}
                            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-800 hover:border-blue-300 hover:bg-blue-50"
                          >
                            Open
                          </button>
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

      {view === "subsidiaries" && (
        <div className="space-y-6">
          {groups
            .filter((group) => selectedSubsidiary === "All" || group.name === selectedSubsidiary)
            .map((group) => (
              <section key={group.id} className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-blue-800">{group.name}</h3>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {group.departments.map((dept) => {
                    const matches = submittedAll.filter(
                      (sub) =>
                        sub.department === dept.name &&
                        (!sub.subsidiary || sub.subsidiary === group.name)
                    );
                    const latest = matches[0];
                    return (
                      <button
                        key={dept.id}
                        type="button"
                        onClick={() => {
                          onSelectedSubsidiaryChange(group.name);
                          onSelectedDepartmentChange(dept.name);
                          setView("register");
                        }}
                        className="rounded-3xl border border-slate-200/90 bg-white p-5 text-left shadow-sm transition hover:border-blue-300 hover:shadow"
                      >
                        <p className="text-sm font-semibold text-slate-950">{dept.name}</p>
                        <p className="mt-2 text-3xl font-semibold tabular-nums text-blue-800">{matches.length}</p>
                        <p className="mt-1 text-xs text-slate-500">
                          {matches.length === 1 ? "report on file" : "reports on file"}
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
              </section>
            ))}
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
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {placeText(row.department, row.subsidiary)}
                      </td>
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
              No Executive Director decisions recorded for this scope yet.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
