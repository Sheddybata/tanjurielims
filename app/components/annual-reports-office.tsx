"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import {
  REPORT_STATUS_META,
  type AnnualReportRecord,
  type AnnualReportStatus
} from "@/lib/ims/annual-report";
import { downloadAnnualReportPdf } from "@/lib/ims/annual-report-pdf";
import { AnnualReportViewer } from "@/app/components/annual-report-viewer";
import { ListLoader } from "@/app/components/list-loader";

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

interface AnnualReportsOfficeProps {
  reviewerName: string;
}

export function AnnualReportsOffice({ reviewerName }: AnnualReportsOfficeProps) {
  const [reports, setReports] = useState<AnnualReportRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [migrationNeeded, setMigrationNeeded] = useState(false);
  const [canReview, setCanReview] = useState(false);
  const [isExecutiveViewer, setIsExecutiveViewer] = useState(false);
  const [canDelete, setCanDelete] = useState(false);

  const [search, setSearch] = useState("");
  const [subsidiaryFilter, setSubsidiaryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | AnnualReportStatus>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Management / Administration Review editor state
  const [reviewByName, setReviewByName] = useState(reviewerName);
  const [reviewObservations, setReviewObservations] = useState("");
  const [reviewActionRequired, setReviewActionRequired] = useState("");
  const [reviewDate, setReviewDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reviewStatus, setReviewStatus] = useState<AnnualReportStatus>("reviewed");
  const [savingReview, setSavingReview] = useState(false);
  const [reviewNotice, setReviewNotice] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await authFetch("/api/annual-reports");
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not load annual reports.");
      setReports(payload.reports ?? []);
      setCanReview(Boolean(payload.canReview));
      setIsExecutiveViewer(Boolean(payload.isExecutiveViewer));
      setCanDelete(Boolean(payload.canDelete));
      setMigrationNeeded(Boolean(payload.migrationNeeded));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load annual reports.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const selected = useMemo(
    () => reports.find((item) => item.id === selectedId) ?? null,
    [reports, selectedId]
  );

  useEffect(() => {
    if (!selected) return;
    setReviewByName(selected.admin_review?.reviewedByName || reviewerName);
    setReviewObservations(selected.admin_review?.observations || "");
    setReviewActionRequired(selected.admin_review?.actionRequired || "");
    setReviewDate(selected.admin_review?.reviewDate || new Date().toISOString().slice(0, 10));
    setReviewStatus(selected.status === "submitted" ? "reviewed" : selected.status);
    setReviewNotice(null);
  }, [selected, reviewerName]);

  const subsidiaries = useMemo(() => {
    const set = new Set<string>();
    for (const item of reports) {
      if (item.subsidiary_name) set.add(item.subsidiary_name);
    }
    return Array.from(set).sort();
  }, [reports]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reports.filter((item) => {
      if (subsidiaryFilter !== "all" && item.subsidiary_name !== subsidiaryFilter) return false;
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (!q) return true;
      const hay = [
        item.officer_name,
        item.designation,
        item.subsidiary_name,
        item.department_name,
        item.unit_label,
        item.reference_code,
        item.executive_summary
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [reports, search, subsidiaryFilter, statusFilter]);

  const stats = useMemo(() => {
    const total = reports.length;
    const pending = reports.filter((r) => r.status === "submitted").length;
    const reviewed = reports.filter((r) => r.status === "reviewed").length;
    const withFiles = reports.filter((r) => (r.attachments ?? []).length > 0).length;
    return { total, pending, reviewed, withFiles };
  }, [reports]);

  const copyFormLink = async () => {
    const url = `${window.location.origin}/annual-report`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2400);
    } catch {
      window.prompt("Copy Annual Report form link:", url);
    }
  };

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSavingReview(true);
    setReviewNotice(null);
    try {
      const response = await authFetch("/api/annual-reports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selected.id,
          status: reviewStatus,
          adminReview: {
            reviewedByName: reviewByName,
            observations: reviewObservations,
            actionRequired: reviewActionRequired,
            reviewDate
          }
        })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not save review.");
      setReports((prev) => prev.map((r) => (r.id === selected.id ? payload.report : r)));
      setReviewNotice("Management / Administration review saved.");
    } catch (err) {
      setReviewNotice(err instanceof Error ? err.message : "Could not save review.");
    } finally {
      setSavingReview(false);
    }
  };

  const handleDelete = async () => {
    if (!selected) return;
    if (!window.confirm(`Delete annual report ${selected.reference_code} by ${selected.officer_name}?`)) {
      return;
    }
    setDeleting(true);
    try {
      const response = await authFetch("/api/annual-reports", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: selected.id })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not delete report.");
      setReports((prev) => prev.filter((r) => r.id !== selected.id));
      setSelectedId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete report.");
    } finally {
      setDeleting(false);
    }
  };

  // Detail View
  if (selected) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            className="secondary-button !py-1.5 !text-xs"
          >
            ← Back to Annual Reports
          </button>
          <div className="flex flex-wrap items-center gap-2">
            {selected.view_pin && (
              <span className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-900">
                Your View PIN: <span className="font-mono">{selected.view_pin}</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => downloadAnnualReportPdf(selected)}
              className="primary-button !py-1.5 !text-xs"
            >
              Download Official PDF
            </button>
            {canDelete && (
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
              >
                {deleting ? "Deleting..." : "Delete"}
              </button>
            )}
          </div>
        </div>

        <AnnualReportViewer report={selected} showAdminReview={!canReview} />

        {/* Management / Administration Review Panel (for DOA, Chairman, MD, HR, ED) */}
        {canReview && (
          <form
            onSubmit={handleSaveReview}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
          >
            <div className="border-b border-slate-100 pb-3">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-blue-800">
                Office of Administration · Executive Sign-Off
              </p>
              <h3 className="mt-0.5 text-base font-semibold text-slate-950">
                Management / Administration Review
              </h3>
              <p className="text-xs text-slate-500">
                Saved remarks appear on the officer&apos;s receipt and in the official downloaded PDF.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="field-label">Reviewed By</label>
                <input
                  type="text"
                  value={reviewByName}
                  onChange={(e) => setReviewByName(e.target.value)}
                  placeholder="Name & Title"
                  className="form-control"
                />
              </div>
              <div>
                <label className="field-label">Review Date</label>
                <input
                  type="date"
                  value={reviewDate}
                  onChange={(e) => setReviewDate(e.target.value)}
                  className="form-control"
                />
              </div>
              <div>
                <label className="field-label">Status</label>
                <select
                  value={reviewStatus}
                  onChange={(e) => setReviewStatus(e.target.value as AnnualReportStatus)}
                  className="form-control"
                >
                  <option value="submitted">Pending Review</option>
                  <option value="reviewed">Reviewed</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </div>

            <div>
              <label className="field-label">Observations / Comments</label>
              <textarea
                rows={4}
                value={reviewObservations}
                onChange={(e) => setReviewObservations(e.target.value)}
                placeholder="Record Management / Administration observations and assessment..."
                className="form-control"
              />
            </div>

            <div>
              <label className="field-label">Action Required</label>
              <textarea
                rows={3}
                value={reviewActionRequired}
                onChange={(e) => setReviewActionRequired(e.target.value)}
                placeholder="Specify any follow-up actions, approvals, or timelines..."
                className="form-control"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              {reviewNotice ? (
                <p className="text-xs font-semibold text-emerald-700">{reviewNotice}</p>
              ) : (
                <span />
              )}
              <button type="submit" disabled={savingReview} className="primary-button disabled:opacity-60">
                {savingReview ? "Saving review..." : "Save Management Review"}
              </button>
            </div>
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Action Banner — matches AppraisalsOffice Tanjuriel design */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-800">
              {isExecutiveViewer
                ? "Office of Administration · 2026 Annual Return"
                : "My 2026 Annual Reports"}
            </p>
            <h2 className="mt-1 text-2xl font-semibold text-slate-950">
              {isExecutiveViewer
                ? "Annual Management & Administrative Reports"
                : "Your Submitted Annual Reports"}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {isExecutiveViewer
                ? "Share the mobile-friendly annual report link with unit heads, managers, principals, and administrators. Submissions appear here automatically for review and PDF download."
                : "Submit your 2026 Annual Report using the form link. Reports submitted while signed in appear here automatically, and you can also view any past report via Reference Code + PIN."}
            </p>
          </div>
          <div className="inline-flex shrink-0 flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 p-1.5">
            <button
              type="button"
              onClick={copyFormLink}
              className="primary-button !py-2 text-xs"
            >
              {copiedLink ? "Report link copied ✓" : "Copy Annual Report form"}
            </button>
            <a
              href="/annual-report"
              target="_blank"
              rel="noreferrer"
              className="secondary-button !py-2 text-xs"
            >
              Open ↗
            </a>
          </div>
        </div>
      </div>

      {migrationNeeded && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Run{" "}
          <code className="font-mono font-semibold">
            supabase/migrations/202612090002_annual_reports.sql
          </code>{" "}
          in the Supabase SQL editor to activate Annual Report storage.
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          {error}
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
            Total Reports
          </p>
          <p className="mt-1 text-2xl font-semibold text-slate-950">{stats.total}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-amber-700">
            Pending Review
          </p>
          <p className="mt-1 text-2xl font-semibold text-amber-700">{stats.pending}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-emerald-700">
            Reviewed
          </p>
          <p className="mt-1 text-2xl font-semibold text-emerald-700">{stats.reviewed}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-blue-800">
            With Financial Files
          </p>
          <p className="mt-1 text-2xl font-semibold text-blue-800">{stats.withFiles}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search officer, unit, reference, summary..."
            className="form-control sm:col-span-2"
          />
          <select
            value={subsidiaryFilter}
            onChange={(e) => setSubsidiaryFilter(e.target.value)}
            className="form-control"
          >
            <option value="all">All Subsidiaries</option>
            {subsidiaries.map((sub) => (
              <option key={sub} value={sub}>
                {sub}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "all" | AnnualReportStatus)}
            className="form-control"
          >
            <option value="all">All Statuses</option>
            <option value="submitted">Pending Review</option>
            <option value="reviewed">Reviewed</option>
            <option value="archived">Archived</option>
          </select>
        </div>
      </div>

      {/* Report List */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <p className="text-xs font-semibold text-slate-600">
            Showing {filtered.length} of {reports.length} annual report{reports.length === 1 ? "" : "s"}
          </p>
          <button
            type="button"
            onClick={loadReports}
            className="text-xs font-semibold text-blue-800 hover:underline"
          >
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="p-6">
            <ListLoader label="Loading annual reports" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <p className="text-sm font-semibold text-slate-800">No 2026 Annual Reports found</p>
            <p className="mt-1 text-xs text-slate-500">
              {isExecutiveViewer
                ? "Share the /annual-report link with officers to start collecting submissions."
                : "Click 'Open ↗' above to file your 2026 Annual Report."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((item) => {
              const statusMeta = REPORT_STATUS_META[item.status] ?? REPORT_STATUS_META.submitted;
              const unitLine = [item.subsidiary_name, item.department_name, item.unit_label]
                .filter(Boolean)
                .join(" · ");
              return (
                <div
                  key={item.id}
                  onClick={() => setSelectedId(item.id)}
                  className="cursor-pointer px-4 py-4 transition hover:bg-blue-50/40"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold text-slate-500">
                          {item.reference_code}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusMeta.badge}`}
                        >
                          {statusMeta.label}
                        </span>
                        {(item.attachments ?? []).length > 0 && (
                          <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-800 ring-1 ring-blue-200">
                            {item.attachments.length} attachment{item.attachments.length === 1 ? "" : "s"}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-sm font-semibold text-slate-950">
                        {item.officer_name}{" "}
                        <span className="font-normal text-slate-500">— {item.designation}</span>
                      </p>
                      <p className="text-xs text-slate-600">{unitLine || "—"}</p>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                        {item.executive_summary}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 sm:flex-col sm:items-end">
                      <span className="text-[11px] font-medium text-slate-500">
                        {item.submission_date}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            downloadAnnualReportPdf(item);
                          }}
                          className="secondary-button !px-2.5 !py-1 !text-[11px]"
                        >
                          PDF
                        </button>
                        <span className="primary-button !px-2.5 !py-1 !text-[11px]">
                          Open →
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
