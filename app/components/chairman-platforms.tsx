"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import type {
  DiscoveredColumn,
  ExternalPlatformId,
  PlatformOverview,
  PlatformTableRowsResult
} from "@/lib/ims/external-platforms";

type PlatformsApiResponse = {
  checkedAt: string;
  platforms: PlatformOverview[];
};

async function authHeaders() {
  const { data } = await getSupabaseBrowser().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("You must be signed in.");
  return { Authorization: `Bearer ${token}` };
}

function formatNumber(value: number | null | undefined) {
  if (value === null || value === undefined) return "—";
  return Number(value).toLocaleString("en-NG");
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(parsed);
}

function formatRelativeDate(value: string | null | undefined) {
  if (!value) return "No dated records";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  const diffMs = Date.now() - parsed.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 14) return `${days}d ago`;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos",
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(parsed);
}

function humanizeColumn(name: string) {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function isTechnicalIdColumn(col: DiscoveredColumn) {
  const lower = col.name.toLowerCase();
  if (lower === "id" || lower.endsWith("_id") || lower.endsWith("id")) {
    if (lower === "id" || lower.endsWith("_id") || col.format === "uuid") return true;
  }
  return false;
}

function columnDisplayPriority(name: string): number {
  const lower = name.toLowerCase();
  if (/(full_name|student_name|member_name|donor_name|applicant_name|customer_name|fullname|name|title)/.test(lower))
    return 1;
  if (/(email|phone|mobile)/.test(lower)) return 2;
  if (/(status|state|stage|role|type|category|program|course|class|plan)/.test(lower)) return 3;
  if (/(amount|total|fee|price|balance|donation|paid|revenue)/.test(lower)) return 4;
  if (/(created_at|createdat|submitted_at|registered_at|paid_at|date)/.test(lower)) return 5;
  if (lower === "id" || lower.endsWith("_id")) return 9;
  return 6;
}

function accentCardClasses(accent: PlatformOverview["accent"]) {
  if (accent === "emerald") return "border-slate-200/90 bg-white hover:border-emerald-400 hover:shadow-md";
  if (accent === "violet") return "border-slate-200/90 bg-white hover:border-violet-400 hover:shadow-md";
  if (accent === "amber") return "border-slate-200/90 bg-white hover:border-amber-400 hover:shadow-md";
  return "border-slate-200/90 bg-white hover:border-blue-400 hover:shadow-md";
}

function accentBarClass(accent: PlatformOverview["accent"]) {
  if (accent === "emerald") return "bg-emerald-600";
  if (accent === "violet") return "bg-violet-600";
  if (accent === "amber") return "bg-amber-500";
  return "bg-blue-700";
}

function statusPill(status: PlatformOverview["status"]) {
  if (status === "connected") {
    return {
      label: "Live",
      className: "bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200",
      dot: "bg-emerald-500"
    };
  }
  if (status === "error") {
    return {
      label: "Connection issue",
      className: "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200",
      dot: "bg-rose-500"
    };
  }
  return {
    label: "Not connected",
    className: "bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200",
    dot: "bg-slate-400"
  };
}

function renderCellValue(col: DiscoveredColumn, value: unknown) {
  if (value === null || value === undefined || value === "") {
    return <span className="text-slate-400">—</span>;
  }
  if (col.sensitive) {
    return <span className="font-mono text-xs text-slate-400">••••••</span>;
  }
  if (typeof value === "boolean") {
    return (
      <span
        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
          value ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"
        }`}
      >
        {value ? "Yes" : "No"}
      </span>
    );
  }
  if (typeof value === "number") {
    return <span className="tabular-nums font-medium text-slate-900">{value.toLocaleString("en-NG")}</span>;
  }
  const str = String(value);
  if (
    col.format?.includes("timestamp") ||
    col.format === "date-time" ||
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(str)
  ) {
    return <span className="whitespace-nowrap text-xs text-slate-600 tabular-nums">{formatDateTime(str)}</span>;
  }
  if (col.name.toLowerCase() === "status" && str.length <= 32) {
    return (
      <span className="inline-flex rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-800">
        {humanizeColumn(str)}
      </span>
    );
  }
  if (/^https?:\/\//i.test(str)) {
    return (
      <a
        href={str}
        target="_blank"
        rel="noreferrer"
        onClick={(e) => e.stopPropagation()}
        className="text-blue-800 hover:underline break-all"
      >
        {str.length > 48 ? `${str.slice(0, 45)}...` : str}
      </a>
    );
  }
  return <span className="text-slate-800">{str.length > 90 ? `${str.slice(0, 87)}...` : str}</span>;
}

export function ChairmanPlatformsWorkspace() {
  const [data, setData] = useState<PlatformsApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Active platform pop-up modal (null = closed)
  const [openPlatformId, setOpenPlatformId] = useState<ExternalPlatformId | null>(null);
  const [selectedTableName, setSelectedTableName] = useState<string | null>(null);
  const [tableFilter, setTableFilter] = useState("");
  const [copiedEnvFor, setCopiedEnvFor] = useState<string | null>(null);

  // Table explorer state
  const [rowsData, setRowsData] = useState<PlatformTableRowsResult | null>(null);
  const [rowsLoading, setRowsLoading] = useState(false);
  const [rowsError, setRowsError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [pageSize, setPageSize] = useState(25);
  const [pageOffset, setPageOffset] = useState(0);
  const [showIdColumns, setShowIdColumns] = useState(false);
  const [inspectRow, setInspectRow] = useState<Record<string, unknown> | null>(null);

  const loadPlatforms = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const headers = await authHeaders();
      const res = await fetch("/api/chairman/platforms", { headers, cache: "no-store" });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload?.error || "Could not load external platforms");
      setData(payload as PlatformsApiResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load external platforms");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadPlatforms(false);
  }, [loadPlatforms]);

  const platforms = data?.platforms ?? [];

  const activePlatform = useMemo(
    () => (openPlatformId ? platforms.find((p) => p.id === openPlatformId) ?? null : null),
    [platforms, openPlatformId]
  );

  // Open a platform in the full-screen modal (synchronously resetting table state so stale table names never fire)
  const openPlatformModal = useCallback(
    (platform: PlatformOverview, initialTable?: string) => {
      const defaultTable =
        initialTable && platform.tables.some((t) => t.name === initialTable)
          ? initialTable
          : platform.tables[0]?.name ?? null;
      setOpenPlatformId(platform.id);
      setSelectedTableName(defaultTable);
      setTableFilter("");
      setSearchInput("");
      setAppliedSearch("");
      setPageOffset(0);
      setRowsData(null);
      setRowsError(null);
      setInspectRow(null);
    },
    []
  );

  const closePlatformModal = useCallback(() => {
    setInspectRow(null);
    setOpenPlatformId(null);
    setSelectedTableName(null);
    setRowsData(null);
    setRowsError(null);
  }, []);

  // Lock background scroll & support Escape key to close modals
  useEffect(() => {
    if (!openPlatformId) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (inspectRow) setInspectRow(null);
      else closePlatformModal();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [openPlatformId, inspectRow, closePlatformModal]);

  // Keep selectedTableName valid if platforms refresh while modal is open
  useEffect(() => {
    if (!activePlatform || activePlatform.status !== "connected") return;
    if (selectedTableName && activePlatform.tables.some((t) => t.name === selectedTableName)) return;
    setSelectedTableName(activePlatform.tables[0]?.name ?? null);
  }, [activePlatform, selectedTableName]);

  // Fetch rows ONLY when activePlatform owns selectedTableName, with AbortController to cancel stale calls
  useEffect(() => {
    if (!activePlatform || activePlatform.status !== "connected" || !selectedTableName) {
      setRowsData(null);
      setRowsError(null);
      setRowsLoading(false);
      return;
    }

    const tableBelongsToPlatform = activePlatform.tables.some((t) => t.name === selectedTableName);
    if (!tableBelongsToPlatform) {
      setRowsData(null);
      setRowsError(null);
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    (async () => {
      setRowsLoading(true);
      setRowsError(null);
      try {
        const headers = await authHeaders();
        const params = new URLSearchParams({
          table: selectedTableName,
          limit: String(pageSize),
          offset: String(pageOffset)
        });
        if (appliedSearch) params.set("search", appliedSearch);

        const res = await fetch(
          `/api/chairman/platforms/${encodeURIComponent(activePlatform.id)}/table?${params.toString()}`,
          { headers, cache: "no-store", signal: controller.signal }
        );
        const payload = await res.json();
        if (cancelled) return;
        if (!res.ok) throw new Error(payload?.error || "Could not load table records");
        setRowsData(payload as PlatformTableRowsResult);
      } catch (err) {
        if (cancelled || (err instanceof Error && err.name === "AbortError")) return;
        setRowsError(err instanceof Error ? err.message : "Could not load table records");
        setRowsData(null);
      } finally {
        if (!cancelled) setRowsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [activePlatform, selectedTableName, pageSize, pageOffset, appliedSearch]);

  const connectedCount = platforms.filter((p) => p.status === "connected").length;
  const totalRecordsAll = platforms.reduce((sum, p) => sum + (p.totalRecords || 0), 0);
  const totalUsersAll = platforms.reduce((sum, p) => sum + (p.authUsersCount ?? 0), 0);
  const anyAuthUsers = platforms.some((p) => p.authUsersCount !== null);

  const filteredTables = useMemo(() => {
    if (!activePlatform) return [];
    const needle = tableFilter.trim().toLowerCase();
    if (!needle) return activePlatform.tables;
    return activePlatform.tables.filter(
      (t) => t.name.toLowerCase().includes(needle) || t.label.toLowerCase().includes(needle)
    );
  }, [activePlatform, tableFilter]);

  const displayColumns = useMemo(() => {
    const cols = rowsData?.columns ?? [];
    const ordered = [...cols].sort(
      (a, b) => columnDisplayPriority(a.name) - columnDisplayPriority(b.name) || a.name.localeCompare(b.name)
    );
    const filtered = showIdColumns ? ordered : ordered.filter((c) => !isTechnicalIdColumn(c));
    return filtered.length > 0 ? filtered : ordered;
  }, [rowsData?.columns, showIdColumns]);

  const handleCopyEnvSnippet = (platform: PlatformOverview) => {
    const snippet = [
      `${platform.envVars.urlVar}=https://your-${platform.id}-project.supabase.co`,
      `${platform.envVars.keyVar}=your-${platform.id}-service-role-key`,
      `${platform.envVars.siteUrlVar}=https://your-${platform.id}-website.com`
    ].join("\n");
    void navigator.clipboard?.writeText(snippet);
    setCopiedEnvFor(platform.id);
    setTimeout(() => setCopiedEnvFor((curr) => (curr === platform.id ? null : curr)), 2200);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-blue-950 via-blue-800 to-sky-600" />
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-blue-800">
              Chairman&apos;s External Oversight
            </p>
            <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-950">
              External Platforms &amp; Websites
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-600">
              Click any platform card to open its full-screen workspace with live read-only records across{" "}
              <span className="font-semibold text-slate-900">IBBN, SDP, KSEI, and EBOMI</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-600">
              <span className="font-semibold text-slate-900">
                {loading ? "—" : `${connectedCount} / ${platforms.length || 4}`}
              </span>{" "}
              connected
              {data?.checkedAt && (
                <span className="ml-2 text-slate-400">· Updated {formatDateTime(data.checkedAt)}</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => void loadPlatforms(true)}
              disabled={loading || refreshing}
              className="primary-button whitespace-nowrap"
            >
              {refreshing ? "Refreshing…" : "Refresh all"}
            </button>
          </div>
        </div>

        {connectedCount > 0 && (
          <div className="mt-5 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3">
            <div className="rounded-2xl bg-slate-50/80 px-4 py-3">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500">Connected Websites</p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-slate-950">
                {connectedCount} of {platforms.length}
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50/80 px-4 py-3">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500">Combined Records</p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-slate-950">
                {formatNumber(totalRecordsAll)}
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50/80 px-4 py-3">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500">
                Registered Auth Accounts
              </p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-slate-950">
                {anyAuthUsers ? formatNumber(totalUsersAll) : "—"}
              </p>
            </div>
          </div>
        )}
      </section>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>
      )}

      {/* 4 Platform Cards */}
      <section className="grid gap-5 sm:grid-cols-2">
        {loading
          ? [1, 2, 3, 4].map((i) => (
              <div key={i} className="h-56 animate-pulse rounded-3xl border border-slate-200 bg-white p-6">
                <div className="h-5 w-24 rounded bg-slate-200" />
                <div className="mt-5 h-8 w-36 rounded bg-slate-100" />
                <div className="mt-6 h-4 w-full rounded bg-slate-100" />
              </div>
            ))
          : platforms.map((platform) => {
              const pill = statusPill(platform.status);
              const topTables = platform.tables.slice(0, 3);
              return (
                <div
                  key={platform.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openPlatformModal(platform)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openPlatformModal(platform);
                    }
                  }}
                  className={`group relative flex cursor-pointer flex-col justify-between overflow-hidden rounded-3xl border p-5 text-left shadow-sm transition sm:p-6 ${accentCardClasses(
                    platform.accent
                  )}`}
                >
                  <div className={`absolute inset-x-0 top-0 h-1.5 ${accentBarClass(platform.accent)}`} />

                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xl font-bold tracking-tight text-slate-950">{platform.name}</p>
                        <p className="text-xs text-slate-500">{platform.fullName}</p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${pill.className}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${pill.dot}`} />
                        {pill.label}
                      </span>
                    </div>

                    {platform.status === "connected" ? (
                      <>
                        <div className="mt-5 grid grid-cols-3 gap-3 rounded-2xl bg-slate-50/90 p-3.5">
                          <div>
                            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Records</p>
                            <p className="mt-0.5 text-xl font-semibold tabular-nums text-slate-950">
                              {formatNumber(platform.totalRecords)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                              {platform.authUsersCount !== null ? "Users" : "Tables"}
                            </p>
                            <p className="mt-0.5 text-xl font-semibold tabular-nums text-slate-950">
                              {platform.authUsersCount !== null
                                ? formatNumber(platform.authUsersCount)
                                : formatNumber(platform.tableCount)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">7d New</p>
                            <p className="mt-0.5 text-xl font-semibold tabular-nums text-emerald-700">
                              +{formatNumber(platform.recent7dRecords)}
                            </p>
                          </div>
                        </div>

                        {topTables.length > 0 && (
                          <div className="mt-4 flex flex-wrap gap-1.5">
                            {topTables.map((tbl) => (
                              <button
                                key={tbl.name}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openPlatformModal(platform, tbl.name);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-blue-400 hover:bg-blue-50 hover:text-blue-900"
                              >
                                <span>{tbl.label}</span>
                                <span className="tabular-nums font-semibold text-slate-900">
                                  {formatNumber(tbl.rowCount)}
                                </span>
                              </button>
                            ))}
                            {platform.tables.length > topTables.length && (
                              <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-500">
                                +{platform.tables.length - topTables.length} more
                              </span>
                            )}
                          </div>
                        )}
                      </>
                    ) : platform.status === "error" ? (
                      <p className="mt-4 line-clamp-3 rounded-2xl bg-rose-50 px-3.5 py-3 text-xs text-rose-700">
                        {platform.error || "Unable to reach this Supabase project."}
                      </p>
                    ) : (
                      <div className="mt-4 rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-3.5 py-3">
                        <p className="text-xs font-medium text-slate-700">Not connected yet</p>
                        <p className="mt-0.5 font-mono text-[11px] text-slate-400 truncate">{platform.envVars.urlVar}</p>
                      </div>
                    )}
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5 text-xs">
                    <span className="text-slate-500">
                      {platform.status === "connected"
                        ? `${platform.tableCount} ${platform.tableCount === 1 ? "table" : "tables"} · ${formatRelativeDate(platform.lastActivityAt)}`
                        : "Click for setup details"}
                    </span>
                    <span className="font-semibold text-blue-800 transition group-hover:translate-x-0.5">
                      Open view →
                    </span>
                  </div>
                </div>
              );
            })}
      </section>

      {/* Full-Screen Platform Pop-up Modal */}
      {activePlatform && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/60 p-2 backdrop-blur-[2px] sm:p-4 lg:p-6"
          onClick={closePlatformModal}
          role="dialog"
          aria-modal="true"
          aria-label={`${activePlatform.fullName} data viewer`}
        >
          <div
            className="flex h-[94vh] w-full max-w-[1440px] flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Accent Bar */}
            <div className={`h-1.5 shrink-0 ${accentBarClass(activePlatform.accent)}`} />

            {/* Sticky Modal Header */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-6">
              <div className="flex flex-wrap items-center gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-bold tracking-tight text-slate-950 sm:text-xl">
                      {activePlatform.fullName}
                    </h3>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        statusPill(activePlatform.status).className
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${statusPill(activePlatform.status).dot}`} />
                      {statusPill(activePlatform.status).label}
                    </span>
                    {activePlatform.status === "connected" && (
                      <span className="hidden rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 sm:inline-flex">
                        Read-only · {activePlatform.latencyMs}ms
                      </span>
                    )}
                  </div>
                </div>

                {/* Quick Platform Switcher Pills */}
                <div className="hidden items-center gap-1 rounded-2xl border border-slate-200 bg-slate-50 p-1 md:inline-flex">
                  {platforms.map((p) => {
                    const isCurrent = p.id === activePlatform.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => openPlatformModal(p)}
                        className={`rounded-xl px-2.5 py-1 text-xs font-semibold transition ${
                          isCurrent
                            ? "bg-white text-blue-900 shadow-sm ring-1 ring-slate-200"
                            : "text-slate-600 hover:text-slate-950"
                        }`}
                      >
                        {p.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {activePlatform.siteUrl && (
                  <a
                    href={activePlatform.siteUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="secondary-button !py-1.5 text-xs"
                  >
                    Website ↗
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => void loadPlatforms(true)}
                  disabled={refreshing}
                  className="secondary-button !py-1.5 text-xs"
                >
                  {refreshing ? "Syncing…" : "Sync"}
                </button>
                <button
                  type="button"
                  onClick={closePlatformModal}
                  aria-label="Close popup"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-lg font-semibold text-slate-700 transition hover:bg-slate-200 hover:text-slate-950"
                >
                  ×
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
              {/* Not Configured State */}
              {activePlatform.status === "not_configured" && (
                <div className="mx-auto max-w-2xl rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-6">
                  <p className="text-base font-semibold text-slate-950">
                    Connect {activePlatform.name}&apos;s Supabase project
                  </p>
                  <p className="mt-1 text-sm text-slate-600">
                    Add these server-only environment variables to your{" "}
                    <code className="rounded bg-white px-1.5 py-0.5 text-xs font-semibold text-slate-800 ring-1 ring-slate-200">
                      .env.local
                    </code>{" "}
                    file (and Vercel Environment Variables for production), then save and sync.
                  </p>

                  <div className="mt-4 overflow-x-auto rounded-2xl bg-slate-950 p-4 text-xs text-slate-100">
                    <pre className="font-mono leading-6">
{`${activePlatform.envVars.urlVar}=https://your-${activePlatform.id}-project.supabase.co
${activePlatform.envVars.keyVar}=your-${activePlatform.id}-service-role-key
# Optional:
${activePlatform.envVars.siteUrlVar}=https://your-${activePlatform.id}-website.com`}
                    </pre>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-slate-500">
                      Keys stay strictly server-side and sensitive fields are automatically redacted.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleCopyEnvSnippet(activePlatform)}
                      className="secondary-button !py-1.5 text-xs"
                    >
                      {copiedEnvFor === activePlatform.id ? "Copied snippet ✓" : "Copy env snippet"}
                    </button>
                  </div>
                </div>
              )}

              {/* Error State */}
              {activePlatform.status === "error" && (
                <div className="mx-auto max-w-2xl rounded-2xl border border-rose-200 bg-rose-50/70 p-6">
                  <p className="text-base font-semibold text-rose-950">
                    Could not connect to {activePlatform.name}
                  </p>
                  <p className="mt-1 text-sm text-rose-800">{activePlatform.error || "Unknown connection error"}</p>
                  <p className="mt-3 text-xs text-rose-700">
                    Verify <code className="font-mono">{activePlatform.envVars.urlVar}</code> and{" "}
                    <code className="font-mono">{activePlatform.envVars.keyVar}</code> and confirm the Supabase project
                    is active.
                  </p>
                </div>
              )}

              {/* Connected Workspace inside Modal */}
              {activePlatform.status === "connected" && (
                <div className="flex flex-col gap-5">
                  {/* Compact KPI Row */}
                  <div className="grid shrink-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 px-4 py-3">
                      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500">Total Records</p>
                      <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-950">
                        {formatNumber(activePlatform.totalRecords)}
                      </p>
                      <p className="text-xs text-slate-500">
                        Across {activePlatform.tableCount} {activePlatform.tableCount === 1 ? "table" : "tables"}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 px-4 py-3">
                      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500">
                        Registered Users
                      </p>
                      <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-950">
                        {activePlatform.authUsersCount !== null ? formatNumber(activePlatform.authUsersCount) : "N/A"}
                      </p>
                      <p className="text-xs text-slate-500">
                        {activePlatform.authUsersCount !== null ? "Supabase Auth accounts" : "No Auth accounts"}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 px-4 py-3">
                      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500">Recent Growth</p>
                      <p className="mt-1 text-2xl font-semibold tabular-nums text-emerald-700">
                        +{formatNumber(activePlatform.recent7dRecords)}
                      </p>
                      <p className="text-xs text-slate-500">
                        Last 7 days · +{formatNumber(activePlatform.recent30dRecords)} in 30 days
                      </p>
                    </div>

                    <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 px-4 py-3">
                      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500">
                        Latest Activity
                      </p>
                      <p className="mt-1 text-lg font-semibold text-slate-950">
                        {formatRelativeDate(activePlatform.lastActivityAt)}
                      </p>
                      <p className="text-xs text-slate-500">
                        {activePlatform.lastActivityAt ? formatDateTime(activePlatform.lastActivityAt) : "No timestamps"}
                      </p>
                    </div>
                  </div>

                  {/* Split Sidebar (Tables) + Wide Live Record Explorer */}
                  <div className="grid gap-5 lg:grid-cols-[270px_minmax(0,1fr)]">
                    {/* Left Table Selector Column */}
                    <div className="flex flex-col rounded-2xl border border-slate-200 bg-slate-50/60 p-3 lg:max-h-[70vh]">
                      <div className="mb-2.5 flex items-center justify-between gap-2 px-1">
                        <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">
                          Tables ({activePlatform.tables.length})
                        </p>
                      </div>

                      {activePlatform.tables.length > 5 && (
                        <input
                          className="form-control mb-2.5 !py-1.5 text-xs"
                          placeholder="Filter tables…"
                          value={tableFilter}
                          onChange={(e) => setTableFilter(e.target.value)}
                        />
                      )}

                      <div className="grid max-h-[60vh] gap-2 overflow-y-auto sm:grid-cols-2 lg:flex lg:flex-col lg:pr-1">
                        {filteredTables.map((tbl) => {
                          const isSelected = selectedTableName === tbl.name;
                          return (
                            <button
                              key={tbl.name}
                              type="button"
                              onClick={() => {
                                setSelectedTableName(tbl.name);
                                setSearchInput("");
                                setAppliedSearch("");
                                setPageOffset(0);
                                setInspectRow(null);
                              }}
                              className={`rounded-xl border px-3 py-2.5 text-left transition ${
                                isSelected
                                  ? "border-blue-600 bg-white shadow-sm ring-2 ring-blue-100"
                                  : "border-slate-200/80 bg-white/70 hover:border-blue-300 hover:bg-white"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate text-sm font-semibold text-slate-950">{tbl.label}</span>
                                <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold tabular-nums text-slate-800">
                                  {tbl.error ? "—" : formatNumber(tbl.rowCount)}
                                </span>
                              </div>
                              <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                                <span className="truncate">{formatRelativeDate(tbl.lastActivityAt)}</span>
                                {tbl.recent7d !== null && tbl.recent7d > 0 && (
                                  <span className="shrink-0 font-semibold text-emerald-700">
                                    +{tbl.recent7d} (7d)
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                        {filteredTables.length === 0 && (
                          <p className="px-2 py-6 text-center text-xs text-slate-500">No tables match that filter.</p>
                        )}
                      </div>
                    </div>

                    {/* Right Wide Record Explorer */}
                    <div className="flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-4">
                      {selectedTableName ? (
                        <>
                          <div className="flex shrink-0 flex-col gap-3 border-b border-slate-100 pb-3.5 xl:flex-row xl:items-center xl:justify-between">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <h4 className="text-base font-semibold text-slate-950">
                                  {rowsData?.label || humanizeColumn(selectedTableName)}
                                </h4>
                                {rowsData && (
                                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-blue-800">
                                    {formatNumber(rowsData.totalCount)} total
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 text-xs text-slate-500">
                                Click any row to inspect all fields.
                                {rowsData?.dateColumn ? ` Ordered by latest ${rowsData.dateColumn}.` : ""}
                              </p>
                            </div>

                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                setPageOffset(0);
                                setAppliedSearch(searchInput.trim());
                              }}
                              className="flex flex-wrap items-center gap-2"
                            >
                              <input
                                className="form-control !py-1.5 text-xs sm:w-52"
                                placeholder="Search text columns…"
                                value={searchInput}
                                onChange={(e) => setSearchInput(e.target.value)}
                              />
                              <button type="submit" className="secondary-button !py-1.5 text-xs">
                                Search
                              </button>
                              {appliedSearch && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSearchInput("");
                                    setAppliedSearch("");
                                    setPageOffset(0);
                                  }}
                                  className="px-1 text-xs font-semibold text-blue-800 hover:underline"
                                >
                                  Clear
                                </button>
                              )}
                              <select
                                className="form-control !w-auto !py-1.5 text-xs"
                                value={pageSize}
                                onChange={(e) => {
                                  setPageSize(Number(e.target.value));
                                  setPageOffset(0);
                                }}
                                aria-label="Rows per page"
                              >
                                <option value={25}>25 rows</option>
                                <option value={50}>50 rows</option>
                                <option value={100}>100 rows</option>
                              </select>
                              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600">
                                <input
                                  type="checkbox"
                                  checked={showIdColumns}
                                  onChange={(e) => setShowIdColumns(e.target.checked)}
                                  className="rounded border-slate-300"
                                />
                                IDs
                              </label>
                            </form>
                          </div>

                          {rowsError && (
                            <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
                              {rowsError}
                            </div>
                          )}

                          <div className="mt-3 max-h-[62vh] min-h-[420px] overflow-auto rounded-xl border border-slate-200">
                            {rowsLoading ? (
                              <div className="space-y-2.5 p-4">
                                {[1, 2, 3, 4, 5, 6].map((i) => (
                                  <div key={i} className="h-10 animate-pulse rounded-xl bg-slate-100" />
                                ))}
                              </div>
                            ) : rowsData && rowsData.rows.length > 0 ? (
                              <table className="min-w-full text-left text-xs sm:text-sm">
                                <thead className="sticky top-0 z-10 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500 shadow-[inset_0_-1px_0_0_rgb(226,232,240)]">
                                  <tr>
                                    {displayColumns.slice(0, 10).map((col) => (
                                      <th key={col.name} className="whitespace-nowrap px-3.5 py-3 font-bold">
                                        {humanizeColumn(col.name)}
                                      </th>
                                    ))}
                                    {displayColumns.length > 10 && (
                                      <th className="whitespace-nowrap px-3.5 py-3 text-right font-bold">More</th>
                                    )}
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 bg-white">
                                  {rowsData.rows.map((row, idx) => (
                                    <tr
                                      key={`${pageOffset}-${idx}`}
                                      onClick={() => setInspectRow(row)}
                                      className="cursor-pointer transition hover:bg-blue-50/40"
                                    >
                                      {displayColumns.slice(0, 10).map((col) => (
                                        <td key={col.name} className="max-w-[260px] px-3.5 py-2.5 align-top">
                                          {renderCellValue(col, row[col.name])}
                                        </td>
                                      ))}
                                      {displayColumns.length > 10 && (
                                        <td className="whitespace-nowrap px-3.5 py-2.5 text-right text-xs font-semibold text-blue-800">
                                          +{displayColumns.length - 10} cols →
                                        </td>
                                      )}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            ) : (
                              <p className="px-4 py-12 text-center text-sm text-slate-500">
                                {appliedSearch
                                  ? `No records matched "${appliedSearch}".`
                                  : "This table currently has no records."}
                              </p>
                            )}
                          </div>

                          {/* Pagination Footer */}
                          {rowsData && rowsData.rows.length > 0 && (
                            <div className="mt-3 flex shrink-0 flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
                              <p>
                                Showing{" "}
                                <span className="font-semibold text-slate-900">
                                  {pageOffset + 1}–{pageOffset + rowsData.rows.length}
                                </span>
                                {rowsData.totalCount !== null ? ` of ${formatNumber(rowsData.totalCount)}` : ""}
                              </p>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={pageOffset === 0}
                                  onClick={() => setPageOffset((prev) => Math.max(0, prev - pageSize))}
                                  className="secondary-button !py-1.5 text-xs disabled:opacity-40"
                                >
                                  ← Previous
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    rowsData.rows.length < pageSize ||
                                    (rowsData.totalCount !== null && pageOffset + pageSize >= rowsData.totalCount)
                                  }
                                  onClick={() => setPageOffset((prev) => prev + pageSize)}
                                  className="secondary-button !py-1.5 text-xs disabled:opacity-40"
                                >
                                  Next →
                                </button>
                              </div>
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="flex flex-1 items-center justify-center p-10 text-sm text-slate-500">
                          Select a table on the left to inspect its records.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Row Detail Pop-up Modal */}
      {inspectRow && rowsData && (
        <div
          className="fixed inset-0 z-[85] flex items-center justify-center bg-slate-950/55 p-4"
          onClick={() => setInspectRow(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Record details"
        >
          <div
            className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-blue-800">
                  {activePlatform?.name} · {rowsData.label}
                </p>
                <h4 className="mt-0.5 text-base font-semibold text-slate-950">Record Details</h4>
              </div>
              <button
                type="button"
                onClick={() => setInspectRow(null)}
                aria-label="Close record details"
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-base font-semibold text-slate-700 transition hover:bg-slate-200 hover:text-slate-950"
              >
                ×
              </button>
            </div>
            <div className="overflow-y-auto p-5">
              <dl className="divide-y divide-slate-100 text-sm">
                {Object.entries(inspectRow).map(([key, value]) => {
                  const colMeta = rowsData.columns.find((c) => c.name === key) ?? {
                    name: key,
                    type: typeof value,
                    sensitive: false
                  };
                  return (
                    <div key={key} className="grid gap-1 py-2.5 sm:grid-cols-3 sm:gap-4">
                      <dt className="font-semibold text-slate-600">
                        {humanizeColumn(key)}
                        <span className="block font-mono text-[10px] font-normal text-slate-400">{key}</span>
                      </dt>
                      <dd className="break-words text-slate-900 sm:col-span-2">{renderCellValue(colMeta, value)}</dd>
                    </div>
                  );
                })}
              </dl>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
