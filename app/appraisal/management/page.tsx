"use client";

import Image from "next/image";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { SubsidiaryDepartmentFields, type OrgDepartment } from "@/app/components/org-select";
import {
  MANAGEMENT_CORE_AREAS,
  MANAGEMENT_POSITION_CATEGORIES,
  MANAGEMENT_RECOMMENDED_ACTIONS,
  RATING_OPTIONS,
  computeAverageRating,
  ratingLabel,
  suggestedOverallRating,
  type AppraisalRecord,
  type CoreRatingsMap,
  type DevPlanRow,
  type ManagementPositionCategory,
  type RatingCode
} from "@/lib/ims/appraisal";
import { downloadAppraisalPdf } from "@/lib/ims/appraisal-pdf";

type StaffOption = {
  id: string;
  fullName: string;
  departmentId: string | null;
  staffNumber: string | null;
  jobTitle: string | null;
};

type ValidationFieldKey =
  | "subsidiaryId"
  | "employeeName"
  | "positionCategory"
  | "positionOther"
  | "reportsTo"
  | "meetingDate"
  | "coreRatings"
  | "keyAchievements"
  | "majorChallenges"
  | "areasForImprovement"
  | "strengthsDemonstrated"
  | "leadershipGaps"
  | "overallRating"
  | "overallComment"
  | "appraiserName"
  | "discussionConfirmed";

type FieldIssue = {
  field: ValidationFieldKey;
  step: number;
  label: string;
  message: string;
};

type ManagementDraft = {
  step: number;
  subsidiaryId: string;
  departmentId: string;
  manualStaffMode: boolean;
  staffId: string;
  employeeName: string;
  employeeNumber: string;
  positionCategory: ManagementPositionCategory | "";
  positionOther: string;
  reportsTo: string;
  reviewPeriod: string;
  meetingDate: string;
  coreRatings: CoreRatingsMap;
  summary: {
    keyAchievements: string;
    majorChallenges: string;
    areasForImprovement: string;
    strengthsDemonstrated: string;
    leadershipGaps: string;
  };
  commitments: DevPlanRow[];
  overallRating: RatingCode | "";
  recommendedActions: string[];
  overallComment: string;
  appraiseeResponse: string;
  appraiseeAckName: string;
  appraiseeAckDate: string;
  appraiserName: string;
  appraiserAckDate: string;
  discussionConfirmed: boolean;
};

const DRAFT_STORAGE_KEY = "tanjuriel_management_appraisal_2026_draft_v1";

const STEPS = [
  { id: 1, title: "Details & Ratings", short: "Details & Ratings" },
  { id: 2, title: "Summary & 2027 Plan", short: "Summary & Plan" },
  { id: 3, title: "Assessment & Sign-off", short: "Sign-off" }
];

const CONTROL_MOBILE = "min-h-[46px] text-base sm:min-h-[42px] sm:text-sm";
const TEXTAREA_MOBILE = "text-base sm:text-sm";

