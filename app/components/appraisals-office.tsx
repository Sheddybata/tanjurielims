"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import {
  ADMIN_CHECKLIST_ITEMS,
  APPRAISER_RECOMMENDATIONS,
  CORE_PERFORMANCE_AREAS,
  MANAGEMENT_CORE_AREAS,
  MANAGEMENT_RECOMMENDED_ACTIONS,
  SUMMARY_RECOMMENDED_ACTIONS,
  employmentTypeLabel,
  positionCategoryLabel,
  ratingLabel,
  type AdminReviewData,
  type AppraisalRecord
} from "@/lib/ims/appraisal";
import { downloadAppraisalPdf } from "@/lib/ims/appraisal-pdf";
import { ListLoader } from "@/app/components/list-loader";

type StaffLinkOption = {
  id: string;
  full_name: string;
  staff_number: string | null;
  job_title: string | null;
};

async function authFetch(url: string, init?: RequestInit) {
  const { data } = await getSupabaseBrowser().auth.getSession();
  const token = data.session?.access_token ?? "";
  return fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    }
  });
}

function ratingPillTone(rating: string) {
  switch (rating) {
    case "5":
      return "bg-emerald-50 text-emerald-800 ring-emerald-200";
    case "4":
      return "bg-teal-50 text-teal-800 ring-teal-200";
    case "3":
      return "bg-blue-50 text-blue-800 ring-blue-200";
    case "2":
      return "bg-amber-50 text-amber-800 ring-amber-200";
    case "1":
      return "bg-rose-50 text-rose-800 ring-rose-200";
    default:
      return "bg-slate-100 text-slate-700 ring-slate-200";
  }
}

