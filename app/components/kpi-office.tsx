"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { fetchDepartments, type DepartmentRow } from "@/lib/ims/data";
import { ListLoader } from "@/app/components/list-loader";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import { SubsidiaryDepartmentFields } from "@/app/components/org-select";

type KpiRow = {
  id: string;
  measure: string;
  target_value: number;
  unit: string;
  period_start: string;
  period_end: string;
  actual_value: number | null;
  actual_note: string | null;
  subsidiary_id: string;
  department_id: string | null;
  subsidiaries?: { id: string; name: string } | Array<{ id: string; name: string }> | null;
  departments?: { id: string; name: string } | Array<{ id: string; name: string }> | null;
};

function one<T>(value: T | T[] | null | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function formatAmount(value: number | null, unit: string) {
  if (value == null) return "Not entered";
  const amount = Number(value).toLocaleString("en-NG");
  return unit ? `${amount} ${unit}` : amount;
}

async function authHeaders() {
  const { data } = await getSupabaseBrowser().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("You must be signed in.");
  return { Authorization: `Bearer ${token}` };
}

export function KpiOffice({
  canSetTarget,
  departmentId,
  subsidiaryId: lockedSubsidiaryId
}: {
  canSetTarget: boolean;
  departmentId?: string;
  subsidiaryId?: string;
}) {
  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [kpis, setKpis] = useState<KpiRow[]>([]);
  const [subsidiaryId, setSubsidiaryId] = useState("");
  const [chosenDepartmentId, setChosenDepartmentId] = useState("");
  const [filterSubsidiary, setFilterSubsidiary] = useState("All");
  const [query, setQuery] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  async function load() {
    const headers = await authHeaders();
    const [response, departmentRows] = await Promise.all([fetch("/api/kpis", { headers }), fetchDepartments()]);
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Failed to load targets");
    const rows = (payload.kpis ?? []) as KpiRow[];
    setKpis(lockedSubsidiaryId ? rows.filter((row) => row.subsidiary_id === lockedSubsidiaryId) : rows);
    setDepartments(lockedSubsidiaryId ? departmentRows.filter((item) => item.subsidiaryId === lockedSubsidiaryId) : departmentRows);
  }

  useEffect(() => {
    setLoading(true);
    load()
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load targets"))
      .finally(() => setLoading(false));
  }, [lockedSubsidiaryId, departmentId]);

  const subsidiaryOptions = useMemo(() => {
    const names = new Set<string>();
    for (const kpi of kpis) {
      const name = one(kpi.subsidiaries)?.name;
      if (name) names.add(name);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [kpis]);

  const filteredKpis = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return kpis.filter((kpi) => {
      const subName = one(kpi.subsidiaries)?.name ?? "";
      const deptName = one(kpi.departments)?.name ?? "";
      if (filterSubsidiary !== "All" && subName !== filterSubsidiary) return false;
      if (!needle) return true;
      return [kpi.measure, subName, deptName, kpi.unit, kpi.actual_note]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [kpis, filterSubsidiary, query]);

  const summary = useMemo(() => {
    const entered = filteredKpis.filter((item) => item.actual_value != null).length;
    const met = filteredKpis.filter(
      (item) => item.actual_value != null && Number(item.target_value) > 0 && Number(item.actual_value) >= Number(item.target_value)
    ).length;
    return { total: filteredKpis.length, entered, met };
  }, [filteredKpis]);

  async function createTarget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    const form = new FormData(event.currentTarget);
    try {
      const headers = await authHeaders();
      const response = await fetch("/api/kpis", {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          subsidiaryId,
          departmentId: chosenDepartmentId,
          measure: form.get("measure"),
          targetValue: form.get("targetValue"),
          unit: form.get("unit"),
          periodStart: form.get("periodStart"),
          periodEnd: form.get("periodEnd")
        })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Failed to set the target");
      event.currentTarget.reset();
      setSubsidiaryId("");
      setChosenDepartmentId("");
      setShowForm(false);
      setNotice("Target saved.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to set the target");
    } finally {
      setBusy(false);
    }
  }

  async function saveResult(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    setError("");
    setNotice("");
    const form = new FormData(event.currentTarget);
    try {
      const headers = await authHeaders();
      const response = await fetch("/api/kpis", {
        method: "PATCH",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          actualValue: form.get("actualValue"),
          actualNote: form.get("actualNote")
        })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Failed to save the result");
      setNotice("Result saved.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save the result");
    }
  }

  function canEnter(kpi: KpiRow) {
    if (canSetTarget) return true;
    if (lockedSubsidiaryId && kpi.subsidiary_id !== lockedSubsidiaryId) return false;
    if (!departmentId) return true;
    return !kpi.department_id || kpi.department_id === departmentId;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-800">Performance</p>
          <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-950">Directorate KPIs</h2>
          <p className="mt-1.5 max-w-3xl text-sm leading-6 text-slate-600">
            The Director of Administration sets targets with each subsidiary director. The subsidiary director or department manager records results afterwards.
          </p>
        </div>
        {canSetTarget && (
          <button
            type="button"
            className="primary-button shrink-0"
            onClick={() => setShowForm((current) => !current)}
          >
            {showForm ? "Hide target form" : "+ Set new target"}
          </button>
        )}
      </div>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {notice && <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{notice}</div>}

      {canSetTarget && showForm && (
        <form onSubmit={createTarget} className="grid gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-2">
          <SubsidiaryDepartmentFields
            departments={departments}
            subsidiaryId={subsidiaryId}
            departmentId={chosenDepartmentId}
            onSubsidiaryId={setSubsidiaryId}
            onDepartmentId={setChosenDepartmentId}
            departmentOptional
          />
          <label className="block md:col-span-2">
            <span className="field-label">What is measured</span>
            <input name="measure" required className="form-control" placeholder="Monthly revenue" />
          </label>
          <label className="block">
            <span className="field-label">Target</span>
            <input name="targetValue" type="number" step="any" required className="form-control" />
          </label>
          <label className="block">
            <span className="field-label">Unit</span>
            <input name="unit" className="form-control" placeholder="naira, people, percent" />
          </label>
          <label className="block">
            <span className="field-label">Period start</span>
            <input name="periodStart" type="date" required className="form-control" />
          </label>
          <label className="block">
            <span className="field-label">Period end</span>
            <input name="periodEnd" type="date" required className="form-control" />
          </label>
          <div className="md:col-span-2">
            <button type="submit" disabled={busy} className="primary-button disabled:opacity-60">
              {busy ? "Saving..." : "Save target"}
            </button>
          </div>
        </form>
      )}

      {!loading && kpis.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <input
              className="form-control w-full sm:max-w-sm"
              placeholder="Search measure, subsidiary, department"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            {!lockedSubsidiaryId && subsidiaryOptions.length > 1 && (
              <select
                className="form-control w-full sm:max-w-xs"
                value={filterSubsidiary}
                onChange={(event) => setFilterSubsidiary(event.target.value)}
                aria-label="Filter KPIs by subsidiary"
              >
                <option value="All">All subsidiaries</option>
                {subsidiaryOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            )}
          </div>
          <p className="text-sm font-semibold text-slate-800">
            {summary.total} {summary.total === 1 ? "target" : "targets"} · {summary.entered} with results entered
            {summary.entered > 0 ? ` · ${summary.met} achieved` : ""}
          </p>
        </div>
      )}

      <div className="space-y-3">
        {loading ? (
          <ListLoader label="Loading targets…" />
        ) : (
          filteredKpis.map((kpi) => {
            const subsidiary = one(kpi.subsidiaries)?.name ?? "Subsidiary";
            const department = one(kpi.departments)?.name;
            const target = Number(kpi.target_value || 0);
            const actual = kpi.actual_value == null ? null : Number(kpi.actual_value);
            const pct = actual != null && target > 0 ? Math.round((actual / target) * 100) : null;
            const barWidth = pct != null ? Math.min(100, Math.max(0, pct)) : 0;
            const barTone =
              pct == null
                ? "bg-slate-200"
                : pct >= 100
                  ? "bg-emerald-600"
                  : pct >= 50
                    ? "bg-blue-700"
                    : "bg-amber-500";
            const pillTone =
              pct == null
                ? "bg-slate-100 text-slate-600"
                : pct >= 100
                  ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"
                  : pct >= 50
                    ? "bg-blue-50 text-blue-800 ring-1 ring-blue-200"
                    : "bg-amber-50 text-amber-800 ring-1 ring-amber-200";

            return (
              <article key={kpi.id} className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-base font-semibold text-slate-950">{kpi.measure}</p>
                    <p className="mt-1 text-xs font-medium text-slate-500">
                      {subsidiary}
                      {department ? ` · ${department}` : ""} · {kpi.period_start} to {kpi.period_end}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${pillTone}`}>
                    {pct == null ? "Awaiting result" : `${pct}% of target`}
                  </span>
                </div>

                <div className="mt-4">
                  <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2 text-sm">
                    <span className="text-slate-600">
                      Result: <span className="font-semibold tabular-nums text-slate-950">{formatAmount(actual, kpi.unit)}</span>
                    </span>
                    <span className="text-slate-600">
                      Target: <span className="font-semibold tabular-nums text-slate-950">{formatAmount(target, kpi.unit)}</span>
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className={`h-full rounded-full transition-all ${barTone}`} style={{ width: `${barWidth}%` }} />
                  </div>
                </div>

                {kpi.actual_note && <p className="mt-2.5 text-sm text-slate-600">{kpi.actual_note}</p>}
                {canEnter(kpi) && (
                  <form onSubmit={(event) => saveResult(event, kpi.id)} className="mt-4 grid gap-3 border-t border-slate-100 pt-4 md:grid-cols-[1fr_1.4fr_auto]">
                    <input
                      name="actualValue"
                      type="number"
                      step="any"
                      required
                      defaultValue={kpi.actual_value ?? ""}
                      placeholder="Enter result"
                      className="form-control"
                    />
                    <input name="actualNote" defaultValue={kpi.actual_note ?? ""} placeholder="Short note" className="form-control" />
                    <button type="submit" className="primary-button">Save result</button>
                  </form>
                )}
              </article>
            );
          })
        )}
        {!loading && !filteredKpis.length && (
          <p className="rounded-3xl border border-dashed border-slate-200 px-4 py-10 text-center text-sm text-slate-500">
            {kpis.length ? "No matching targets." : "No targets yet."}
          </p>
        )}
      </div>
    </div>
  );
}