function fieldDomId(field: ValidationFieldKey) {
  return `mgmt-field-${field}`;
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function emptyCommitment(): DevPlanRow {
  return { objective: "", action: "", responsible: "", dueDate: "", verification: "" };
}

function initialDraft(): ManagementDraft {
  const today = todayIso();
  return {
    step: 1,
    subsidiaryId: "",
    departmentId: "",
    manualStaffMode: false,
    staffId: "",
    employeeName: "",
    employeeNumber: "",
    positionCategory: "",
    positionOther: "",
    reportsTo: "",
    reviewPeriod: "2026 / Full year",
    meetingDate: today,
    coreRatings: {},
    summary: {
      keyAchievements: "",
      majorChallenges: "",
      areasForImprovement: "",
      strengthsDemonstrated: "",
      leadershipGaps: ""
    },
    commitments: [emptyCommitment()],
    overallRating: "",
    recommendedActions: [],
    overallComment: "",
    appraiseeResponse: "",
    appraiseeAckName: "",
    appraiseeAckDate: today,
    appraiserName: "",
    appraiserAckDate: today,
    discussionConfirmed: false
  };
}

function inferPositionCategory(jobTitle: string | null): ManagementPositionCategory | "" {
  const text = String(jobTitle ?? "").toLowerCase();
  if (text.includes("general manager")) return "general_manager";
  if (text.includes("principal")) return "principal";
  if (text.includes("admin")) return "administrator";
  if (text.includes("manager")) return "manager";
  return "";
}

function ratingButtonTone(code: RatingCode, selected: boolean) {
  if (!selected) {
    return "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 active:bg-slate-100";
  }
  switch (code) {
    case "5":
      return "border-emerald-600 bg-emerald-600 text-white shadow-sm";
    case "4":
      return "border-teal-600 bg-teal-600 text-white shadow-sm";
    case "3":
      return "border-blue-700 bg-blue-700 text-white shadow-sm";
    case "2":
      return "border-amber-500 bg-amber-500 text-white shadow-sm";
    case "1":
      return "border-rose-600 bg-rose-600 text-white shadow-sm";
    default:
      return "border-slate-700 bg-slate-700 text-white shadow-sm";
  }
}

export default function ManagementAppraisalPage() {
  const [departments, setDepartments] = useState<OrgDepartment[]>([]);
  const [staffOptions, setStaffOptions] = useState<StaffOption[]>([]);
  const [loadError, setLoadError] = useState("");
  const [loadingOptions, setLoadingOptions] = useState(true);

  const [draft, setDraft] = useState<ManagementDraft>(initialDraft);
  const [hydrated, setHydrated] = useState(false);
  const [showScaleGuide, setShowScaleGuide] = useState(false);
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [error, setError] = useState("");
  const [fieldIssues, setFieldIssues] = useState<FieldIssue[]>([]);
  const [pendingFocusField, setPendingFocusField] = useState<ValidationFieldKey | null>(null);
  const [highlightedField, setHighlightedField] = useState<ValidationFieldKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState<{ appraisal: AppraisalRecord; message: string } | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(DRAFT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === "object") {
          setDraft((prev) => ({ ...prev, ...parsed }));
        }
      }
    } catch {
      // ignore
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated || submitted) return;
    try {
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // ignore
    }
  }, [draft, hydrated, submitted]);

  useEffect(() => {
    fetch("/api/appraisals/options")
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Could not load form options");
        setDepartments(payload.departments ?? []);
        setStaffOptions(payload.staff ?? []);
      })
      .catch((err) => setLoadError(err instanceof Error ? err.message : "Could not load form options"))
      .finally(() => setLoadingOptions(false));
  }, []);

  useEffect(() => {
    if (!pendingFocusField) return;
    const field = pendingFocusField;
    const timer = window.setTimeout(() => {
      const el = document.getElementById(fieldDomId(field));
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        if (typeof (el as HTMLElement).focus === "function") {
          try {
            (el as HTMLElement).focus({ preventScroll: true });
          } catch {
            (el as HTMLElement).focus();
          }
        }
        setHighlightedField(field);
        window.setTimeout(() => {
          setHighlightedField((current) => (current === field ? null : current));
        }, 2200);
      }
      setPendingFocusField(null);
    }, 60);
    return () => window.clearTimeout(timer);
  }, [pendingFocusField, draft.step, draft.manualStaffMode]);

  const fieldErrorMap = useMemo(() => {
    const map: Partial<Record<ValidationFieldKey, string>> = {};
    for (const issue of fieldIssues) {
      if (!map[issue.field]) map[issue.field] = issue.message;
    }
    return map;
  }, [fieldIssues]);

  // Staff filtered by chosen department OR entire chosen subsidiary if department left blank
  const filteredStaff = useMemo(() => {
    if (draft.departmentId) {
      return staffOptions.filter((person) => person.departmentId === draft.departmentId);
    }
    if (draft.subsidiaryId) {
      const subDeptIds = new Set(
        departments.filter((d) => d.subsidiaryId === draft.subsidiaryId).map((d) => d.id)
      );
      return staffOptions.filter((person) => person.departmentId && subDeptIds.has(person.departmentId));
    }
    return [];
  }, [staffOptions, departments, draft.subsidiaryId, draft.departmentId]);

  const ratedCount = useMemo(
    () => MANAGEMENT_CORE_AREAS.filter((area) => Boolean(draft.coreRatings[area.key]?.rating)).length,
    [draft.coreRatings]
  );

  const averageRating = useMemo(
    () => computeAverageRating(draft.coreRatings, MANAGEMENT_CORE_AREAS),
    [draft.coreRatings]
  );
  const suggestedOverall = useMemo(() => suggestedOverallRating(averageRating), [averageRating]);

  function clearFieldError(field: ValidationFieldKey) {
    setFieldIssues((prev) => {
      if (!prev.some((item) => item.field === field)) return prev;
      const next = prev.filter((item) => item.field !== field);
      if (next.length === 0) setError("");
      return next;
    });
  }

  function update<K extends keyof ManagementDraft>(key: K, value: ManagementDraft[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }));
    if (
      key === "subsidiaryId" ||
      key === "employeeName" ||
      key === "positionCategory" ||
      key === "positionOther" ||
      key === "reportsTo" ||
      key === "meetingDate" ||
      key === "overallRating" ||
      key === "overallComment" ||
      key === "appraiserName" ||
      key === "discussionConfirmed"
    ) {
      clearFieldError(key);
    }
  }

  function handleSelectStaff(value: string) {
    if (value === "__manual__") {
      setDraft((prev) => ({
        ...prev,
        manualStaffMode: true,
        staffId: "",
        employeeName: "",
        employeeNumber: ""
      }));
      setPendingFocusField("employeeName");
      return;
    }
    if (!value) {
      setDraft((prev) => ({ ...prev, manualStaffMode: false, staffId: "" }));
      return;
    }
    const person = staffOptions.find((item) => item.id === value);
    if (!person) return;
    const guessedCategory = inferPositionCategory(person.jobTitle);
    setDraft((prev) => ({
      ...prev,
      manualStaffMode: false,
      staffId: person.id,
      employeeName: person.fullName,
      employeeNumber: person.staffNumber ?? "",
      positionCategory: guessedCategory || prev.positionCategory || (person.jobTitle ? "other" : ""),
      positionOther: guessedCategory ? prev.positionOther : person.jobTitle || prev.positionOther,
      appraiseeAckName: person.fullName
    }));
    clearFieldError("employeeName");
    if (guessedCategory || person.jobTitle) {
      clearFieldError("positionCategory");
      clearFieldError("positionOther");
    }
  }

  function setCoreRating(areaKey: string, rating: RatingCode) {
    setDraft((prev) => ({
      ...prev,
      coreRatings: {
        ...prev.coreRatings,
        [areaKey]: {
          ...(prev.coreRatings[areaKey] ?? {}),
          rating
        }
      }
    }));
    clearFieldError("coreRatings");
    if (rating === "1" || rating === "2" || rating === "NO") {
      setOpenComments((prev) => ({ ...prev, [areaKey]: true }));
    }
  }

  function setCoreComment(areaKey: string, comment: string) {
    setDraft((prev) => {
      const existing = prev.coreRatings[areaKey];
      return {
        ...prev,
        coreRatings: {
          ...prev.coreRatings,
          [areaKey]: {
            rating: existing?.rating ?? "3",
            comment
          }
        }
      };
    });
  }

  function toggleRecommendedAction(value: string) {
    setDraft((prev) => {
      const current = prev.recommendedActions;
      const next = current.includes(value) ? current.filter((item) => item !== value) : [...current, value];
      return { ...prev, recommendedActions: next };
    });
  }

  function goToStep(nextStep: number, skipScroll = false) {
    setError("");
    if (nextStep === 3) {
      setDraft((prev) => ({
        ...prev,
        step: nextStep,
        appraiseeAckName: prev.appraiseeAckName || prev.employeeName,
        appraiseeAckDate: prev.appraiseeAckDate || prev.meetingDate,
        appraiserAckDate: prev.appraiserAckDate || prev.meetingDate
      }));
    } else {
      setDraft((prev) => ({ ...prev, step: nextStep }));
    }
    if (!skipScroll) window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function collectIssues(stepsToCheck: number[]): FieldIssue[] {
    const issues: FieldIssue[] = [];
    if (stepsToCheck.includes(1)) {
      if (!draft.subsidiaryId) {
        issues.push({
          field: "subsidiaryId",
          step: 1,
          label: "Subsidiary",
          message: "Please select the subsidiary / unit."
        });
      }
      if (!draft.employeeName.trim()) {
        issues.push({
          field: "employeeName",
          step: 1,
          label: "Appraisee name",
          message: "Please select the appraisee from the list or type their name."
        });
      }
      if (!draft.positionCategory) {
        issues.push({
          field: "positionCategory",
          step: 1,
          label: "Position",
          message: "Please choose the appraisee's position."
        });
      }
      if (draft.positionCategory === "other" && !draft.positionOther.trim()) {
        issues.push({
          field: "positionOther",
          step: 1,
          label: "Specify position",
          message: "Please specify the appraisee's position / title."
        });
      }
      if (!draft.reportsTo.trim()) {
        issues.push({
          field: "reportsTo",
          step: 1,
          label: "Reporting to",
          message: "Please state who this manager / head reports to."
        });
      }
      if (!draft.meetingDate) {
        issues.push({
          field: "meetingDate",
          step: 1,
          label: "Date of appraisal",
          message: "Please choose the date of appraisal."
        });
      }
      if (ratedCount === 0) {
        issues.push({
          field: "coreRatings",
          step: 1,
          label: "Core management ratings",
          message: "Please tap ratings for the core management performance areas in Section 3."
        });
      }
    }

    if (stepsToCheck.includes(2)) {
      if (!draft.summary.keyAchievements.trim()) {
        issues.push({
          field: "keyAchievements",
          step: 2,
          label: "Key achievements",
          message: "Please state the key achievements and contributions in 2026."
        });
      }
      if (!draft.summary.majorChallenges.trim()) {
        issues.push({
          field: "majorChallenges",
          step: 2,
          label: "Major challenges",
          message: "Please note major challenges or constraints encountered."
        });
      }
      if (!draft.summary.areasForImprovement.trim()) {
        issues.push({
          field: "areasForImprovement",
          step: 2,
          label: "Areas for improvement",
          message: "Please state areas requiring improvement."
        });
      }
      if (!draft.summary.strengthsDemonstrated.trim()) {
        issues.push({
          field: "strengthsDemonstrated",
          step: 2,
          label: "Strengths demonstrated",
          message: "Please note strengths demonstrated."
        });
      }
      if (!draft.summary.leadershipGaps.trim()) {
        issues.push({
          field: "leadershipGaps",
          step: 2,
          label: "Leadership gaps",
          message: "Please note leadership / management gaps requiring attention (or state 'None')."
        });
      }
    }

    if (stepsToCheck.includes(3)) {
      if (!draft.overallRating || draft.overallRating === "NO") {
        issues.push({
          field: "overallRating",
          step: 3,
          label: "Overall rating",
          message: "Please select an overall rating (1 to 5) in Section 6."
        });
      }
      if (!draft.overallComment.trim()) {
        issues.push({
          field: "overallComment",
          step: 3,
          label: "Administration comment",
          message: "Please enter Administration's overall comment."
        });
      }
      if (!draft.appraiserName.trim()) {
        issues.push({
          field: "appraiserName",
          step: 3,
          label: "Appraiser name",
          message: "Please enter the Director of Administration / Appraiser name."
        });
      }
      if (!draft.discussionConfirmed) {
        issues.push({
          field: "discussionConfirmed",
          step: 3,
          label: "Acknowledgement box",
          message: "Please tick the acknowledgement box to confirm the appraisal discussion took place."
        });
      }
    }
    return issues;
  }

  function jumpToIssue(issue: FieldIssue) {
    if (draft.step !== issue.step) {
      goToStep(issue.step, true);
    }
    setPendingFocusField(issue.field);
  }

  function handleNext() {
    const issues = collectIssues([draft.step]);
    if (issues.length > 0) {
      setFieldIssues(issues);
      setError("");
      jumpToIssue(issues[0]);
      return;
    }
    setFieldIssues([]);
    goToStep(Math.min(3, draft.step + 1));
  }

  function clearDraft() {
    if (!window.confirm("Clear this draft and start a fresh management appraisal?")) return;
    try {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }
    setDraft(initialDraft());
    setOpenComments({});
    setFieldIssues([]);
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");

    const allIssues = collectIssues([1, 2, 3]);
    if (allIssues.length > 0) {
      setFieldIssues(allIssues);
      jumpToIssue(allIssues[0]);
      return;
    }

    setFieldIssues([]);
    setBusy(true);
    try {
      const selectedDept = departments.find((d) => d.id === draft.departmentId);
      const selectedSub =
        selectedDept?.subsidiaryName ||
        departments.find((d) => d.subsidiaryId === draft.subsidiaryId)?.subsidiaryName ||
        null;
      const positionLabel =
        draft.positionCategory === "other"
          ? draft.positionOther.trim()
          : MANAGEMENT_POSITION_CATEGORIES.find((p) => p.value === draft.positionCategory)?.label ??
            draft.positionOther.trim();

      const response = await fetch("/api/appraisals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appraisalType: "management",
          reviewYear: 2026,
          staffId: draft.manualStaffMode ? null : draft.staffId || null,
          isUnlistedStaff: draft.manualStaffMode || !draft.staffId,
          employeeName: draft.employeeName.trim(),
          employeeNumber: draft.employeeNumber.trim() || null,
          positionCategory: draft.positionCategory,
          jobTitle: positionLabel,
          subsidiaryId: draft.subsidiaryId || selectedDept?.subsidiaryId || null,
          departmentId: draft.departmentId || null,
          subsidiaryName: selectedSub,
          departmentName: selectedDept?.name ?? null,
          reportsTo: draft.reportsTo.trim(),
          supervisorName: draft.appraiserName.trim(),
          supervisorPosition: "Director of Administration / Appraiser",
          reviewPeriod: draft.reviewPeriod.trim() || "2026 / Full year",
          meetingDate: draft.meetingDate,
          coreRatings: draft.coreRatings,
          managementSummary: draft.summary,
          developmentPlan: draft.commitments,
          overallRating: draft.overallRating,
          recommendedActions: draft.recommendedActions,
          overallReason: draft.overallComment.trim(),
          employeeDisagreement: draft.appraiseeResponse.trim() || null,
          employeeAckName: (draft.appraiseeAckName || draft.employeeName).trim(),
          employeeAckDate: draft.appraiseeAckDate || draft.meetingDate,
          supervisorAckName: draft.appraiserName.trim(),
          supervisorAckDate: draft.appraiserAckDate || draft.meetingDate,
          discussionConfirmed: draft.discussionConfirmed
        })
      });

      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not submit management appraisal");

      try {
        window.localStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // ignore
      }
      setSubmitted({
        appraisal: payload.appraisal,
        message: payload.message
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit management appraisal");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setBusy(false);
    }
  }

  function controlClasses(field?: ValidationFieldKey, extra = "") {
    const hasErr = field ? Boolean(fieldErrorMap[field]) : false;
    const isPulse = field && highlightedField === field;
    return `form-control ${CONTROL_MOBILE} ${
      hasErr ? "!border-rose-500 !ring-4 !ring-rose-100" : ""
    } ${isPulse ? "animate-pulse" : ""} ${extra}`.trim();
  }

  function textareaClasses(field?: ValidationFieldKey, extra = "") {
    const hasErr = field ? Boolean(fieldErrorMap[field]) : false;
    const isPulse = field && highlightedField === field;
    return `form-control ${TEXTAREA_MOBILE} ${
      hasErr ? "!border-rose-500 !ring-4 !ring-rose-100" : ""
    } ${isPulse ? "animate-pulse" : ""} ${extra}`.trim();
  }

  const progressPercent = (draft.step / STEPS.length) * 100;
  const overallOptions = RATING_OPTIONS.filter((opt) => opt.value !== "NO");

  return (
    <main className="min-h-screen overflow-x-clip bg-[linear-gradient(180deg,#f8fafc_0%,#eef2ff_42%,#f8fafc_100%)] pb-28 sm:pb-16">
      <div className="mx-auto max-w-4xl px-3.5 py-5 sm:px-6 lg:py-10">
        {/* Header */}
        <header className="mb-5 flex flex-col gap-3 border-b border-slate-200 pb-4 sm:mb-6 sm:flex-row sm:items-center sm:justify-between sm:pb-5">
          <div className="flex items-center gap-3 sm:gap-4">
            <Image
              src="/tanjuriel-logo.jpg"
              alt="Tanjuriel Corporation"
              width={48}
              height={48}
              className="h-12 w-12 shrink-0 rounded-xl shadow-sm sm:h-14 sm:w-14"
            />
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-blue-800 sm:text-xs sm:tracking-[0.2em]">
                Tanjuriel Corporation · Office of Administration
              </p>
              <h1 className="mt-0.5 text-xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
                Management &amp; Administrator Appraisal
              </h1>
              <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
                2026 Performance Review · Confidential
              </p>
            </div>
          </div>

          {!submitted && (
            <div className="flex items-center justify-between gap-3 sm:justify-end">
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                Auto-saved
              </span>
              <button
                type="button"
                onClick={clearDraft}
                className="py-1 text-xs font-semibold text-slate-500 underline-offset-4 hover:text-slate-800 hover:underline"
              >
                Start fresh
              </button>
            </div>
          )}
        </header>

        {submitted ? (
          <section className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm sm:rounded-3xl sm:p-8">
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold uppercase tracking-[0.14em] text-emerald-800 ring-1 ring-emerald-200">
              Submitted securely
            </div>
            <h2 className="mt-3 text-xl font-semibold text-slate-950 sm:text-2xl">
              Management appraisal recorded for {submitted.appraisal.employee_name}
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">{submitted.message}</p>

            <div className="mt-5 grid gap-3 rounded-2xl bg-slate-50 p-4 text-sm sm:grid-cols-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Reference</p>
                <p className="mt-1 break-all font-mono font-semibold text-slate-900">
                  {submitted.appraisal.reference_code}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Overall Rating</p>
                <p className="mt-1 font-semibold text-blue-800">{ratingLabel(submitted.appraisal.overall_rating)}</p>
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Section 3 Average</p>
                <p className="mt-1 font-semibold text-slate-900">
                  {submitted.appraisal.average_rating !== null
                    ? `${Number(submitted.appraisal.average_rating).toFixed(2)} / 5.00`
                    : "—"}
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:gap-3">
              <button
                type="button"
                className="primary-button min-h-[46px] w-full sm:w-auto"
                onClick={() => downloadAppraisalPdf(submitted.appraisal)}
              >
                Download PDF copy
              </button>
              <button
                type="button"
                className="secondary-button min-h-[46px] w-full sm:w-auto"
                onClick={() => {
                  setSubmitted(null);
                  setDraft(initialDraft());
                  setOpenComments({});
                  setFieldIssues([]);
                  setError("");
                }}
              >
                Appraise another leader
              </button>
            </div>
          </section>
        ) : (
          <>
            {/* Compact 3-step Stepper */}
            <div className="mb-5 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:mb-6 sm:p-4">
              <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                {STEPS.map((item) => {
                  const active = draft.step === item.id;
                  const completed = draft.step > item.id;
                  const stepHasIssue = fieldIssues.some((issue) => issue.step === item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => goToStep(item.id)}
                      className={`rounded-xl px-2 py-2 text-center transition sm:px-3 sm:py-2.5 sm:text-left ${
                        active
                          ? "bg-blue-800 text-white shadow-sm"
                          : stepHasIssue
                            ? "bg-rose-50 text-rose-900 ring-1 ring-rose-300"
                            : completed
                              ? "bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200 hover:bg-emerald-100"
                              : "bg-slate-50 text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      <span className="block text-[10px] font-semibold opacity-80 sm:text-[11px]">
                        <span className="sm:hidden">{item.id}/3</span>
                        <span className="hidden sm:inline">Step {item.id} of 3</span>
                      </span>
                      <span className="mt-0.5 block truncate text-xs font-semibold sm:text-sm">
                        <span className="sm:hidden">{item.short}</span>
                        <span className="hidden sm:inline">{item.title}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-blue-700 transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            {loadError && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {loadError}
              </div>
            )}

            {error && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                {error}
              </div>
            )}

            {fieldIssues.length > 0 && (
              <div
                role="alert"
                className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-900 shadow-sm"
              >
                <p className="font-semibold">
                  {fieldIssues.length === 1
                    ? "1 required field needs your attention:"
                    : `${fieldIssues.length} required fields need your attention:`}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {fieldIssues.map((issue) => (
                    <button
                      key={issue.field}
                      type="button"
                      onClick={() => jumpToIssue(issue)}
                      className="rounded-full border border-rose-300 bg-white px-3 py-1 text-xs font-semibold text-rose-800 shadow-sm transition hover:bg-rose-100"
                    >
                      Go to {issue.label} →
                    </button>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={onSubmit} noValidate className="space-y-5 sm:space-y-6">
              {/* STEP 1: SECTION 1 DETAILS & SECTION 3 CORE MANAGEMENT RATINGS */}
              {draft.step === 1 && (
                <>
                  <Card
                    title="1. Appraisee Details"
                    subtitle="For General Managers, Managers, Administrators, Principals, and other key heads."
                  >
                    <div className="grid gap-4 md:grid-cols-2">
                      {loadingOptions ? (
                        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-500 md:col-span-2">
                          Loading subsidiaries and units...
                        </div>
                      ) : (
                        <SubsidiaryDepartmentFields
                          departments={departments}
                          subsidiaryId={draft.subsidiaryId}
                          departmentId={draft.departmentId}
                          departmentName="Unit / Department (optional)"
                          departmentOptional
                          subsidiaryInputId={fieldDomId("subsidiaryId")}
                          subsidiaryError={fieldErrorMap.subsidiaryId}
                          controlClassName={CONTROL_MOBILE}
                          onSubsidiaryId={(id) => {
                            setDraft((prev) => ({
                              ...prev,
                              subsidiaryId: id,
                              departmentId: "",
                              staffId: "",
                              manualStaffMode: false
                            }));
                            if (id) clearFieldError("subsidiaryId");
                          }}
                          onDepartmentId={(id) => {
                            setDraft((prev) => ({
                              ...prev,
                              departmentId: id,
                              staffId: "",
                              manualStaffMode: false
                            }));
                          }}
                        />
                      )}

                      {/* Appraisee picker or manual name */}
                      <div
                        className={`rounded-2xl border p-3.5 sm:p-4 md:col-span-2 ${
                          fieldErrorMap.employeeName
                            ? "border-rose-300 bg-rose-50/50"
                            : "border-blue-100 bg-blue-50/50"
                        }`}
                      >
                        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
                          <span className="field-label !mb-0 text-blue-900">Appraisee Name *</span>
                          <button
                            type="button"
                            onClick={() => {
                              setDraft((prev) => ({
                                ...prev,
                                manualStaffMode: !prev.manualStaffMode,
                                staffId: !prev.manualStaffMode ? "" : prev.staffId
                              }));
                              setPendingFocusField("employeeName");
                            }}
                            className="self-start text-xs font-semibold text-blue-800 underline underline-offset-4 hover:text-blue-950 sm:self-auto"
                          >
                            {draft.manualStaffMode
                              ? "Pick from staff list instead"
                              : "Not on the system? Type name"}
                          </button>
                        </div>

                        {!draft.manualStaffMode ? (
                          <div className="mt-2.5 space-y-2">
                            <select
                              id={!draft.staffId ? fieldDomId("employeeName") : undefined}
                              className={controlClasses(!draft.staffId ? "employeeName" : undefined)}
                              value={draft.staffId}
                              onChange={(e) => handleSelectStaff(e.target.value)}
                              disabled={!draft.subsidiaryId || loadingOptions}
                              aria-invalid={Boolean(fieldErrorMap.employeeName)}
                            >
                              <option value="">
                                {!draft.subsidiaryId
                                  ? "Select a subsidiary first"
                                  : filteredStaff.length
                                    ? `Select person (${filteredStaff.length} listed)`
                                    : "No staff listed here — tap manual entry below"}
                              </option>
                              {filteredStaff.map((person) => (
                                <option key={person.id} value={person.id}>
                                  {person.fullName}
                                  {person.jobTitle ? ` — ${person.jobTitle}` : ""}
                                </option>
                              ))}
                              {draft.subsidiaryId && (
                                <option value="__manual__">Not listed? Type name manually →</option>
                              )}
                            </select>
                            {!draft.staffId && <FieldError message={fieldErrorMap.employeeName} />}
                            {draft.subsidiaryId && filteredStaff.length === 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  update("manualStaffMode", true);
                                  setPendingFocusField("employeeName");
                                }}
                                className="secondary-button min-h-[42px] w-full text-xs sm:w-auto"
                              >
                                Type name manually
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="mt-2.5">
                            <input
                              id={fieldDomId("employeeName")}
                              type="text"
                              className={controlClasses("employeeName")}
                              placeholder="Enter appraisee full name"
                              value={draft.employeeName}
                              onChange={(e) => update("employeeName", e.target.value)}
                              aria-invalid={Boolean(fieldErrorMap.employeeName)}
                              required
                            />
                            <FieldError message={fieldErrorMap.employeeName} />
                          </div>
                        )}
                      </div>

                      {!draft.manualStaffMode && draft.staffId && (
                        <label className="block md:col-span-2">
                          <span className="field-label">Appraisee full name *</span>
                          <input
                            id={fieldDomId("employeeName")}
                            type="text"
                            className={controlClasses("employeeName")}
                            value={draft.employeeName}
                            onChange={(e) => update("employeeName", e.target.value)}
                            aria-invalid={Boolean(fieldErrorMap.employeeName)}
                            required
                          />
                          <FieldError message={fieldErrorMap.employeeName} />
                        </label>
                      )}

                      {/* Position category chips */}
                      <div
                        id={fieldDomId("positionCategory")}
                        tabIndex={-1}
                        className={`rounded-2xl p-1 outline-none md:col-span-2 ${
                          fieldErrorMap.positionCategory ? "bg-rose-50/70 ring-2 ring-rose-400" : ""
                        } ${highlightedField === "positionCategory" ? "animate-pulse" : ""}`}
                      >
                        <span className="field-label">Position *</span>
                        <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-5">
                          {MANAGEMENT_POSITION_CATEGORIES.map((pos) => {
                            const selected = draft.positionCategory === pos.value;
                            return (
                              <button
                                key={pos.value}
                                type="button"
                                onClick={() => update("positionCategory", pos.value)}
                                className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-semibold transition sm:text-sm ${
                                  selected
                                    ? "border-blue-800 bg-blue-800 text-white shadow-sm"
                                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                                }`}
                              >
                                {pos.label}
                              </button>
                            );
                          })}
                        </div>
                        <FieldError message={fieldErrorMap.positionCategory} />
                      </div>

                      {draft.positionCategory === "other" && (
                        <label className="block md:col-span-2">
                          <span className="field-label">Specify position / title *</span>
                          <input
                            id={fieldDomId("positionOther")}
                            type="text"
                            className={controlClasses("positionOther")}
                            placeholder="e.g. Head of Operations, Site Coordinator, Dean"
                            value={draft.positionOther}
                            onChange={(e) => update("positionOther", e.target.value)}
                            aria-invalid={Boolean(fieldErrorMap.positionOther)}
                            required
                          />
                          <FieldError message={fieldErrorMap.positionOther} />
                        </label>
                      )}

                      <label className="block">
                        <span className="field-label">Reporting to *</span>
                        <input
                          id={fieldDomId("reportsTo")}
                          type="text"
                          className={controlClasses("reportsTo")}
                          placeholder="e.g. Executive Director / Chairman / DOA"
                          value={draft.reportsTo}
                          onChange={(e) => update("reportsTo", e.target.value)}
                          aria-invalid={Boolean(fieldErrorMap.reportsTo)}
                          required
                        />
                        <FieldError message={fieldErrorMap.reportsTo} />
                      </label>

                      <label className="block">
                        <span className="field-label">Period under review</span>
                        <input
                          type="text"
                          className={controlClasses()}
                          placeholder="2026 / Period in role"
                          value={draft.reviewPeriod}
                          onChange={(e) => update("reviewPeriod", e.target.value)}
                        />
                      </label>

                      <label className="block">
                        <span className="field-label">Date of appraisal *</span>
                        <input
                          id={fieldDomId("meetingDate")}
                          type="date"
                          className={controlClasses("meetingDate")}
                          value={draft.meetingDate}
                          onChange={(e) => update("meetingDate", e.target.value)}
                          aria-invalid={Boolean(fieldErrorMap.meetingDate)}
                          required
                        />
                        <FieldError message={fieldErrorMap.meetingDate} />
                      </label>
                    </div>
                  </Card>

                  {/* Sticky score bar for Section 3 */}
                  <div className="sticky top-2 z-20 rounded-2xl border border-slate-200 bg-white/95 px-3.5 py-2.5 shadow-md backdrop-blur sm:top-3 sm:px-4 sm:py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                        <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-800 ring-1 ring-blue-200">
                          {ratedCount} / {MANAGEMENT_CORE_AREAS.length} rated
                        </span>
                        <span className="text-xs font-semibold text-slate-900 sm:text-sm">
                          Avg:{" "}
                          <span className="text-blue-800">
                            {averageRating !== null ? `${averageRating.toFixed(2)} / 5.00` : "—"}
                          </span>
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowScaleGuide((v) => !v)}
                        className="text-xs font-semibold text-blue-800 underline underline-offset-4"
                      >
                        {showScaleGuide ? "Hide scale" : "2. Performance rating scale"}
                      </button>
                    </div>
                    {showScaleGuide && (
                      <div className="mt-3 grid gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600 sm:grid-cols-2">
                        {RATING_OPTIONS.map((opt) => (
                          <div key={opt.value} className="rounded-lg bg-slate-50 px-2.5 py-1.5">
                            <span className="font-bold text-slate-900">{opt.label}:</span> {opt.interpretation}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Section 3: 10 Core Management Areas */}
                  <div
                    id={fieldDomId("coreRatings")}
                    tabIndex={-1}
                    className={`rounded-2xl outline-none sm:rounded-3xl ${
                      fieldErrorMap.coreRatings ? "ring-4 ring-rose-200" : ""
                    }`}
                  >
                    <Card
                      title="3. Core Management Performance"
                      subtitle="Rate each area from 1–5 based on the responsibilities of the position and evidence available. Use N/O if not observed."
                    >
                      {fieldErrorMap.coreRatings && (
                        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                          {fieldErrorMap.coreRatings}
                        </div>
                      )}
                      <div className="space-y-3.5 sm:space-y-4">
                        {MANAGEMENT_CORE_AREAS.map((area, index) => {
                          const entry = draft.coreRatings[area.key];
                          const commentVisible = openComments[area.key] || Boolean(entry?.comment);
                          return (
                            <div
                              key={area.key}
                              className="rounded-2xl border border-slate-200 bg-slate-50/50 p-3.5 transition hover:border-slate-300 sm:p-4"
                            >
                              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                                <div className="max-w-xl">
                                  <p className="text-sm font-semibold text-slate-950">
                                    {index + 1}. {area.title}
                                  </p>
                                  <p className="mt-0.5 text-xs leading-5 text-slate-600">{area.description}</p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOpenComments((prev) => ({ ...prev, [area.key]: !commentVisible }))
                                  }
                                  className="self-start py-0.5 text-xs font-semibold text-blue-800 hover:underline"
                                >
                                  {commentVisible ? "Hide evidence" : "+ Brief evidence"}
                                </button>
                              </div>

                              <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6 sm:gap-1.5">
                                {RATING_OPTIONS.map((opt) => {
                                  const selected = entry?.rating === opt.value;
                                  return (
                                    <button
                                      key={opt.value}
                                      type="button"
                                      onClick={() => setCoreRating(area.key, opt.value)}
                                      className={`min-h-[50px] rounded-xl border px-1.5 py-2 text-center transition ${ratingButtonTone(
                                        opt.value,
                                        selected
                                      )}`}
                                    >
                                      <span className="block text-sm font-bold">
                                        {opt.value === "NO" ? "N/O" : opt.value}
                                      </span>
                                      <span className="block truncate text-[10px] font-medium opacity-90">
                                        {opt.shortLabel}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>

                              {commentVisible && (
                                <input
                                  type="text"
                                  className={`mt-3 !bg-white ${controlClasses()}`}
                                  placeholder="Brief evidence / comment"
                                  value={entry?.comment ?? ""}
                                  onChange={(e) => setCoreComment(area.key, e.target.value)}
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </Card>
                  </div>
                </>
              )}

              {/* STEP 2: SECTION 4 PERFORMANCE SUMMARY & SECTION 5 2027 COMMITMENTS */}
              {draft.step === 2 && (
                <>
                  <Card
                    title="4. Performance Summary"
                    subtitle="All 5 fields are compulsory."
                  >
                    <div className="space-y-4">
                      <label className="block">
                        <span className="field-label">Key achievements and contributions in 2026 *</span>
                        <textarea
                          id={fieldDomId("keyAchievements")}
                          rows={2}
                          className={textareaClasses("keyAchievements")}
                          value={draft.summary.keyAchievements}
                          aria-invalid={Boolean(fieldErrorMap.keyAchievements)}
                          required
                          onChange={(e) => {
                            update("summary", { ...draft.summary, keyAchievements: e.target.value });
                            if (e.target.value.trim()) clearFieldError("keyAchievements");
                          }}
                        />
                        <FieldError message={fieldErrorMap.keyAchievements} />
                      </label>

                      <label className="block">
                        <span className="field-label">Major challenges or constraints encountered *</span>
                        <textarea
                          id={fieldDomId("majorChallenges")}
                          rows={2}
                          className={textareaClasses("majorChallenges")}
                          value={draft.summary.majorChallenges}
                          aria-invalid={Boolean(fieldErrorMap.majorChallenges)}
                          required
                          onChange={(e) => {
                            update("summary", { ...draft.summary, majorChallenges: e.target.value });
                            if (e.target.value.trim()) clearFieldError("majorChallenges");
                          }}
                        />
                        <FieldError message={fieldErrorMap.majorChallenges} />
                      </label>

                      <label className="block">
                        <span className="field-label">Areas requiring improvement *</span>
                        <textarea
                          id={fieldDomId("areasForImprovement")}
                          rows={2}
                          className={textareaClasses("areasForImprovement")}
                          value={draft.summary.areasForImprovement}
                          aria-invalid={Boolean(fieldErrorMap.areasForImprovement)}
                          required
                          onChange={(e) => {
                            update("summary", { ...draft.summary, areasForImprovement: e.target.value });
                            if (e.target.value.trim()) clearFieldError("areasForImprovement");
                          }}
                        />
                        <FieldError message={fieldErrorMap.areasForImprovement} />
                      </label>

                      <label className="block">
                        <span className="field-label">Strengths demonstrated *</span>
                        <textarea
                          id={fieldDomId("strengthsDemonstrated")}
                          rows={2}
                          className={textareaClasses("strengthsDemonstrated")}
                          value={draft.summary.strengthsDemonstrated}
                          aria-invalid={Boolean(fieldErrorMap.strengthsDemonstrated)}
                          required
                          onChange={(e) => {
                            update("summary", { ...draft.summary, strengthsDemonstrated: e.target.value });
                            if (e.target.value.trim()) clearFieldError("strengthsDemonstrated");
                          }}
                        />
                        <FieldError message={fieldErrorMap.strengthsDemonstrated} />
                      </label>

                      <label className="block">
                        <span className="field-label">Leadership / management gaps requiring attention *</span>
                        <textarea
                          id={fieldDomId("leadershipGaps")}
                          rows={2}
                          className={textareaClasses("leadershipGaps")}
                          placeholder="Describe specific gaps, or write 'None' if none identified"
                          value={draft.summary.leadershipGaps}
                          aria-invalid={Boolean(fieldErrorMap.leadershipGaps)}
                          required
                          onChange={(e) => {
                            update("summary", { ...draft.summary, leadershipGaps: e.target.value });
                            if (e.target.value.trim()) clearFieldError("leadershipGaps");
                          }}
                        />
                        <FieldError message={fieldErrorMap.leadershipGaps} />
                      </label>
                    </div>
                  </Card>

                  <Card
                    title="5. 2027 Development and Performance Commitments"
                    subtitle="Agree up to 3 priority improvements or objectives for 2027."
                  >
                    <div className="space-y-4">
                      {draft.commitments.map((row, idx) => (
                        <div key={idx} className="rounded-2xl border border-slate-200 bg-slate-50/50 p-3.5 sm:p-4">
                          <div className="mb-3 flex items-center justify-between">
                            <span className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500">
                              Commitment {idx + 1}
                            </span>
                            {draft.commitments.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  update(
                                    "commitments",
                                    draft.commitments.filter((_, i) => i !== idx)
                                  )
                                }
                                className="text-xs font-semibold text-rose-700 hover:underline"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                          <div className="grid gap-3 md:grid-cols-3">
                            <input
                              type="text"
                              className={`!bg-white ${controlClasses()}`}
                              placeholder="Priority improvement / objective"
                              value={row.objective}
                              onChange={(e) => {
                                const next = [...draft.commitments];
                                next[idx] = { ...next[idx], objective: e.target.value };
                                update("commitments", next);
                              }}
                            />
                            <input
                              type="text"
                              className={`!bg-white ${controlClasses()}`}
                              placeholder="Action or support required"
                              value={row.action}
                              onChange={(e) => {
                                const next = [...draft.commitments];
                                next[idx] = { ...next[idx], action: e.target.value };
                                update("commitments", next);
                              }}
                            />
                            <input
                              type="date"
                              className={`!bg-white ${controlClasses()}`}
                              value={row.dueDate}
                              onChange={(e) => {
                                const next = [...draft.commitments];
                                next[idx] = { ...next[idx], dueDate: e.target.value };
                                update("commitments", next);
                              }}
                            />
                          </div>
                        </div>
                      ))}

                      {draft.commitments.length < 3 && (
                        <button
                          type="button"
                          onClick={() => update("commitments", [...draft.commitments, emptyCommitment()])}
                          className="secondary-button min-h-[44px] w-full text-xs sm:w-auto"
                        >
                          + Add 2027 commitment
                        </button>
                      )}
                    </div>
                  </Card>
                </>
              )}

              {/* STEP 3: SECTION 6 OVERALL ASSESSMENT & SECTION 7 ACKNOWLEDGEMENT */}
              {draft.step === 3 && (
                <>
                  <Card
                    title="6. Overall Assessment and Administration Recommendation"
                    subtitle="Select the overall 2026 rating, recommended action, and Administration's overall comment."
                  >
                    {averageRating !== null && (
                      <div className="mb-4 flex flex-col gap-2 rounded-xl bg-blue-50 px-3.5 py-3 text-sm text-blue-900 sm:flex-row sm:items-center sm:justify-between sm:px-4">
                        <span>
                          Section 3 average: <strong>{averageRating.toFixed(2)} / 5.00</strong>
                          {suggestedOverall ? ` (closest to ${ratingLabel(suggestedOverall)})` : ""}
                        </span>
                        {suggestedOverall && draft.overallRating !== suggestedOverall && (
                          <button
                            type="button"
                            onClick={() => update("overallRating", suggestedOverall)}
                            className="min-h-[38px] self-start rounded-lg bg-blue-800 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-900 sm:self-auto"
                          >
                            Use {suggestedOverall}
                          </button>
                        )}
                      </div>
                    )}

                    <div
                      id={fieldDomId("overallRating")}
                      tabIndex={-1}
                      className={`rounded-2xl p-1 outline-none transition ${
                        fieldErrorMap.overallRating ? "bg-rose-50/70 ring-2 ring-rose-400" : ""
                      } ${highlightedField === "overallRating" ? "animate-pulse" : ""}`}
                    >
                      <span className="field-label">Overall rating *</span>
                      <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
                        {overallOptions.map((opt) => {
                          const selected = draft.overallRating === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => update("overallRating", opt.value)}
                              className={`min-h-[48px] rounded-2xl border p-3 text-left transition ${ratingButtonTone(
                                opt.value,
                                selected
                              )}`}
                            >
                              <span className="block text-sm font-bold">{opt.label}</span>
                            </button>
                          );
                        })}
                      </div>
                      <FieldError message={fieldErrorMap.overallRating} />
                    </div>

                    <div className="mt-5">
                      <span className="field-label">Recommended action (tick all that apply)</span>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {MANAGEMENT_RECOMMENDED_ACTIONS.map((act) => {
                          const checked = draft.recommendedActions.includes(act.value);
                          return (
                            <button
                              key={act.value}
                              type="button"
                              onClick={() => toggleRecommendedAction(act.value)}
                              className={`min-h-[40px] rounded-full border px-3.5 py-2 text-xs font-semibold transition ${
                                checked
                                  ? "border-blue-800 bg-blue-800 text-white"
                                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                              }`}
                            >
                              {checked ? "✓ " : "+ "}
                              {act.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <label className="mt-5 block">
                      <span className="field-label">Administration&apos;s overall comment *</span>
                      <textarea
                        id={fieldDomId("overallComment")}
                        rows={3}
                        className={textareaClasses("overallComment")}
                        placeholder="Provide the overall assessment comment and justification"
                        value={draft.overallComment}
                        aria-invalid={Boolean(fieldErrorMap.overallComment)}
                        required
                        onChange={(e) => update("overallComment", e.target.value)}
                      />
                      <FieldError message={fieldErrorMap.overallComment} />
                    </label>
                  </Card>

                  <Card
                    title="7. Appraisal Discussion and Acknowledgement"
                    subtitle="Acknowledgement confirms the discussion took place and that the appraisee had an opportunity to respond. It does not necessarily indicate agreement with every rating."
                  >
                    <label className="block">
                      <span className="field-label">Appraisee&apos;s comments / response (optional)</span>
                      <textarea
                        rows={3}
                        className={`form-control ${TEXTAREA_MOBILE}`}
                        value={draft.appraiseeResponse}
                        onChange={(e) => update("appraiseeResponse", e.target.value)}
                      />
                    </label>

                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                      <label className="block">
                        <span className="field-label">Appraisee name</span>
                        <input
                          type="text"
                          className={controlClasses()}
                          value={draft.appraiseeAckName}
                          onChange={(e) => update("appraiseeAckName", e.target.value)}
                        />
                      </label>
                      <label className="block">
                        <span className="field-label">Appraisee date</span>
                        <input
                          type="date"
                          className={controlClasses()}
                          value={draft.appraiseeAckDate}
                          onChange={(e) => update("appraiseeAckDate", e.target.value)}
                        />
                      </label>

                      <label className="block">
                        <span className="field-label">Director of Administration / Appraiser name *</span>
                        <input
                          id={fieldDomId("appraiserName")}
                          type="text"
                          className={controlClasses("appraiserName")}
                          placeholder="Full name of appraiser"
                          value={draft.appraiserName}
                          aria-invalid={Boolean(fieldErrorMap.appraiserName)}
                          required
                          onChange={(e) => update("appraiserName", e.target.value)}
                        />
                        <FieldError message={fieldErrorMap.appraiserName} />
                      </label>
                      <label className="block">
                        <span className="field-label">Appraiser date</span>
                        <input
                          type="date"
                          className={controlClasses()}
                          value={draft.appraiserAckDate}
                          onChange={(e) => update("appraiserAckDate", e.target.value)}
                        />
                      </label>
                    </div>

                    <div className="mt-5">
                      <label
                        className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 text-sm text-slate-800 transition ${
                          fieldErrorMap.discussionConfirmed
                            ? "border-rose-400 bg-rose-50 ring-4 ring-rose-100"
                            : "border-blue-200 bg-blue-50/70"
                        } ${highlightedField === "discussionConfirmed" ? "animate-pulse" : ""}`}
                      >
                        <input
                          id={fieldDomId("discussionConfirmed")}
                          type="checkbox"
                          className="mt-0.5 h-5 w-5 shrink-0 rounded border-slate-300 text-blue-800"
                          checked={draft.discussionConfirmed}
                          onChange={(e) => update("discussionConfirmed", e.target.checked)}
                          aria-invalid={Boolean(fieldErrorMap.discussionConfirmed)}
                        />
                        <span>
                          <strong>Acknowledgement:</strong> We confirm that this 2026 Management &amp; Administrator
                          appraisal discussion took place and that the appraisee had an opportunity to respond.
                        </span>
                      </label>
                      <FieldError message={fieldErrorMap.discussionConfirmed} />
                    </div>
                  </Card>
                </>
              )}

              {/* Sticky mobile action bar */}
              <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-3.5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(15,23,42,0.08)] backdrop-blur sm:static sm:rounded-2xl sm:border sm:px-5 sm:py-4 sm:shadow-sm">
                <div className="mx-auto flex max-w-4xl items-center justify-between gap-2.5">
                  <button
                    type="button"
                    disabled={draft.step === 1}
                    onClick={() => goToStep(Math.max(1, draft.step - 1))}
                    className="secondary-button min-h-[46px] px-4 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    ← Back
                  </button>

                  <span className="hidden text-xs font-semibold text-slate-500 sm:inline">
                    Step {draft.step} of {STEPS.length}
                  </span>

                  {draft.step < 3 ? (
                    <button
                      type="button"
                      onClick={handleNext}
                      className="primary-button min-h-[46px] flex-1 sm:flex-initial sm:px-6"
                    >
                      Continue →
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={busy}
                      className="primary-button min-h-[46px] flex-1 disabled:opacity-60 sm:flex-initial sm:px-6"
                    >
                      {busy ? "Submitting..." : "Submit Management Appraisal"}
                    </button>
                  )}
                </div>
              </div>
            </form>

            <p className="mt-6 text-center text-xs text-slate-500">
              Confidential management record — share only with authorised persons and store securely in accordance
              with Tanjuriel&apos;s HR and records-management procedures.
            </p>
          </>
        )}
      </div>
    </main>
  );
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <span className="mt-1.5 block text-xs font-medium text-rose-600">{message}</span>;
}

function Card({
  title,
  subtitle,
  children
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:rounded-3xl sm:p-6">
      <div className="mb-4 border-b border-slate-100 pb-3">
        <h2 className="text-base font-semibold text-slate-950 sm:text-lg">{title}</h2>
        {subtitle && <p className="mt-1 text-xs leading-5 text-slate-600 sm:text-sm">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}