export function AppraisalsOffice({
  reviewerDefaultName,
  subsidiaryScoped
}: {
  reviewerDefaultName?: string;
  subsidiaryScoped?: boolean;
}) {
  const [appraisals, setAppraisals] = useState<AppraisalRecord[]>([]);
  const [canReview, setCanReview] = useState(false);
  const [canSeeManagement, setCanSeeManagement] = useState(true);
  const [needsMigration, setNeedsMigration] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "staff" | "management">("all");
  const [subsidiaryFilter, setSubsidiaryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [copiedWhich, setCopiedWhich] = useState<"staff" | "management" | null>(null);

  // Section N Admin Review state
  const [adminForm, setAdminForm] = useState<AdminReviewData>({});
  const [savingReview, setSavingReview] = useState(false);
  const [reviewNotice, setReviewNotice] = useState("");

  // Optional staff linking for unlisted staff
  const [staffList, setStaffList] = useState<StaffLinkOption[]>([]);
  const [linkStaffId, setLinkStaffId] = useState("");
  const [linkingStaff, setLinkingStaff] = useState(false);

  async function loadAppraisals() {
    setLoading(true);
    setError("");
    try {
      const response = await authFetch("/api/appraisals");
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not load appraisals");
      setAppraisals(payload.appraisals ?? []);
      setCanReview(Boolean(payload.canReview));
      setCanSeeManagement(payload.canSeeManagement !== false);
      setNeedsMigration(Boolean(payload.needsMigration));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load appraisals");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAppraisals();
  }, []);

  useEffect(() => {
    if (!canReview) return;
    authFetch("/api/staff")
      .then(async (res) => {
        if (!res.ok) return;
        const payload = await res.json();
        setStaffList(payload.staff ?? []);
      })
      .catch(() => {});
  }, [canReview]);

  const selected = useMemo(
    () => appraisals.find((item) => item.id === selectedId) ?? null,
    [appraisals, selectedId]
  );

  useEffect(() => {
    if (!selected) return;
    setReviewNotice("");
    setLinkStaffId(selected.staff_id ?? "");
    const existing = selected.admin_review ?? {};
    setAdminForm({
      allSectionsComplete: existing.allSectionsComplete ?? "",
      roleChecked: existing.roleChecked ?? "",
      evidenceProvided: existing.evidenceProvided ?? "",
      employeeCommentsRecorded: existing.employeeCommentsRecorded ?? "",
      developmentActionsIdentified: existing.developmentActionsIdentified ?? "",
      furtherAction: existing.furtherAction ?? "",
      dateReceived: existing.dateReceived || new Date().toISOString().slice(0, 10),
      reviewerName: existing.reviewerName || reviewerDefaultName || "",
      notes: existing.notes ?? ""
    });
  }, [selected, reviewerDefaultName]);

  const subsidiaries = useMemo(() => {
    const names = new Set<string>();
    for (const item of appraisals) {
      if (item.subsidiary_name) names.add(item.subsidiary_name);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [appraisals]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return appraisals.filter((item) => {
      const formType = item.appraisal_type ?? "staff";
      if (typeFilter !== "all" && formType !== typeFilter) return false;
      if (subsidiaryFilter !== "all" && (item.subsidiary_name || "") !== subsidiaryFilter) return false;
      if (statusFilter === "unlisted" && !item.is_unlisted_staff) return false;
      if (statusFilter === "submitted" && item.status !== "submitted") return false;
      if (statusFilter === "admin_reviewed" && item.status !== "admin_reviewed") return false;
      if (!q) return true;
      const haystack = [
        item.employee_name,
        item.employee_number,
        item.job_title,
        item.supervisor_name,
        item.department_name,
        item.subsidiary_name,
        item.reference_code
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [appraisals, search, typeFilter, subsidiaryFilter, statusFilter]);

  const stats = useMemo(() => {
    const total = appraisals.length;
    const managementCount = appraisals.filter((a) => a.appraisal_type === "management").length;
    const pending = appraisals.filter((a) => a.status === "submitted").length;
    const reviewed = appraisals.filter((a) => a.status === "admin_reviewed").length;
    const unlisted = appraisals.filter((a) => a.is_unlisted_staff).length;
    const numericAvgs = appraisals
      .map((a) => (a.average_rating !== null ? Number(a.average_rating) : NaN))
      .filter((n) => Number.isFinite(n));
    const overallAvg = numericAvgs.length
      ? numericAvgs.reduce((acc, n) => acc + n, 0) / numericAvgs.length
      : null;
    return { total, managementCount, pending, reviewed, unlisted, overallAvg };
  }, [appraisals]);

  function copyShareLink(which: "staff" | "management") {
    const origin = typeof window !== "undefined" ? window.location.origin : "https://ims.tanjuriel.com";
    const link = which === "management" ? `${origin}/appraisal/management` : `${origin}/appraisal`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(link).catch(() => {});
    }
    setCopiedWhich(which);
    window.setTimeout(() => setCopiedWhich(null), 2500);
  }

  async function saveAdminReview(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setSavingReview(true);
    setReviewNotice("");
    try {
      const response = await authFetch("/api/appraisals", {
        method: "PATCH",
        body: JSON.stringify({
          appraisalId: selected.id,
          status: "admin_reviewed",
          adminReview: adminForm
        })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not save Administration Review");
      setAppraisals((prev) => prev.map((item) => (item.id === selected.id ? payload.appraisal : item)));
      setReviewNotice("Administration review saved.");
    } catch (err) {
      setReviewNotice(err instanceof Error ? err.message : "Could not save review");
    } finally {
      setSavingReview(false);
    }
  }

  async function linkUnlistedStaff() {
    if (!selected || !linkStaffId) return;
    setLinkingStaff(true);
    setReviewNotice("");
    try {
      const response = await authFetch("/api/appraisals", {
        method: "PATCH",
        body: JSON.stringify({
          appraisalId: selected.id,
          staffId: linkStaffId
        })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not link staff record");
      setAppraisals((prev) => prev.map((item) => (item.id === selected.id ? payload.appraisal : item)));
      setReviewNotice("Linked appraisal to Staff Register.");
    } catch (err) {
      setReviewNotice(err instanceof Error ? err.message : "Could not link staff");
    } finally {
      setLinkingStaff(false);
    }
  }

  const isSelectedManagement = selected?.appraisal_type === "management";

  return (
    <div className="space-y-6">
      {/* Top action banner with BOTH form links */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-800">
              Performance Management · 2026
            </p>
            <h2 className="mt-1 text-2xl font-semibold text-slate-950">Performance Appraisals</h2>
            <p className="mt-1 text-sm text-slate-600">
              Share the Staff form for general staff and the Management form for General Managers, Managers,
              Administrators, Principals, and key heads.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <div className="inline-flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 p-1.5">
              <button
                type="button"
                onClick={() => copyShareLink("staff")}
                className="primary-button !py-2 text-xs"
              >
                {copiedWhich === "staff" ? "Staff link copied ✓" : "Copy Staff form"}
              </button>
              <a
                href="/appraisal"
                target="_blank"
                rel="noreferrer"
                className="secondary-button !py-2 text-xs"
              >
                Open ↗
              </a>
            </div>
            {canSeeManagement && (
              <div className="inline-flex flex-wrap gap-1.5 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-1.5">
                <button
                  type="button"
                  onClick={() => copyShareLink("management")}
                  className="inline-flex items-center justify-center rounded-xl bg-indigo-700 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-800"
                >
                  {copiedWhich === "management" ? "Mgmt link copied ✓" : "Copy Management form"}
                </button>
                <a
                  href="/appraisal/management"
                  target="_blank"
                  rel="noreferrer"
                  className="secondary-button !py-2 text-xs"
                >
                  Open ↗
                </a>
              </div>
            )}
          </div>
        </div>
      </div>

      {needsMigration && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Run <code className="font-mono font-semibold">supabase/migrations/202612080001_staff_appraisals.sql</code>{" "}
          and{" "}
          <code className="font-mono font-semibold">supabase/migrations/202612090001_management_appraisals.sql</code>{" "}
          in the Supabase SQL editor to activate appraisal storage.
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="Total Submitted" value={String(stats.total)} />
        <StatCard label="Pending Admin Review" value={String(stats.pending)} tone="amber" />
        <StatCard label="Reviewed" value={String(stats.reviewed)} tone="emerald" />
        <StatCard
          label={canSeeManagement ? "Management Forms" : "Not Yet on Register"}
          value={String(canSeeManagement ? stats.managementCount : stats.unlisted)}
          tone="blue"
        />
        <StatCard
          label="Avg. Score"
          value={stats.overallAvg !== null ? `${stats.overallAvg.toFixed(2)} / 5` : "—"}
        />
      </div>

      {/* Selected Appraisal Detail View */}
      {selected ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button type="button" onClick={() => setSelectedId(null)} className="secondary-button text-xs">
              ← Back to all appraisals
            </button>
            <button
              type="button"
              onClick={() => downloadAppraisalPdf(selected)}
              className="primary-button text-xs"
            >
              Download official PDF
            </button>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-500">{selected.reference_code}</span>
                  <span
                    className={`pill ${
                      isSelectedManagement
                        ? "bg-indigo-50 text-indigo-800 ring-indigo-200"
                        : "bg-slate-100 text-slate-700 ring-slate-200"
                    }`}
                  >
                    {isSelectedManagement ? "Management & Admin" : "Staff Appraisal"}
                  </span>
                  {selected.is_unlisted_staff && (
                    <span className="pill bg-amber-50 text-amber-800 ring-amber-200">
                      Not on Staff Register
                    </span>
                  )}
                  <span
                    className={`pill ${
                      selected.status === "admin_reviewed"
                        ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
                        : "bg-blue-50 text-blue-800 ring-blue-200"
                    }`}
                  >
                    {selected.status === "admin_reviewed" ? "Admin Reviewed" : "Submitted"}
                  </span>
                </div>
                <h3 className="mt-2 text-2xl font-semibold text-slate-950">{selected.employee_name}</h3>
                <p className="mt-0.5 text-sm text-slate-600">
                  {isSelectedManagement
                    ? positionCategoryLabel(selected.position_category, selected.job_title)
                    : selected.job_title}{" "}
                  · {selected.subsidiary_name || "—"}
                  {selected.department_name ? ` · ${selected.department_name}` : ""}
                </p>
              </div>
              <div className="text-left sm:text-right">
                <span className={`pill ${ratingPillTone(selected.overall_rating)}`}>
                  Overall: {ratingLabel(selected.overall_rating)}
                </span>
                <p className="mt-1.5 text-xs text-slate-500">
                  {isSelectedManagement ? "Section 3 avg:" : "Section D avg:"}{" "}
                  <strong className="text-slate-900">
                    {selected.average_rating !== null ? `${Number(selected.average_rating).toFixed(2)} / 5.00` : "—"}
                  </strong>
                </p>
              </div>
            </div>

            {/* Section 1 / A Summary */}
            <div className="mt-5 grid gap-3 rounded-2xl bg-slate-50 p-4 text-sm sm:grid-cols-3">
              {isSelectedManagement ? (
                <>
                  <DetailItem
                    label="Position"
                    value={positionCategoryLabel(selected.position_category, selected.job_title)}
                  />
                  <DetailItem label="Reporting to" value={selected.reports_to || "—"} />
                  <DetailItem label="Period under review" value={selected.review_period || "2026"} />
                  <DetailItem label="Appraiser / DOA" value={selected.supervisor_name} />
                  <DetailItem label="Date of appraisal" value={selected.meeting_date} />
                  <DetailItem label="Subsidiary / Unit" value={selected.subsidiary_name || "—"} />
                </>
              ) : (
                <>
                  <DetailItem label="Employee number" value={selected.employee_number || "Not assigned"} />
                  <DetailItem
                    label="Employment type"
                    value={employmentTypeLabel(selected.employment_type, selected.employment_type_other)}
                  />
                  <DetailItem label="Work location" value={selected.work_location || "—"} />
                  <DetailItem label="Supervisor / Appraiser" value={selected.supervisor_name} />
                  <DetailItem label="Supervisor position" value={selected.supervisor_position || "—"} />
                  <DetailItem label="Appraisal meeting date" value={selected.meeting_date} />
                </>
              )}
            </div>

            {/* Link unlisted staff (Admin/HR only) */}
            {canReview && selected.is_unlisted_staff && staffList.length > 0 && (
              <div className="mt-4 flex flex-col gap-2 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 sm:flex-row sm:items-center">
                <div className="flex-1 text-xs text-amber-950">
                  <strong>Staff not linked yet:</strong> Match this appraisal to an existing Staff Register profile if
                  they have been onboarded.
                </div>
                <select
                  className="form-control !w-auto !bg-white text-xs"
                  value={linkStaffId}
                  onChange={(e) => setLinkStaffId(e.target.value)}
                >
                  <option value="">Select staff record...</option>
                  {staffList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.full_name} {s.staff_number ? `(${s.staff_number})` : ""}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!linkStaffId || linkingStaff}
                  onClick={linkUnlistedStaff}
                  className="secondary-button !py-2 text-xs disabled:opacity-50"
                >
                  {linkingStaff ? "Linking..." : "Link record"}
                </button>
              </div>
            )}

            {/* Core Ratings (10 Management areas vs 14 Staff areas) */}
            <div className="mt-6">
              <h4 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">
                {isSelectedManagement
                  ? "Section 3 · Core Management Performance Ratings"
                  : "Section D · Core Performance Ratings"}
              </h4>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {(isSelectedManagement ? MANAGEMENT_CORE_AREAS : CORE_PERFORMANCE_AREAS).map((area) => {
                  const entry = selected.core_ratings?.[area.key];
                  return (
                    <div
                      key={area.key}
                      className="rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900">{area.title}</span>
                        <span className={`pill ${ratingPillTone(entry?.rating ?? "NO")}`}>
                          {entry?.rating ? (entry.rating === "NO" ? "N/O" : `${entry.rating}/5`) : "—"}
                        </span>
                      </div>
                      {entry?.comment && <p className="mt-1 text-xs text-slate-600">{entry.comment}</p>}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Detail Narrative Cards */}
            {isSelectedManagement ? (
              <div className="mt-6 grid gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-slate-100 bg-slate-50/60 p-4 text-sm">
                  <h4 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">
                    Section 4 · Performance Summary
                  </h4>
                  <div className="mt-3 space-y-2.5 text-xs text-slate-700">
                    <p>
                      <strong>Key achievements (2026):</strong>{" "}
                      {selected.management_summary?.keyAchievements || "—"}
                    </p>
                    <p>
                      <strong>Major challenges:</strong> {selected.management_summary?.majorChallenges || "—"}
                    </p>
                    <p>
                      <strong>Areas for improvement:</strong>{" "}
                      {selected.management_summary?.areasForImprovement || "—"}
                    </p>
                    <p>
                      <strong>Strengths demonstrated:</strong>{" "}
                      {selected.management_summary?.strengthsDemonstrated || "—"}
                    </p>
                    <p>
                      <strong>Leadership / management gaps:</strong>{" "}
                      {selected.management_summary?.leadershipGaps || "—"}
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-100 bg-slate-50/60 p-4 text-sm">
                  <h4 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">
                    Sections 6 &amp; 7 · Overall Assessment &amp; Acknowledgement
                  </h4>
                  <div className="mt-3 space-y-2.5 text-xs text-slate-700">
                    <p>
                      <strong>Recommended action:</strong>{" "}
                      {(selected.recommended_actions ?? []).length
                        ? selected.recommended_actions
                            .map((code) => MANAGEMENT_RECOMMENDED_ACTIONS.find((a) => a.value === code)?.label ?? code)
                            .join(", ")
                        : "—"}
                    </p>
                    <p>
                      <strong>Administration&apos;s overall comment:</strong> {selected.overall_reason || "—"}
                    </p>
                    {selected.employee_disagreement && (
                      <p className="rounded-lg bg-blue-50 p-2 text-blue-950">
                        <strong>Appraisee&apos;s comments / response:</strong> {selected.employee_disagreement}
                      </p>
                    )}
                    <p className="pt-1 text-slate-500">
                      Appraisee: {selected.employee_ack_name || selected.employee_name} (
                      {selected.employee_ack_date || "—"}) · Appraiser:{" "}
                      {selected.supervisor_ack_name || selected.supervisor_name} ({selected.supervisor_ack_date || "—"})
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-6 grid gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-slate-100 bg-slate-50/60 p-4 text-sm">
                  <h4 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">
                    Summary &amp; Recommendations
                  </h4>
                  <div className="mt-3 space-y-2.5 text-xs text-slate-700">
                    <p>
                      <strong>Key reason:</strong> {selected.overall_reason || "—"}
                    </p>
                    <p>
                      <strong>Top contribution:</strong> {selected.most_important_contribution || "—"}
                    </p>
                    <p>
                      <strong>Top improvement priority:</strong> {selected.most_important_improvement || "—"}
                    </p>
                    <p>
                      <strong>Recommended actions:</strong>{" "}
                      {(selected.recommended_actions ?? []).length
                        ? selected.recommended_actions
                            .map((code) => SUMMARY_RECOMMENDED_ACTIONS.find((a) => a.value === code)?.label ?? code)
                            .join(", ")
                        : "—"}
                    </p>
                    <p>
                      <strong>Appraiser recommendation:</strong>{" "}
                      {(selected.appraiser_recommendations ?? []).length
                        ? selected.appraiser_recommendations
                            .map((code) => APPRAISER_RECOMMENDATIONS.find((r) => r.value === code)?.label ?? code)
                            .join("; ")
                        : "—"}
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-100 bg-slate-50/60 p-4 text-sm">
                  <h4 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">
                    Employee Comments &amp; Acknowledgement
                  </h4>
                  <div className="mt-3 space-y-2.5 text-xs text-slate-700">
                    <p>
                      <strong>2026 Achievement:</strong> {selected.employee_self?.achievement || "—"}
                    </p>
                    <p>
                      <strong>Challenges:</strong> {selected.employee_self?.challenges || "—"}
                    </p>
                    <p>
                      <strong>Support needed:</strong> {selected.employee_self?.supportNeeded || "—"}
                    </p>
                    <p>
                      <strong>2027 Priorities:</strong> {selected.employee_self?.priorities2027 || "—"}
                    </p>
                    {selected.employee_disagreement && (
                      <p className="rounded-lg bg-amber-50 p-2 text-amber-900">
                        <strong>Employee disagreement:</strong> {selected.employee_disagreement}
                      </p>
                    )}
                    <p className="pt-1 text-slate-500">
                      Employee ack: {selected.employee_ack_name || "—"} ({selected.employee_ack_date || "—"}) ·
                      Supervisor: {selected.supervisor_ack_name || "—"} ({selected.supervisor_ack_date || "—"})
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Section N — Administration Review / Filing */}
            <div className="mt-6 border-t border-slate-200 pt-6">
              <h4 className="text-sm font-semibold text-slate-950">
                {isSelectedManagement
                  ? "Office of Administration Filing & Sign-off"
                  : "N. Administration Review — Office Use"}
              </h4>
              {canReview ? (
                <form onSubmit={saveAdminReview} className="mt-4 space-y-4">
                  <div className="space-y-2">
                    {ADMIN_CHECKLIST_ITEMS.map((item) => (
                      <div
                        key={item.key}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5"
                      >
                        <span className="text-xs font-medium text-slate-800">{item.label}</span>
                        <div className="flex gap-1.5">
                          {(["yes", "no"] as const).map((choice) => (
                            <button
                              key={choice}
                              type="button"
                              onClick={() => setAdminForm((prev) => ({ ...prev, [item.key]: choice }))}
                              className={`rounded-lg border px-3 py-1 text-xs font-semibold capitalize transition ${
                                adminForm[item.key] === choice
                                  ? choice === "yes"
                                    ? "border-emerald-600 bg-emerald-600 text-white"
                                    : "border-rose-600 bg-rose-600 text-white"
                                  : "border-slate-200 bg-white text-slate-600"
                              }`}
                            >
                              {choice}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className="field-label">Reviewer / officer</span>
                      <input
                        type="text"
                        className="form-control"
                        value={adminForm.reviewerName ?? ""}
                        onChange={(e) => setAdminForm((prev) => ({ ...prev, reviewerName: e.target.value }))}
                      />
                    </label>
                    <label className="block">
                      <span className="field-label">Date received by Administration</span>
                      <input
                        type="date"
                        className="form-control"
                        value={adminForm.dateReceived ?? ""}
                        onChange={(e) => setAdminForm((prev) => ({ ...prev, dateReceived: e.target.value }))}
                      />
                    </label>
                    <label className="block sm:col-span-2">
                      <span className="field-label">Further action required by Administration</span>
                      <input
                        type="text"
                        className="form-control"
                        value={adminForm.furtherAction ?? ""}
                        onChange={(e) => setAdminForm((prev) => ({ ...prev, furtherAction: e.target.value }))}
                      />
                    </label>
                    <label className="block sm:col-span-2">
                      <span className="field-label">Administration notes</span>
                      <textarea
                        rows={2}
                        className="form-control"
                        value={adminForm.notes ?? ""}
                        onChange={(e) => setAdminForm((prev) => ({ ...prev, notes: e.target.value }))}
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button type="submit" disabled={savingReview} className="primary-button text-xs">
                      {savingReview ? "Saving..." : "Save Administration Review"}
                    </button>
                    {reviewNotice && <span className="text-xs font-semibold text-emerald-700">{reviewNotice}</span>}
                  </div>
                </form>
              ) : (
                <div className="mt-3 rounded-2xl bg-slate-50 p-4 text-xs text-slate-600">
                  {selected.status === "admin_reviewed" ? (
                    <p>
                      Reviewed by <strong>{selected.admin_review?.reviewerName || "Administration"}</strong> on{" "}
                      {selected.admin_review?.dateReceived || "—"}.{" "}
                      {selected.admin_review?.furtherAction
                        ? `Further action: ${selected.admin_review.furtherAction}`
                        : ""}
                    </p>
                  ) : (
                    <p>Pending Administration review (completed by Human Resources or the Director of Administration).</p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Register table & filters */
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <input
              type="search"
              className="form-control md:max-w-sm"
              placeholder="Search name, appraiser, reference, subsidiary..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <div className="flex flex-wrap gap-2">
              {canSeeManagement && (
                <select
                  className="form-control !w-auto"
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as "all" | "staff" | "management")}
                >
                  <option value="all">All forms</option>
                  <option value="staff">Staff Appraisal</option>
                  <option value="management">Management &amp; Admin</option>
                </select>
              )}
              {!subsidiaryScoped && subsidiaries.length > 0 && (
                <select
                  className="form-control !w-auto"
                  value={subsidiaryFilter}
                  onChange={(e) => setSubsidiaryFilter(e.target.value)}
                >
                  <option value="all">All subsidiaries</option>
                  {subsidiaries.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              )}
              <select
                className="form-control !w-auto"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">All statuses</option>
                <option value="submitted">Pending Admin Review</option>
                <option value="admin_reviewed">Admin Reviewed</option>
                <option value="unlisted">Not on Staff Register</option>
              </select>
            </div>
          </div>

          <p className="mt-3 text-xs font-medium text-slate-500">
            Showing {filtered.length} of {appraisals.length} appraisal{appraisals.length === 1 ? "" : "s"}
          </p>

          {loading ? (
            <div className="mt-4">
              <ListLoader label="Loading appraisals" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center">
              <p className="text-sm font-semibold text-slate-800">No appraisals found</p>
              <p className="mt-1 text-xs text-slate-500">
                Share <code className="font-mono">/appraisal</code> for general staff or{" "}
                <code className="font-mono">/appraisal/management</code> for managers, principals, and administrators.
              </p>
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[740px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
                    <th className="py-3 pr-4">Appraisee</th>
                    <th className="py-3 pr-4">Form</th>
                    <th className="py-3 pr-4">Subsidiary &amp; Unit</th>
                    <th className="py-3 pr-4">Appraiser</th>
                    <th className="py-3 pr-4">Rating</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((item) => {
                    const isMgmt = item.appraisal_type === "management";
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 pr-4">
                          <div className="font-semibold text-slate-950">{item.employee_name}</div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                            <span>
                              {isMgmt
                                ? positionCategoryLabel(item.position_category, item.job_title)
                                : item.job_title}
                            </span>
                            {item.is_unlisted_staff && (
                              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                                Unlisted
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 pr-4">
                          <span
                            className={`pill ${
                              isMgmt
                                ? "bg-indigo-50 text-indigo-800 ring-indigo-200"
                                : "bg-slate-100 text-slate-700 ring-slate-200"
                            }`}
                          >
                            {isMgmt ? "Management" : "Staff"}
                          </span>
                        </td>
                        <td className="py-3.5 pr-4 text-xs text-slate-700">
                          <div className="font-medium text-slate-900">{item.subsidiary_name || "—"}</div>
                          <div className="text-slate-500">{item.department_name || "—"}</div>
                        </td>
                        <td className="py-3.5 pr-4 text-xs text-slate-700">
                          <div>{item.supervisor_name}</div>
                          <div className="text-slate-400">{item.meeting_date}</div>
                        </td>
                        <td className="py-3.5 pr-4">
                          <span className={`pill ${ratingPillTone(item.overall_rating)}`}>
                            {item.overall_rating === "NO" ? "N/O" : `${item.overall_rating} / 5`}
                          </span>
                          {item.average_rating !== null && (
                            <div className="mt-1 text-[11px] text-slate-500">
                              Avg {Number(item.average_rating).toFixed(2)}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 pr-4">
                          <span
                            className={`pill ${
                              item.status === "admin_reviewed"
                                ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
                                : "bg-blue-50 text-blue-800 ring-blue-200"
                            }`}
                          >
                            {item.status === "admin_reviewed" ? "Reviewed" : "Pending"}
                          </span>
                        </td>
                        <td className="py-3.5 text-right">
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedId(item.id)}
                              className="table-button text-blue-800"
                            >
                              Open
                            </button>
                            <button
                              type="button"
                              onClick={() => downloadAppraisalPdf(item)}
                              className="table-button text-slate-700"
                            >
                              PDF
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  tone
}: {
  label: string;
  value: string;
  tone?: "amber" | "emerald" | "blue";
}) {
  const accent =
    tone === "amber"
      ? "text-amber-700"
      : tone === "emerald"
        ? "text-emerald-700"
        : tone === "blue"
          ? "text-blue-800"
          : "text-slate-950";
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">{label}</p>
      <p className={`mt-1.5 text-2xl font-semibold ${accent}`}>{value}</p>
    </div>
  );
}

function DetailItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">{label}</p>
      <p className="mt-0.5 font-medium text-slate-900">{value}</p>
    </div>
  );
}
