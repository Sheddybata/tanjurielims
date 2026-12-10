"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import {
  SubsidiaryDepartmentFields,
  type OrgDepartment
} from "@/app/components/org-select";
import { AnnualReportViewer } from "@/app/components/annual-report-viewer";
import {
  ACTIVITY_STATUS_OPTIONS,
  ALLOWED_ATTACHMENT_ACCEPT,
  countWords,
  formatFileSize,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENT_FILES,
  STANDARD_OPERATIONAL_AREAS,
  SUGGESTED_FINANCIAL_DESCRIPTIONS,
  type AchievementRow,
  type AnnualReportRecord,
  type ChallengeRow,
  type ComplianceDirectiveRow,
  type FinancialResourceRow,
  type KeyActivityRow,
  type ManagementSupportRow,
  type NextPeriodPlanRow,
  type OperationalAreaRow,
  type RecommendationRow
} from "@/lib/ims/annual-report";
import { downloadAnnualReportPdf } from "@/lib/ims/annual-report-pdf";
import { getSupabaseBrowser, isSupabaseConfigured } from "@/lib/supabase/client";

const DRAFT_STORAGE_KEY = "tanjuriel_annual_report_2026_draft_v1";
const MY_ENTRIES_STORAGE_KEY = "tanjuriel_annual_report_2026_entries_v1";

interface StaffOption {
  id: string;
  fullName: string;
  departmentId: string | null;
  staffNumber: string | null;
  jobTitle: string | null;
  workLocation: string | null;
}

interface SavedEntryPointer {
  referenceCode: string;
  viewPin: string;
  officerName: string;
  designation: string;
  subsidiaryName: string | null;
  submittedAt: string;
}

interface DraftState {
  subsidiaryId: string;
  departmentId: string;
  unitLabel: string;
  staffId: string;
  isUnlistedOfficer: boolean;
  officerName: string;
  designation: string;
  location: string;
  periodCovered: string;
  submissionDate: string;
  submittedTo: string;
  executiveSummary: string;
  keyActivities: KeyActivityRow[];
  achievements: AchievementRow[];
  hasSupervisedStaff: boolean;
  staffPerformanceSummary: string;
  staffIssues: string;
  operationsActivities: OperationalAreaRow[];
  financialResources: FinancialResourceRow[];
  financialNotes: string;
  challenges: ChallengeRow[];
  complianceDirectives: ComplianceDirectiveRow[];
  recommendations: RecommendationRow[];
  nextPeriodPlan: NextPeriodPlanRow[];
  managementSupport: ManagementSupportRow[];
  conclusion: string;
  declarantName: string;
  declarantDesignation: string;
  declarantDate: string;
  declarationConfirmed: boolean;
}

interface ValidationIssue {
  key: string;
  label: string;
  message: string;
  step: number;
  anchorId: string;
}

const STEPS = [
  { id: 1, short: "Details", full: "Details & Executive Summary" },
  { id: 2, short: "Activities", full: "Activities, Achievements & Staff" },
  { id: 3, short: "Ops & Fin.", full: "Operations & Finance" },
  { id: 4, short: "2027 Plan", full: "Challenges, Directives & 2027 Plan" },
  { id: 5, short: "Sign-off", full: "Conclusion, Full Review & Sign-Off" }
];

const CONTROL_MOBILE = "min-h-[46px] text-base sm:text-sm";

function createEmptyDraft(): DraftState {
  const today = new Date().toISOString().slice(0, 10);
  return {
    subsidiaryId: "",
    departmentId: "",
    unitLabel: "",
    staffId: "",
    isUnlistedOfficer: false,
    officerName: "",
    designation: "",
    location: "",
    periodCovered: "January 2026 – December 2026",
    submissionDate: today,
    submittedTo: "Office of the Director of Administration",
    executiveSummary: "",
    keyActivities: [{ activity: "", expectedOutcome: "", status: "Completed", remarks: "" }],
    achievements: [{ target: "", achievement: "", evidence: "", remarks: "" }],
    hasSupervisedStaff: true,
    staffPerformanceSummary: "",
    staffIssues: "",
    operationsActivities: STANDARD_OPERATIONAL_AREAS.map((area) => ({
      area,
      activitiesProgress: "",
      outstandingIssues: ""
    })),
    financialResources: [],
    financialNotes: "",
    challenges: [{ challenge: "", effectOnOperations: "", actionTaken: "", supportRequired: "" }],
    complianceDirectives: [],
    recommendations: [{ gap: "", recommendation: "", expectedOutcome: "" }],
    nextPeriodPlan: [{ activity: "", expectedResult: "", timeline: "", responsiblePerson: "" }],
    managementSupport: [],
    conclusion: "",
    declarantName: "",
    declarantDesignation: "",
    declarantDate: today,
    declarationConfirmed: false
  };
}

/**
 * Auto-growing textarea engineered for typing or pasting long multi-paragraph text on phones & desktops.
 * Includes a live word counter and optional full-screen "Expand" editor modal for long narratives.
 */
function LongTextField({
  id,
  label,
  required,
  value,
  onChange,
  placeholder,
  helper,
  error,
  minRows = 3,
  allowExpand = false
}: {
  id?: string;
  label: string;
  required?: boolean;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  helper?: string;
  error?: string;
  minRows?: number;
  allowExpand?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(el.scrollHeight, minRows * 24 + 20)}px`;
  }, [value, minRows]);

  const words = countWords(value);

  return (
    <div id={id ? `${id}-wrap` : undefined} className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="field-label !mb-0">
          {label} {required && <span className="text-rose-600">*</span>}
        </label>
        <div className="flex items-center gap-2">
          {words > 0 && (
            <span className="text-[11px] font-medium text-slate-400">
              {words} word{words === 1 ? "" : "s"}
            </span>
          )}
          {allowExpand && (
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-0.5 text-[11px] font-semibold text-blue-800 transition hover:bg-blue-100"
            >
              Expand ⤢
            </button>
          )}
        </div>
      </div>

      {helper && <p className="text-xs leading-relaxed text-slate-500">{helper}</p>}

      <textarea
        ref={ref}
        id={id}
        rows={minRows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
        className={`form-control resize-y text-base leading-relaxed sm:text-sm ${
          error ? "!border-rose-500 !ring-4 !ring-rose-100" : ""
        }`}
      />
      {error && <p className="text-xs font-medium text-rose-600">{error}</p>}

      {expanded && (
        <div className="fixed inset-0 z-50 flex flex-col bg-white sm:items-center sm:justify-center sm:bg-slate-950/50 sm:p-6">
          <div className="flex h-full w-full flex-col overflow-hidden bg-white sm:h-[85vh] sm:max-w-3xl sm:rounded-3xl sm:border sm:border-slate-200 sm:shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 sm:px-5">
              <div>
                <p className="text-sm font-semibold text-slate-950">{label}</p>
                <p className="text-xs text-slate-500">
                  Type or paste as much text as needed · {words} word{words === 1 ? "" : "s"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="primary-button !py-1.5 !text-xs"
              >
                Done
              </button>
            </div>
            <textarea
              autoFocus
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder={placeholder}
              className="w-full flex-1 resize-none border-0 p-4 text-base leading-relaxed text-slate-900 focus:outline-none sm:p-5 sm:text-sm"
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default function AnnualReportPage() {
  const [departments, setDepartments] = useState<OrgDepartment[]>([]);
  const [staffList, setStaffList] = useState<StaffOption[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(true);

  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<DraftState>(createEmptyDraft);
  const [draftLoaded, setDraftLoaded] = useState(false);

  // Local Section 6 file attachments
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);

  // Validation & submission
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Submitted confirmation state
  const [submittedRecord, setSubmittedRecord] = useState<AnnualReportRecord | null>(null);
  const [submittedPin, setSubmittedPin] = useState<string | null>(null);
  const [copiedCreds, setCopiedCreds] = useState(false);
  const [viewingSubmitted, setViewingSubmitted] = useState(false);

  // "My Entries" drawer state
  const [myEntriesOpen, setMyEntriesOpen] = useState(false);
  const [savedPointers, setSavedPointers] = useState<SavedEntryPointer[]>([]);
  const [myReports, setMyReports] = useState<AnnualReportRecord[]>([]);
  const [loadingMyReports, setLoadingMyReports] = useState(false);
  const [lookupRef, setLookupRef] = useState("");
  const [lookupPin, setLookupPin] = useState("");
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [activeMyReport, setActiveMyReport] = useState<AnnualReportRecord | null>(null);

  // Signed-in IMS hybrid indicator
  const [imsAccessToken, setImsAccessToken] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/appraisals/options")
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        setDepartments(Array.isArray(data.departments) ? data.departments : []);
        setStaffList(Array.isArray(data.staff) ? data.staff : []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingOptions(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    getSupabaseBrowser()
      .auth.getSession()
      .then(({ data }) => {
        if (data.session?.access_token) {
          setImsAccessToken(data.session.access_token);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    try {
      const rawDraft = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (rawDraft) {
        const parsed = JSON.parse(rawDraft);
        setDraft((prev) => ({
          ...prev,
          ...parsed,
          operationsActivities:
            Array.isArray(parsed.operationsActivities) && parsed.operationsActivities.length > 0
              ? parsed.operationsActivities
              : prev.operationsActivities
        }));
      }
      const rawEntries = localStorage.getItem(MY_ENTRIES_STORAGE_KEY);
      if (rawEntries) {
        const parsedEntries = JSON.parse(rawEntries);
        if (Array.isArray(parsedEntries)) setSavedPointers(parsedEntries);
      }
    } catch {
      // Ignore malformed localStorage
    } finally {
      setDraftLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!draftLoaded || submittedRecord) return;
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // Storage quota full
    }
  }, [draft, draftLoaded, submittedRecord]);

  const subsidiaryLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of departments) {
      if (d.subsidiaryId && d.subsidiaryName) map.set(d.subsidiaryId, d.subsidiaryName);
    }
    return map;
  }, [departments]);

  const departmentLookup = useMemo(() => {
    const map = new Map<string, OrgDepartment>();
    for (const d of departments) map.set(d.id, d);
    return map;
  }, [departments]);

  const filteredStaff = useMemo(() => {
    if (!draft.subsidiaryId) return [];
    const allowedDeptIds = new Set(
      departments
        .filter((d) => d.subsidiaryId === draft.subsidiaryId && (!draft.departmentId || d.id === draft.departmentId))
        .map((d) => d.id)
    );
    return staffList.filter((s) => s.departmentId && allowedDeptIds.has(s.departmentId));
  }, [staffList, departments, draft.subsidiaryId, draft.departmentId]);

  const issueByKey = useMemo(() => {
    const map = new Map<string, ValidationIssue>();
    for (const issue of issues) map.set(issue.key, issue);
    return map;
  }, [issues]);

  const updateDraft = <K extends keyof DraftState>(key: K, value: DraftState[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setIssues((prev) => prev.filter((item) => item.key !== key));
  };

  const handleSelectStaff = (staffId: string) => {
    const chosen = staffList.find((s) => s.id === staffId);
    setDraft((prev) => ({
      ...prev,
      staffId,
      officerName: chosen ? chosen.fullName : prev.officerName,
      designation: chosen?.jobTitle || prev.designation,
      location: chosen?.workLocation || prev.location,
      declarantName: chosen ? chosen.fullName : prev.declarantName,
      declarantDesignation: chosen?.jobTitle || prev.declarantDesignation
    }));
    setIssues((prev) => prev.filter((item) => item.key !== "officerName" && item.key !== "designation"));
  };

  const handleAddFiles = (event: React.ChangeEvent<HTMLInputElement>) => {
    setFileError(null);
    const incoming = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!incoming.length) return;

    const combined = [...selectedFiles];
    for (const file of incoming) {
      if (combined.length >= MAX_ATTACHMENT_FILES) {
        setFileError(`Maximum of ${MAX_ATTACHMENT_FILES} supporting files allowed.`);
        break;
      }
      if (file.size > MAX_ATTACHMENT_BYTES) {
        setFileError(`"${file.name}" is larger than 10 MB. Please upload a smaller file.`);
        continue;
      }
      combined.push(file);
    }
    setSelectedFiles(combined);
  };

  const removeFile = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, idx) => idx !== index));
    setFileError(null);
  };

  const jumpToIssue = (issue: ValidationIssue) => {
    setStep(issue.step);
    setTimeout(() => {
      const target =
        document.getElementById(issue.anchorId) ||
        document.getElementById(`${issue.anchorId}-wrap`);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
        if ("focus" in target && typeof (target as HTMLElement).focus === "function") {
          (target as HTMLElement).focus({ preventScroll: true });
        }
      }
    }, 80);
  };

  const validateAll = (): ValidationIssue[] => {
    const found: ValidationIssue[] = [];
    if (!draft.subsidiaryId) {
      found.push({
        key: "subsidiaryId",
        label: "Directorate / Subsidiary",
        message: "Please select your Directorate or Subsidiary.",
        step: 0,
        anchorId: "ar-subsidiary"
      });
    }
    if (!draft.officerName.trim()) {
      found.push({
        key: "officerName",
        label: "Name of Officer",
        message: "Please select or enter the Name of Officer.",
        step: 0,
        anchorId: "ar-officer"
      });
    }
    if (!draft.designation.trim()) {
      found.push({
        key: "designation",
        label: "Designation",
        message: "Please enter the officer's Designation.",
        step: 0,
        anchorId: "ar-designation"
      });
    }
    if (!draft.executiveSummary.trim()) {
      found.push({
        key: "executiveSummary",
        label: "Section 1: Executive Summary",
        message: "Executive Summary is required.",
        step: 0,
        anchorId: "ar-exec-summary"
      });
    }
    const validActivities = draft.keyActivities.filter(
      (r) => r.activity.trim() || r.expectedOutcome.trim() || r.remarks.trim()
    );
    if (validActivities.length === 0) {
      found.push({
        key: "keyActivities",
        label: "Section 2: Key Activities",
        message: "Enter at least one Key Activity or Assignment.",
        step: 1,
        anchorId: "ar-sec-2"
      });
    }
    const validAchievements = draft.achievements.filter(
      (r) => r.target.trim() || r.achievement.trim() || r.evidence.trim()
    );
    if (validAchievements.length === 0) {
      found.push({
        key: "achievements",
        label: "Section 3: Achievements",
        message: "Enter at least one Achievement or Performance result.",
        step: 1,
        anchorId: "ar-sec-3"
      });
    }
    if (!draft.conclusion.trim()) {
      found.push({
        key: "conclusion",
        label: "Section 12: Conclusion",
        message: "Please provide a concluding statement in Section 12.",
        step: 4,
        anchorId: "ar-conclusion"
      });
    }
    if (!draft.declarationConfirmed) {
      found.push({
        key: "declarationConfirmed",
        label: "Declaration & Sign-Off",
        message: "Tick the Declaration box to confirm accuracy before submitting.",
        step: 4,
        anchorId: "ar-declaration"
      });
    }
    return found;
  };

  const previewRecord: AnnualReportRecord = useMemo(() => {
    const subName = subsidiaryLookup.get(draft.subsidiaryId) ?? null;
    const deptName = departmentLookup.get(draft.departmentId)?.name ?? null;
    return {
      id: "draft-preview",
      reference_code: "DRAFT PREVIEW",
      report_year: 2026,
      reporting_period: "Annual",
      period_covered: draft.periodCovered,
      status: "submitted",
      submitted_by_user_id: null,
      staff_id: draft.staffId || null,
      is_unlisted_officer: draft.isUnlistedOfficer,
      officer_name: draft.officerName || "—",
      designation: draft.designation || "—",
      subsidiary_id: draft.subsidiaryId || null,
      department_id: draft.departmentId || null,
      subsidiary_name: subName,
      department_name: deptName,
      unit_label: draft.unitLabel || null,
      location: draft.location || null,
      submission_date: draft.submissionDate,
      submitted_to: draft.submittedTo,
      executive_summary: draft.executiveSummary,
      key_activities: draft.keyActivities.filter(
        (r) => r.activity.trim() || r.expectedOutcome.trim() || r.remarks.trim()
      ),
      achievements: draft.achievements.filter(
        (r) => r.target.trim() || r.achievement.trim() || r.evidence.trim() || r.remarks.trim()
      ),
      has_supervised_staff: draft.hasSupervisedStaff,
      staff_performance_summary: draft.staffPerformanceSummary || null,
      staff_issues: draft.staffIssues || null,
      operations_activities: draft.operationsActivities,
      financial_resources: draft.financialResources.filter(
        (r) => r.description.trim() || r.amountQuantity.trim() || r.remarks.trim()
      ),
      financial_notes: draft.financialNotes || null,
      attachments: selectedFiles.map((file) => ({
        name: file.name,
        path: "",
        size: file.size,
        contentType: file.type,
        uploadedAt: new Date().toISOString()
      })),
      challenges: draft.challenges.filter(
        (r) =>
          r.challenge.trim() ||
          r.effectOnOperations.trim() ||
          r.actionTaken.trim() ||
          r.supportRequired.trim()
      ),
      compliance_directives: draft.complianceDirectives.filter(
        (r) => r.directive.trim() || r.actionTaken.trim() || r.remarks.trim()
      ),
      recommendations: draft.recommendations.filter(
        (r) => r.gap.trim() || r.recommendation.trim() || r.expectedOutcome.trim()
      ),
      next_period_plan: draft.nextPeriodPlan.filter(
        (r) =>
          r.activity.trim() ||
          r.expectedResult.trim() ||
          r.timeline.trim() ||
          r.responsiblePerson.trim()
      ),
      management_support: draft.managementSupport.filter(
        (r) => r.matter.trim() || r.reason.trim() || r.decisionRequired.trim()
      ),
      conclusion: draft.conclusion,
      declaration_confirmed: draft.declarationConfirmed,
      declarant_name: draft.declarantName || draft.officerName,
      declarant_designation: draft.declarantDesignation || draft.designation,
      declarant_date: draft.declarantDate || draft.submissionDate,
      admin_review: {},
      reviewed_by: null,
      reviewed_at: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
  }, [draft, subsidiaryLookup, departmentLookup, selectedFiles]);

  const handleSubmit = async () => {
    setSubmitError(null);
    const found = validateAll();
    setIssues(found);
    if (found.length > 0) {
      jumpToIssue(found[0]);
      return;
    }

    setSubmitting(true);
    try {
      const subName = subsidiaryLookup.get(draft.subsidiaryId) ?? null;
      const deptName = departmentLookup.get(draft.departmentId)?.name ?? null;
      const payload = {
        ...draft,
        subsidiaryName: subName,
        departmentName: deptName,
        declarantName: draft.declarantName.trim() || draft.officerName.trim(),
        declarantDesignation: draft.declarantDesignation.trim() || draft.designation.trim(),
        declarantDate: draft.declarantDate || draft.submissionDate
      };

      const formData = new FormData();
      formData.append("payload", JSON.stringify(payload));
      for (const file of selectedFiles) {
        formData.append("files", file);
      }

      const headers: Record<string, string> = {};
      if (imsAccessToken) {
        headers.Authorization = `Bearer ${imsAccessToken}`;
      }

      const response = await fetch("/api/annual-reports", {
        method: "POST",
        headers,
        body: formData
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Could not submit your annual report.");
      }

      const report = result.report as AnnualReportRecord;
      const pin = String(result.viewPin || "");
      setSubmittedRecord(report);
      setSubmittedPin(pin);
      setViewingSubmitted(false);

      const nextPointer: SavedEntryPointer = {
        referenceCode: report.reference_code,
        viewPin: pin,
        officerName: report.officer_name,
        designation: report.designation,
        subsidiaryName: report.subsidiary_name,
        submittedAt: report.created_at
      };
      setSavedPointers((prev) => {
        const updated = [nextPointer, ...prev.filter((p) => p.referenceCode !== nextPointer.referenceCode)].slice(0, 20);
        try {
          localStorage.setItem(MY_ENTRIES_STORAGE_KEY, JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });

      try {
        localStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // ignore
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Could not submit your annual report.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartFresh = () => {
    if (!window.confirm("Clear this draft and start a new 2026 Annual Report?")) return;
    setDraft(createEmptyDraft());
    setSelectedFiles([]);
    setIssues([]);
    setSubmitError(null);
    setStep(0);
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const openMyEntries = async () => {
    setMyEntriesOpen(true);
    setActiveMyReport(null);
    setLookupError(null);
    if (savedPointers.length === 0) return;
    setLoadingMyReports(true);
    try {
      const response = await fetch("/api/annual-reports/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entries: savedPointers })
      });
      const data = await response.json();
      if (response.ok && Array.isArray(data.reports)) {
        setMyReports(data.reports);
      }
    } catch {
      // ignore offline
    } finally {
      setLoadingMyReports(false);
    }
  };

  const handleManualLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError(null);
    setLookupBusy(true);
    try {
      const response = await fetch("/api/annual-reports/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ referenceCode: lookupRef, viewPin: lookupPin })
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Could not find report.");
      }
      const report = data.report as AnnualReportRecord;
      setActiveMyReport(report);
      const pointer: SavedEntryPointer = {
        referenceCode: report.reference_code,
        viewPin: lookupPin.trim(),
        officerName: report.officer_name,
        designation: report.designation,
        subsidiaryName: report.subsidiary_name,
        submittedAt: report.created_at
      };
      setSavedPointers((prev) => {
        const updated = [pointer, ...prev.filter((p) => p.referenceCode !== pointer.referenceCode)].slice(0, 20);
        try {
          localStorage.setItem(MY_ENTRIES_STORAGE_KEY, JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });
      setMyReports((prev) => [report, ...prev.filter((r) => r.id !== report.id)]);
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : "Could not find report.");
    } finally {
      setLookupBusy(false);
    }
  };

  const progressPercent = ((step + 1) / STEPS.length) * 100;

  return (
    <main className="min-h-screen overflow-x-clip bg-[linear-gradient(180deg,#f8fafc_0%,#eef2ff_42%,#f8fafc_100%)] pb-28 sm:pb-16">
      <div className="mx-auto max-w-4xl px-3.5 py-5 sm:px-6 lg:py-10">
        {/* Header — unified with /appraisal and /appraisal/management */}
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
                Annual Management &amp; Administrative Report
              </h1>
              <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
                2026 Annual Performance Return · Confidential
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 sm:justify-end">
            {!submittedRecord && (
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                Auto-saved
              </span>
            )}
            <button
              type="button"
              onClick={openMyEntries}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-blue-800 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-900"
            >
              My Entries
              {savedPointers.length > 0 && (
                <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {savedPointers.length}
                </span>
              )}
            </button>
            {!submittedRecord && (
              <button
                type="button"
                onClick={handleStartFresh}
                className="py-1 text-xs font-semibold text-slate-500 underline-offset-4 hover:text-slate-800 hover:underline"
              >
                Start fresh
              </button>
            )}
          </div>
        </header>

        {submittedRecord ? (
          <div className="space-y-4">
            <section className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm sm:rounded-3xl sm:p-8">
              <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold uppercase tracking-[0.14em] text-emerald-800 ring-1 ring-emerald-200">
                Submitted securely
              </div>
              <h2 className="mt-3 text-xl font-semibold text-slate-950 sm:text-2xl">
                2026 Annual Report recorded for {submittedRecord.officer_name}
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Your report has been logged with the Office of Administration. Save your Reference Code
                and 4-digit View PIN below to reopen your report or view Management Review remarks anytime.
              </p>

              <div className="mt-5 grid gap-3 rounded-2xl bg-slate-50 p-4 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
                    Reference Code
                  </p>
                  <p className="mt-1 break-all font-mono font-semibold text-slate-900">
                    {submittedRecord.reference_code}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
                    Private View PIN
                  </p>
                  <p className="mt-1 font-mono text-base font-bold text-blue-800">
                    {submittedPin || "—"}
                  </p>
                </div>
              </div>

              <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:gap-3">
                <button
                  type="button"
                  onClick={() => downloadAnnualReportPdf(submittedRecord)}
                  className="primary-button min-h-[46px] w-full sm:w-auto"
                >
                  Download PDF copy
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const text = `Tanjuriel 2026 Annual Report\nReference: ${submittedRecord.reference_code}\nView PIN: ${submittedPin}`;
                    try {
                      await navigator.clipboard.writeText(text);
                      setCopiedCreds(true);
                      setTimeout(() => setCopiedCreds(false), 2400);
                    } catch {
                      window.prompt("Copy your receipt details:", text);
                    }
                  }}
                  className="secondary-button min-h-[46px] w-full sm:w-auto"
                >
                  {copiedCreds ? "✓ Reference & PIN Copied" : "Copy Reference & PIN"}
                </button>
                <button
                  type="button"
                  onClick={() => setViewingSubmitted((prev) => !prev)}
                  className="secondary-button min-h-[46px] w-full sm:w-auto"
                >
                  {viewingSubmitted ? "Hide My Entries" : "View My Submitted Entries"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSubmittedRecord(null);
                    setSubmittedPin(null);
                    setDraft(createEmptyDraft());
                    setSelectedFiles([]);
                    setStep(0);
                  }}
                  className="secondary-button min-h-[46px] w-full sm:w-auto"
                >
                  Submit another report
                </button>
              </div>
            </section>

            {viewingSubmitted && <AnnualReportViewer report={submittedRecord} />}
          </div>
        ) : (
          <>
            {/* Compact 5-step Stepper — mobile-optimized so zero labels are cut off */}
            <div className="mb-5 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:mb-6 sm:p-4">
              {/* Mobile View: Full readable active step title + 5 numbered tap buttons */}
              <div className="sm:hidden">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-blue-800">
                      Step {step + 1} of {STEPS.length}
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-slate-950">
                      {STEPS[step].full}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-800">
                    {Math.round(progressPercent)}%
                  </span>
                </div>

                <nav aria-label="Report steps" className="mt-3 grid grid-cols-5 gap-2">
                  {STEPS.map((item, idx) => {
                    const active = idx === step;
                    const completed = idx < step;
                    const stepHasIssues = issues.some((iss) => iss.step === idx);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-label={`Step ${item.id}: ${item.full}`}
                        onClick={() => {
                          setStep(idx);
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        className={`flex min-h-[40px] items-center justify-center rounded-xl text-xs font-bold transition ${
                          active
                            ? "bg-blue-800 text-white shadow-sm"
                            : stepHasIssues
                              ? "bg-rose-50 text-rose-800 ring-1 ring-rose-300"
                              : completed
                                ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"
                                : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {completed && !stepHasIssues ? "✓" : item.id}
                      </button>
                    );
                  })}
                </nav>
              </div>

              {/* Tablet / Desktop View: Full 5-column labeled step cards */}
              <nav aria-label="Report steps desktop" className="hidden grid-cols-5 gap-2 sm:grid">
                {STEPS.map((item, idx) => {
                  const active = idx === step;
                  const completed = idx < step;
                  const stepHasIssues = issues.some((iss) => iss.step === idx);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setStep(idx);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className={`rounded-xl px-3 py-2.5 text-left transition ${
                        active
                          ? "bg-blue-800 text-white shadow-sm"
                          : stepHasIssues
                            ? "bg-rose-50 text-rose-900 ring-1 ring-rose-300"
                            : completed
                              ? "bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200 hover:bg-emerald-100"
                              : "bg-slate-50 text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      <span className="block text-[11px] font-semibold opacity-80">
                        Step {item.id} of 5
                      </span>
                      <span className="mt-0.5 block text-xs font-semibold">
                        {item.short}
                      </span>
                    </button>
                  );
                })}
              </nav>

              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-blue-700 transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            {/* Validation Summary Banner */}
            {issues.length > 0 && (
              <div
                role="alert"
                className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-900 shadow-sm"
              >
                <p className="font-semibold">
                  {issues.length === 1
                    ? "1 required section needs your attention:"
                    : `${issues.length} required sections need your attention:`}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {issues.map((issue) => (
                    <button
                      key={issue.key}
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

            {submitError && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
                {submitError}
              </div>
            )}

            <div className="space-y-5 sm:space-y-6">
              {/* ==================== STEP 1: DETAILS & EXECUTIVE SUMMARY ==================== */}
              {step === 0 && (
                <>
                  <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                    <div className="border-b border-slate-100 pb-3">
                      <h2 className="text-base font-semibold text-slate-950 sm:text-lg">
                        Officer &amp; Unit Information
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
                        Your entries save automatically on this device. You can type or paste long text directly from Word or WhatsApp.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="sm:col-span-2">
                        {loadingOptions ? (
                          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-500">
                            Loading subsidiaries and units...
                          </div>
                        ) : (
                          <SubsidiaryDepartmentFields
                            departments={departments}
                            subsidiaryId={draft.subsidiaryId}
                            departmentId={draft.departmentId}
                            onSubsidiaryId={(nextId) => {
                              updateDraft("subsidiaryId", nextId);
                              updateDraft("departmentId", "");
                              updateDraft("staffId", "");
                            }}
                            onDepartmentId={(nextDept) => {
                              updateDraft("departmentId", nextDept);
                              updateDraft("staffId", "");
                            }}
                            departmentOptional
                            subsidiaryInputId="ar-subsidiary"
                            subsidiaryError={issueByKey.get("subsidiaryId")?.message}
                            controlClassName={`form-control ${CONTROL_MOBILE}`}
                          />
                        )}
                      </div>

                      {/* Officer Name */}
                      <div className="space-y-1.5 sm:col-span-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label htmlFor="ar-officer" className="field-label !mb-0">
                            Name of Officer <span className="text-rose-600">*</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              const next = !draft.isUnlistedOfficer;
                              updateDraft("isUnlistedOfficer", next);
                              if (next) updateDraft("staffId", "");
                            }}
                            className="text-xs font-semibold text-blue-800 underline underline-offset-2 hover:text-blue-900"
                          >
                            {draft.isUnlistedOfficer
                              ? "Pick from staff list instead"
                              : "Not on the system? Type name"}
                          </button>
                        </div>

                        {!draft.isUnlistedOfficer ? (
                          <select
                            id="ar-officer"
                            value={draft.staffId}
                            disabled={!draft.subsidiaryId || loadingOptions}
                            onChange={(e) => handleSelectStaff(e.target.value)}
                            className={`form-control ${CONTROL_MOBILE} disabled:bg-slate-100 disabled:text-slate-500 ${
                              issueByKey.has("officerName") ? "!border-rose-500 !ring-4 !ring-rose-100" : ""
                            }`}
                          >
                            <option value="">
                              {!draft.subsidiaryId
                                ? "Select a subsidiary first"
                                : filteredStaff.length === 0
                                  ? "No staff listed here — click 'Not on the system? Type name'"
                                  : "Select officer name"}
                            </option>
                            {filteredStaff.map((person) => (
                              <option key={person.id} value={person.id}>
                                {person.fullName}
                                {person.jobTitle ? ` — ${person.jobTitle}` : ""}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            id="ar-officer"
                            type="text"
                            value={draft.officerName}
                            onChange={(e) => {
                              updateDraft("officerName", e.target.value);
                              if (!draft.declarantName) updateDraft("declarantName", e.target.value);
                            }}
                            placeholder="Enter full name of reporting officer"
                            className={`form-control ${CONTROL_MOBILE} ${
                              issueByKey.has("officerName") ? "!border-rose-500 !ring-4 !ring-rose-100" : ""
                            }`}
                          />
                        )}
                        {issueByKey.get("officerName") && (
                          <p className="text-xs font-medium text-rose-600">
                            {issueByKey.get("officerName")?.message}
                          </p>
                        )}
                      </div>

                      <div>
                        <label htmlFor="ar-designation" className="field-label">
                          Designation <span className="text-rose-600">*</span>
                        </label>
                        <input
                          id="ar-designation"
                          type="text"
                          value={draft.designation}
                          onChange={(e) => updateDraft("designation", e.target.value)}
                          placeholder="e.g. Principal / General Manager / Head of Unit"
                          className={`form-control ${CONTROL_MOBILE} ${
                            issueByKey.has("designation") ? "!border-rose-500 !ring-4 !ring-rose-100" : ""
                          }`}
                        />
                        {issueByKey.get("designation") && (
                          <p className="mt-1 text-xs font-medium text-rose-600">
                            {issueByKey.get("designation")?.message}
                          </p>
                        )}
                      </div>

                      <div>
                        <label htmlFor="ar-unit" className="field-label">
                          Specific Unit / Campus / School (optional)
                        </label>
                        <input
                          id="ar-unit"
                          type="text"
                          value={draft.unitLabel}
                          onChange={(e) => updateDraft("unitLabel", e.target.value)}
                          placeholder="e.g. Secondary Section / Farm Operations"
                          className={`form-control ${CONTROL_MOBILE}`}
                        />
                      </div>

                      <div>
                        <label htmlFor="ar-location" className="field-label">
                          Location
                        </label>
                        <input
                          id="ar-location"
                          type="text"
                          value={draft.location}
                          onChange={(e) => updateDraft("location", e.target.value)}
                          placeholder="e.g. Jalingo / Abuja / HQ"
                          className={`form-control ${CONTROL_MOBILE}`}
                        />
                      </div>

                      <div>
                        <label htmlFor="ar-period" className="field-label">
                          Period Covered (Annual 2026)
                        </label>
                        <input
                          id="ar-period"
                          type="text"
                          value={draft.periodCovered}
                          onChange={(e) => updateDraft("periodCovered", e.target.value)}
                          placeholder="January 2026 – December 2026"
                          className={`form-control ${CONTROL_MOBILE}`}
                        />
                      </div>

                      <div>
                        <label htmlFor="ar-date" className="field-label">
                          Date of Submission
                        </label>
                        <input
                          id="ar-date"
                          type="date"
                          value={draft.submissionDate}
                          onChange={(e) => updateDraft("submissionDate", e.target.value)}
                          className={`form-control ${CONTROL_MOBILE}`}
                        />
                      </div>

                      <div>
                        <label htmlFor="ar-submitted-to" className="field-label">
                          Submitted To
                        </label>
                        <input
                          id="ar-submitted-to"
                          type="text"
                          value={draft.submittedTo}
                          onChange={(e) => updateDraft("submittedTo", e.target.value)}
                          placeholder="Office of the Director of Administration"
                          className={`form-control ${CONTROL_MOBILE}`}
                        />
                      </div>
                    </div>
                  </section>

                  {/* Section 1: Executive Summary */}
                  <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                    <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
                      <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-lg bg-blue-800 px-1.5 text-xs font-bold text-white">
                        1
                      </span>
                      <h2 className="text-base font-semibold text-slate-950 sm:text-lg">
                        Executive Summary
                      </h2>
                    </div>
                    <LongTextField
                      id="ar-exec-summary"
                      label="Overview of 2026 activities, results, challenges & matters for Management"
                      required
                      minRows={6}
                      allowExpand
                      value={draft.executiveSummary}
                      onChange={(next) => updateDraft("executiveSummary", next)}
                      helper="Provide an overview of your unit's activities and performance during 2026. You can type or paste multi-paragraph text — tap 'Expand ⤢' for a full-screen editor."
                      placeholder="Type or paste your Executive Summary here..."
                      error={issueByKey.get("executiveSummary")?.message}
                    />
                  </section>
                </>
              )}

              {/* ==================== STEP 2: ACTIVITIES, ACHIEVEMENTS & STAFF ==================== */}
              {step === 1 && (
                <>
                  {/* Section 2 */}
                  <section
                    id="ar-sec-2"
                    className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
                  >
                    <div className="border-b border-slate-100 pb-3">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-lg bg-blue-800 px-1.5 text-xs font-bold text-white">
                          2
                        </span>
                        <h2 className="text-base font-semibold text-slate-950 sm:text-lg">
                          Key Activities and Assignments Undertaken <span className="text-rose-600">*</span>
                        </h2>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        Major activities, projects, assignments and responsibilities handled during 2026.
                      </p>
                      {issueByKey.get("keyActivities") && (
                        <p className="mt-1.5 text-xs font-semibold text-rose-600">
                          {issueByKey.get("keyActivities")?.message}
                        </p>
                      )}
                    </div>

                    <div className="space-y-3">
                      {draft.keyActivities.map((row, idx) => (
                        <div key={idx} className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-blue-800">Activity #{idx + 1}</span>
                            {draft.keyActivities.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateDraft(
                                    "keyActivities",
                                    draft.keyActivities.filter((_, i) => i !== idx)
                                  )
                                }
                                className="text-xs font-semibold text-rose-600 hover:underline"
                              >
                                Remove
                              </button>
                            )}
                          </div>

                          <LongTextField
                            label="Activity / Assignment"
                            minRows={2}
                            value={row.activity}
                            onChange={(val) =>
                              updateDraft(
                                "keyActivities",
                                draft.keyActivities.map((item, i) =>
                                  i === idx ? { ...item, activity: val } : item
                                )
                              )
                            }
                            placeholder="Describe the activity, project, or assignment..."
                          />

                          <LongTextField
                            label="Expected Outcome"
                            minRows={2}
                            value={row.expectedOutcome}
                            onChange={(val) =>
                              updateDraft(
                                "keyActivities",
                                draft.keyActivities.map((item, i) =>
                                  i === idx ? { ...item, expectedOutcome: val } : item
                                )
                              )
                            }
                            placeholder="What outcome or deliverable was expected?"
                          />

                          <div>
                            <p className="field-label">Status</p>
                            <div className="grid grid-cols-3 gap-2">
                              {ACTIVITY_STATUS_OPTIONS.map((opt) => {
                                const active = row.status === opt;
                                return (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() =>
                                      updateDraft(
                                        "keyActivities",
                                        draft.keyActivities.map((item, i) =>
                                          i === idx ? { ...item, status: opt } : item
                                        )
                                      )
                                    }
                                    className={`min-h-[42px] rounded-xl border text-xs font-semibold transition ${
                                      active
                                        ? "border-blue-800 bg-blue-800 text-white shadow-sm"
                                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                                    }`}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <LongTextField
                            label="Remarks"
                            minRows={2}
                            value={row.remarks}
                            onChange={(val) =>
                              updateDraft(
                                "keyActivities",
                                draft.keyActivities.map((item, i) =>
                                  i === idx ? { ...item, remarks: val } : item
                                )
                              )
                            }
                            placeholder="Additional context or progress notes..."
                          />
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        updateDraft("keyActivities", [
                          ...draft.keyActivities,
                          { activity: "", expectedOutcome: "", status: "Completed", remarks: "" }
                        ])
                      }
                      className="min-h-[44px] w-full rounded-xl border border-dashed border-blue-300 bg-blue-50/50 px-4 py-2 text-xs font-semibold text-blue-800 transition hover:bg-blue-50"
                    >
                      + Add another activity / assignment
                    </button>
                  </section>

                  {/* Section 3 */}
                  <section
                    id="ar-sec-3"
                    className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
                  >
                    <div className="border-b border-slate-100 pb-3">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-lg bg-blue-800 px-1.5 text-xs font-bold text-white">
                          3
                        </span>
                        <h2 className="text-base font-semibold text-slate-950 sm:text-lg">
                          Achievements and Performance <span className="text-rose-600">*</span>
                        </h2>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        Measurable achievements, targets met, milestones reached, service-delivery or revenue improvements.
                      </p>
                      {issueByKey.get("achievements") && (
                        <p className="mt-1.5 text-xs font-semibold text-rose-600">
                          {issueByKey.get("achievements")?.message}
                        </p>
                      )}
                    </div>

                    <div className="space-y-3">
                      {draft.achievements.map((row, idx) => (
                        <div key={idx} className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-blue-800">Achievement #{idx + 1}</span>
                            {draft.achievements.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateDraft(
                                    "achievements",
                                    draft.achievements.filter((_, i) => i !== idx)
                                  )
                                }
                                className="text-xs font-semibold text-rose-600 hover:underline"
                              >
                                Remove
                              </button>
                            )}
                          </div>

                          <LongTextField
                            label="Target / Objective"
                            minRows={2}
                            value={row.target}
                            onChange={(val) =>
                              updateDraft(
                                "achievements",
                                draft.achievements.map((item, i) => (i === idx ? { ...item, target: val } : item))
                              )
                            }
                            placeholder="What target or objective was set?"
                          />
                          <LongTextField
                            label="Achievement / Result"
                            minRows={2}
                            value={row.achievement}
                            onChange={(val) =>
                              updateDraft(
                                "achievements",
                                draft.achievements.map((item, i) =>
                                  i === idx ? { ...item, achievement: val } : item
                                )
                              )
                            }
                            placeholder="What measurable result was achieved?"
                          />
                          <LongTextField
                            label="Evidence or Measurement"
                            minRows={2}
                            value={row.evidence}
                            onChange={(val) =>
                              updateDraft(
                                "achievements",
                                draft.achievements.map((item, i) => (i === idx ? { ...item, evidence: val } : item))
                              )
                            }
                            placeholder="Figures, percentages, completed records, or verifiable proof..."
                          />
                          <LongTextField
                            label="Remarks"
                            minRows={2}
                            value={row.remarks}
                            onChange={(val) =>
                              updateDraft(
                                "achievements",
                                draft.achievements.map((item, i) => (i === idx ? { ...item, remarks: val } : item))
                              )
                            }
                            placeholder="Optional remarks..."
                          />
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        updateDraft("achievements", [
                          ...draft.achievements,
                          { target: "", achievement: "", evidence: "", remarks: "" }
                        ])
                      }
                      className="min-h-[44px] w-full rounded-xl border border-dashed border-blue-300 bg-blue-50/50 px-4 py-2 text-xs font-semibold text-blue-800 transition hover:bg-blue-50"
                    >
                      + Add another achievement
                    </button>
                  </section>

                  {/* Section 4 */}
                  <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                      <div>
                        <div className="flex items-center gap-2.5">
                          <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-lg bg-blue-800 px-1.5 text-xs font-bold text-white">
                            4
                          </span>
                          <h2 className="text-base font-semibold text-slate-950 sm:text-lg">
                            Staff and Personnel Management
                          </h2>
                        </div>
                        <p className="mt-1 text-xs text-slate-600">
                          For officers with staff under their supervision: strength, attendance, punctuality, discipline, team performance, welfare, training needs, and personnel issues.
                        </p>
                      </div>
                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
                        <input
                          type="checkbox"
                          checked={!draft.hasSupervisedStaff}
                          onChange={(e) => updateDraft("hasSupervisedStaff", !e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 accent-blue-800"
                        />
                        N/A (no staff supervised)
                      </label>
                    </div>

                    {draft.hasSupervisedStaff && (
                      <div className="space-y-4">
                        <LongTextField
                          id="ar-staff-summary"
                          label="Staff Performance Summary"
                          minRows={4}
                          allowExpand
                          value={draft.staffPerformanceSummary}
                          onChange={(val) => updateDraft("staffPerformanceSummary", val)}
                          placeholder="Report on staff strength, attendance, punctuality, discipline, team commitment, and training needs..."
                        />
                        <LongTextField
                          id="ar-staff-issues"
                          label="Staff Issues Requiring Attention"
                          minRows={3}
                          allowExpand
                          value={draft.staffIssues}
                          onChange={(val) => updateDraft("staffIssues", val)}
                          placeholder="Highlight welfare concerns, disciplinary matters, vacancies, or personnel issues requiring Management intervention..."
                        />
                      </div>
                    )}
                  </section>
                </>
              )}

              {/* ==================== STEP 3: OPERATIONS & FINANCE ==================== */}
              {step === 2 && (
                <>
                  {/* Section 5 */}
                  <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                    <div className="border-b border-slate-100 pb-3">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-lg bg-blue-800 px-1.5 text-xs font-bold text-white">
                          5
                        </span>
                        <h2 className="text-base font-semibold text-slate-950 sm:text-lg">
                          Operational and Administrative Activities
                        </h2>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        All 6 standard administrative areas from the template are pre-loaded below. Fill in the areas relevant to your unit.
                      </p>
                    </div>

                    <div className="space-y-3">
                      {draft.operationsActivities.map((row, idx) => (
                        <div key={idx} className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4">
                          <div className="flex items-center justify-between gap-2">
                            {idx < STANDARD_OPERATIONAL_AREAS.length ? (
                              <p className="text-xs font-bold text-blue-800">
                                {idx + 1}. {row.area}
                              </p>
                            ) : (
                              <input
                                type="text"
                                value={row.area}
                                onChange={(e) =>
                                  updateDraft(
                                    "operationsActivities",
                                    draft.operationsActivities.map((item, i) =>
                                      i === idx ? { ...item, area: e.target.value } : item
                                    )
                                  )
                                }
                                placeholder="Custom operational area"
                                className="form-control !py-2 !text-xs font-bold"
                              />
                            )}
                            {idx >= STANDARD_OPERATIONAL_AREAS.length && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateDraft(
                                    "operationsActivities",
                                    draft.operationsActivities.filter((_, i) => i !== idx)
                                  )
                                }
                                className="text-xs font-semibold text-rose-600 hover:underline"
                              >
                                Remove
                              </button>
                            )}
                          </div>

                          <LongTextField
                            label="Activities / Progress"
                            minRows={2}
                            value={row.activitiesProgress}
                            onChange={(val) =>
                              updateDraft(
                                "operationsActivities",
                                draft.operationsActivities.map((item, i) =>
                                  i === idx ? { ...item, activitiesProgress: val } : item
                                )
                              )
                            }
                            placeholder={`Summarize 2026 progress under ${row.area || "this area"}...`}
                          />

                          <LongTextField
                            label="Outstanding Issues"
                            minRows={2}
                            value={row.outstandingIssues}
                            onChange={(val) =>
                              updateDraft(
                                "operationsActivities",
                                draft.operationsActivities.map((item, i) =>
                                  i === idx ? { ...item, outstandingIssues: val } : item
                                )
                              )
                            }
                            placeholder="Any pending issues or gaps (leave blank if none)..."
                          />
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        updateDraft("operationsActivities", [
                          ...draft.operationsActivities,
                          { area: "", activitiesProgress: "", outstandingIssues: "" }
                        ])
                      }
                      className="min-h-[44px] w-full rounded-xl border border-dashed border-blue-300 bg-blue-50/50 px-4 py-2 text-xs font-semibold text-blue-800 transition hover:bg-blue-50"
                    >
                      + Add another operational area
                    </button>
                  </section>

                  {/* Section 6 */}
                  <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                    <div className="border-b border-slate-100 pb-3">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-lg bg-blue-800 px-1.5 text-xs font-bold text-white">
                          6
                        </span>
                        <h2 className="text-base font-semibold text-slate-950 sm:text-lg">
                          Financial and Resource Management
                        </h2>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        Where applicable, summarize financial and material resources managed in 2026. Tap any suggested line below to add it quickly, and attach supporting financial records if needed.
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {SUGGESTED_FINANCIAL_DESCRIPTIONS.map((desc) => (
                        <button
                          key={desc}
                          type="button"
                          onClick={() =>
                            updateDraft("financialResources", [
                              ...draft.financialResources,
                              { description: desc, amountQuantity: "", remarks: "" }
                            ])
                          }
                          className="rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-1.5 text-xs font-semibold text-blue-900 transition hover:bg-blue-100"
                        >
                          + {desc}
                        </button>
                      ))}
                    </div>

                    {draft.financialResources.length > 0 && (
                      <div className="space-y-3">
                        {draft.financialResources.map((row, idx) => (
                          <div key={idx} className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-blue-800">Financial Line #{idx + 1}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateDraft(
                                    "financialResources",
                                    draft.financialResources.filter((_, i) => i !== idx)
                                  )
                                }
                                className="text-xs font-semibold text-rose-600 hover:underline"
                              >
                                Remove
                              </button>
                            </div>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              <div>
                                <label className="field-label">Description</label>
                                <input
                                  type="text"
                                  value={row.description}
                                  onChange={(e) =>
                                    updateDraft(
                                      "financialResources",
                                      draft.financialResources.map((item, i) =>
                                        i === idx ? { ...item, description: e.target.value } : item
                                      )
                                    )
                                  }
                                  placeholder="e.g. Approved Budget / Expenditure"
                                  className={`form-control ${CONTROL_MOBILE}`}
                                />
                              </div>
                              <div>
                                <label className="field-label">Amount / Quantity</label>
                                <input
                                  type="text"
                                  value={row.amountQuantity}
                                  onChange={(e) =>
                                    updateDraft(
                                      "financialResources",
                                      draft.financialResources.map((item, i) =>
                                        i === idx ? { ...item, amountQuantity: e.target.value } : item
                                      )
                                    )
                                  }
                                  placeholder="e.g. NGN 4,500,000 / 12 units"
                                  className={`form-control ${CONTROL_MOBILE}`}
                                />
                              </div>
                            </div>
                            <LongTextField
                              label="Remarks"
                              minRows={2}
                              value={row.remarks}
                              onChange={(val) =>
                                updateDraft(
                                  "financialResources",
                                  draft.financialResources.map((item, i) =>
                                    i === idx ? { ...item, remarks: val } : item
                                  )
                                )
                              }
                              placeholder="Verification details, variance notes, or context..."
                            />
                          </div>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        updateDraft("financialResources", [
                          ...draft.financialResources,
                          { description: "", amountQuantity: "", remarks: "" }
                        ])
                      }
                      className="min-h-[44px] w-full rounded-xl border border-dashed border-blue-300 bg-blue-50/50 px-4 py-2 text-xs font-semibold text-blue-800 transition hover:bg-blue-50"
                    >
                      + Add financial / resource item
                    </button>

                    <LongTextField
                      label="Additional Financial & Resource Summary (optional)"
                      minRows={3}
                      allowExpand
                      value={draft.financialNotes}
                      onChange={(val) => updateDraft("financialNotes", val)}
                      placeholder="Optional narrative summary on budget utilization, revenue, or material resources..."
                    />

                    {/* Optional Supporting File Upload */}
                    <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-slate-900">
                            Attach Supporting Financial Records (optional)
                          </p>
                          <p className="text-[11px] text-slate-500">
                            PDF, Excel (.xls/.xlsx/.csv), Word, or images · Up to {MAX_ATTACHMENT_FILES} files, 10 MB each.
                          </p>
                        </div>
                        <label className="primary-button cursor-pointer !py-2 !text-xs">
                          + Attach file
                          <input
                            type="file"
                            multiple
                            accept={ALLOWED_ATTACHMENT_ACCEPT}
                            onChange={handleAddFiles}
                            className="sr-only"
                          />
                        </label>
                      </div>

                      {fileError && <p className="text-xs font-semibold text-rose-600">{fileError}</p>}

                      {selectedFiles.length > 0 && (
                        <div className="space-y-2">
                          {selectedFiles.map((file, idx) => (
                            <div
                              key={`${file.name}-${idx}`}
                              className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-slate-800">{file.name}</p>
                                <p className="text-[11px] text-slate-500">{formatFileSize(file.size)}</p>
                              </div>
                              <button
                                type="button"
                                onClick={() => removeFile(idx)}
                                className="shrink-0 text-xs font-semibold text-rose-600 hover:underline"
                              >
                                Remove
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </section>
                </>
              )}

              {/* ==================== STEP 4: CHALLENGES, COMPLIANCE & 2027 PLAN ==================== */}
              {step === 3 && (
                <>
                  {/* Section 7 */}
                  <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                    <div className="border-b border-slate-100 pb-3">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-lg bg-blue-800 px-1.5 text-xs font-bold text-white">
                          7
                        </span>
                        <h2 className="text-base font-semibold text-slate-950 sm:text-lg">
                          Challenges and Constraints
                        </h2>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        Major challenges affecting performance in 2026, their operational effect, action taken, and support needed.
                      </p>
                    </div>

                    <div className="space-y-3">
                      {draft.challenges.map((row, idx) => (
                        <div key={idx} className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-blue-800">Challenge #{idx + 1}</span>
                            {draft.challenges.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateDraft("challenges", draft.challenges.filter((_, i) => i !== idx))
                                }
                                className="text-xs font-semibold text-rose-600 hover:underline"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                          <LongTextField
                            label="Challenge Identified"
                            minRows={2}
                            value={row.challenge}
                            onChange={(val) =>
                              updateDraft(
                                "challenges",
                                draft.challenges.map((item, i) => (i === idx ? { ...item, challenge: val } : item))
                              )
                            }
                            placeholder="Describe the challenge or constraint..."
                          />
                          <LongTextField
                            label="Effect on Operations"
                            minRows={2}
                            value={row.effectOnOperations}
                            onChange={(val) =>
                              updateDraft(
                                "challenges",
                                draft.challenges.map((item, i) =>
                                  i === idx ? { ...item, effectOnOperations: val } : item
                                )
                              )
                            }
                            placeholder="How did this affect delivery, output, or staff?"
                          />
                          <LongTextField
                            label="Action Taken"
                            minRows={2}
                            value={row.actionTaken}
                            onChange={(val) =>
                              updateDraft(
                                "challenges",
                                draft.challenges.map((item, i) => (i === idx ? { ...item, actionTaken: val } : item))
                              )
                            }
                            placeholder="What mitigating action did your unit take?"
                          />
                          <LongTextField
                            label="Support Required"
                            minRows={2}
                            value={row.supportRequired}
                            onChange={(val) =>
                              updateDraft(
                                "challenges",
                                draft.challenges.map((item, i) =>
                                  i === idx ? { ...item, supportRequired: val } : item
                                )
                              )
                            }
                            placeholder="What support is required from Management?"
                          />
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        updateDraft("challenges", [
                          ...draft.challenges,
                          { challenge: "", effectOnOperations: "", actionTaken: "", supportRequired: "" }
                        ])
                      }
                      className="min-h-[44px] w-full rounded-xl border border-dashed border-blue-300 bg-blue-50/50 px-4 py-2 text-xs font-semibold text-blue-800 transition hover:bg-blue-50"
                    >
                      + Add another challenge
                    </button>
                  </section>

                  {/* Section 8 */}
                  <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                    <div className="border-b border-slate-100 pb-3">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-lg bg-blue-800 px-1.5 text-xs font-bold text-white">
                          8
                        </span>
                        <h2 className="text-base font-semibold text-slate-950 sm:text-lg">
                          Compliance and Implementation of Management Directives
                        </h2>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        Update on directives, instructions, policies and decisions issued by Management. Explain delays or outstanding items.
                      </p>
                    </div>

                    {draft.complianceDirectives.length > 0 && (
                      <div className="space-y-3">
                        {draft.complianceDirectives.map((row, idx) => (
                          <div key={idx} className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-blue-800">Directive #{idx + 1}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateDraft(
                                    "complianceDirectives",
                                    draft.complianceDirectives.filter((_, i) => i !== idx)
                                  )
                                }
                                className="text-xs font-semibold text-rose-600 hover:underline"
                              >
                                Remove
                              </button>
                            </div>
                            <LongTextField
                              label="Management Directive"
                              minRows={2}
                              value={row.directive}
                              onChange={(val) =>
                                updateDraft(
                                  "complianceDirectives",
                                  draft.complianceDirectives.map((item, i) =>
                                    i === idx ? { ...item, directive: val } : item
                                  )
                                )
                              }
                              placeholder="State the directive or policy issued by Management..."
                            />
                            <div>
                              <label className="field-label">Date Issued</label>
                              <input
                                type="text"
                                value={row.dateIssued}
                                onChange={(e) =>
                                  updateDraft(
                                    "complianceDirectives",
                                    draft.complianceDirectives.map((item, i) =>
                                      i === idx ? { ...item, dateIssued: e.target.value } : item
                                    )
                                  )
                                }
                                placeholder="e.g. March 2026 or 2026-03-14"
                                className={`form-control ${CONTROL_MOBILE}`}
                              />
                            </div>
                            <LongTextField
                              label="Action Taken"
                              minRows={2}
                              value={row.actionTaken}
                              onChange={(val) =>
                                updateDraft(
                                  "complianceDirectives",
                                  draft.complianceDirectives.map((item, i) =>
                                    i === idx ? { ...item, actionTaken: val } : item
                                  )
                                )
                              }
                              placeholder="Describe steps taken to implement this directive..."
                            />
                            <div>
                              <p className="field-label">Status</p>
                              <div className="grid grid-cols-3 gap-2">
                                {ACTIVITY_STATUS_OPTIONS.map((opt) => (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() =>
                                      updateDraft(
                                        "complianceDirectives",
                                        draft.complianceDirectives.map((item, i) =>
                                          i === idx ? { ...item, status: opt } : item
                                        )
                                      )
                                    }
                                    className={`min-h-[42px] rounded-xl border text-xs font-semibold transition ${
                                      row.status === opt
                                        ? "border-blue-800 bg-blue-800 text-white shadow-sm"
                                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                                    }`}
                                  >
                                    {opt}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <LongTextField
                              label="Remarks"
                              minRows={2}
                              value={row.remarks}
                              onChange={(val) =>
                                updateDraft(
                                  "complianceDirectives",
                                  draft.complianceDirectives.map((item, i) =>
                                    i === idx ? { ...item, remarks: val } : item
                                  )
                                )
                              }
                              placeholder="Explain any delays or outstanding issues..."
                            />
                          </div>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        updateDraft("complianceDirectives", [
                          ...draft.complianceDirectives,
                          { directive: "", dateIssued: "", actionTaken: "", status: "Completed", remarks: "" }
                        ])
                      }
                      className="min-h-[44px] w-full rounded-xl border border-dashed border-blue-300 bg-blue-50/50 px-4 py-2 text-xs font-semibold text-blue-800 transition hover:bg-blue-50"
                    >
                      + Add management directive update
                    </button>
                  </section>

                  {/* Section 9 */}
                  <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                    <div className="border-b border-slate-100 pb-3">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-lg bg-blue-800 px-1.5 text-xs font-bold text-white">
                          9
                        </span>
                        <h2 className="text-base font-semibold text-slate-950 sm:text-lg">
                          Recommendations and Areas for Improvement
                        </h2>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        Practical, realistic and actionable recommendations aligned with Tanjuriel Corporation&apos;s objectives.
                      </p>
                    </div>

                    <div className="space-y-3">
                      {draft.recommendations.map((row, idx) => (
                        <div key={idx} className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-blue-800">Recommendation #{idx + 1}</span>
                            {draft.recommendations.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateDraft(
                                    "recommendations",
                                    draft.recommendations.filter((_, i) => i !== idx)
                                  )
                                }
                                className="text-xs font-semibold text-rose-600 hover:underline"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                          <LongTextField
                            label="Identified Gap / Area for Improvement"
                            minRows={2}
                            value={row.gap}
                            onChange={(val) =>
                              updateDraft(
                                "recommendations",
                                draft.recommendations.map((item, i) => (i === idx ? { ...item, gap: val } : item))
                              )
                            }
                            placeholder="What gap or improvement opportunity was identified?"
                          />
                          <LongTextField
                            label="Recommendation"
                            minRows={2}
                            value={row.recommendation}
                            onChange={(val) =>
                              updateDraft(
                                "recommendations",
                                draft.recommendations.map((item, i) =>
                                  i === idx ? { ...item, recommendation: val } : item
                                )
                              )
                            }
                            placeholder="What specific action or improvement do you recommend?"
                          />
                          <LongTextField
                            label="Expected Outcome"
                            minRows={2}
                            value={row.expectedOutcome}
                            onChange={(val) =>
                              updateDraft(
                                "recommendations",
                                draft.recommendations.map((item, i) =>
                                  i === idx ? { ...item, expectedOutcome: val } : item
                                )
                              )
                            }
                            placeholder="What measurable impact will this deliver?"
                          />
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        updateDraft("recommendations", [
                          ...draft.recommendations,
                          { gap: "", recommendation: "", expectedOutcome: "" }
                        ])
                      }
                      className="min-h-[44px] w-full rounded-xl border border-dashed border-blue-300 bg-blue-50/50 px-4 py-2 text-xs font-semibold text-blue-800 transition hover:bg-blue-50"
                    >
                      + Add another recommendation
                    </button>
                  </section>

                  {/* Section 10 */}
                  <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                    <div className="border-b border-slate-100 pb-3">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-lg bg-blue-800 px-1.5 text-xs font-bold text-white">
                          10
                        </span>
                        <h2 className="text-base font-semibold text-slate-950 sm:text-lg">
                          Plan and Priorities for 2027
                        </h2>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        Outline activities, targets and priorities planned for the next reporting period (2027).
                      </p>
                    </div>

                    <div className="space-y-3">
                      {draft.nextPeriodPlan.map((row, idx) => (
                        <div key={idx} className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-blue-800">2027 Priority #{idx + 1}</span>
                            {draft.nextPeriodPlan.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateDraft(
                                    "nextPeriodPlan",
                                    draft.nextPeriodPlan.filter((_, i) => i !== idx)
                                  )
                                }
                                className="text-xs font-semibold text-rose-600 hover:underline"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                          <LongTextField
                            label="Planned Activity / Target"
                            minRows={2}
                            value={row.activity}
                            onChange={(val) =>
                              updateDraft(
                                "nextPeriodPlan",
                                draft.nextPeriodPlan.map((item, i) => (i === idx ? { ...item, activity: val } : item))
                              )
                            }
                            placeholder="Key priority or target for 2027..."
                          />
                          <LongTextField
                            label="Expected Result"
                            minRows={2}
                            value={row.expectedResult}
                            onChange={(val) =>
                              updateDraft(
                                "nextPeriodPlan",
                                draft.nextPeriodPlan.map((item, i) =>
                                  i === idx ? { ...item, expectedResult: val } : item
                                )
                              )
                            }
                            placeholder="What result is expected?"
                          />
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <label className="field-label">Timeline</label>
                              <input
                                type="text"
                                value={row.timeline}
                                onChange={(e) =>
                                  updateDraft(
                                    "nextPeriodPlan",
                                    draft.nextPeriodPlan.map((item, i) =>
                                      i === idx ? { ...item, timeline: e.target.value } : item
                                    )
                                  )
                                }
                                placeholder="e.g. Q1 2027 / March 2027"
                                className={`form-control ${CONTROL_MOBILE}`}
                              />
                            </div>
                            <div>
                              <label className="field-label">Responsible Person</label>
                              <input
                                type="text"
                                value={row.responsiblePerson}
                                onChange={(e) =>
                                  updateDraft(
                                    "nextPeriodPlan",
                                    draft.nextPeriodPlan.map((item, i) =>
                                      i === idx ? { ...item, responsiblePerson: e.target.value } : item
                                    )
                                  )
                                }
                                placeholder="Name or role responsible"
                                className={`form-control ${CONTROL_MOBILE}`}
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        updateDraft("nextPeriodPlan", [
                          ...draft.nextPeriodPlan,
                          { activity: "", expectedResult: "", timeline: "", responsiblePerson: "" }
                        ])
                      }
                      className="min-h-[44px] w-full rounded-xl border border-dashed border-blue-300 bg-blue-50/50 px-4 py-2 text-xs font-semibold text-blue-800 transition hover:bg-blue-50"
                    >
                      + Add another 2027 priority
                    </button>
                  </section>

                  {/* Section 11 */}
                  <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                    <div className="border-b border-slate-100 pb-3">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-lg bg-blue-800 px-1.5 text-xs font-bold text-white">
                          11
                        </span>
                        <h2 className="text-base font-semibold text-slate-950 sm:text-lg">
                          Management Support and Approvals Required
                        </h2>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        List matters requiring intervention, decisions, resources or approval from Management.
                      </p>
                    </div>

                    {draft.managementSupport.length > 0 && (
                      <div className="space-y-3">
                        {draft.managementSupport.map((row, idx) => (
                          <div key={idx} className="space-y-3 rounded-2xl border border-blue-200 bg-blue-50/40 p-3.5 sm:p-4">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-blue-900">Request #{idx + 1}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateDraft(
                                    "managementSupport",
                                    draft.managementSupport.filter((_, i) => i !== idx)
                                  )
                                }
                                className="text-xs font-semibold text-rose-600 hover:underline"
                              >
                                Remove
                              </button>
                            </div>
                            <LongTextField
                              label="Matter Requiring Attention"
                              minRows={2}
                              value={row.matter}
                              onChange={(val) =>
                                updateDraft(
                                  "managementSupport",
                                  draft.managementSupport.map((item, i) => (i === idx ? { ...item, matter: val } : item))
                                )
                              }
                              placeholder="State the matter requiring Management attention..."
                            />
                            <LongTextField
                              label="Reason / Justification"
                              minRows={2}
                              value={row.reason}
                              onChange={(val) =>
                                updateDraft(
                                  "managementSupport",
                                  draft.managementSupport.map((item, i) => (i === idx ? { ...item, reason: val } : item))
                                )
                              }
                              placeholder="Why is this needed?"
                            />
                            <LongTextField
                              label="Decision or Support Required"
                              minRows={2}
                              value={row.decisionRequired}
                              onChange={(val) =>
                                updateDraft(
                                  "managementSupport",
                                  draft.managementSupport.map((item, i) =>
                                    i === idx ? { ...item, decisionRequired: val } : item
                                  )
                                )
                              }
                              placeholder="What exact decision, resource, or approval is requested?"
                            />
                          </div>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        updateDraft("managementSupport", [
                          ...draft.managementSupport,
                          { matter: "", reason: "", decisionRequired: "" }
                        ])
                      }
                      className="min-h-[44px] w-full rounded-xl border border-dashed border-blue-300 bg-blue-50/50 px-4 py-2 text-xs font-semibold text-blue-800 transition hover:bg-blue-50"
                    >
                      + Add matter requiring Management approval / support
                    </button>
                  </section>
                </>
              )}

              {/* ==================== STEP 5: CONCLUSION, FULL REVIEW & SIGN-OFF ==================== */}
              {step === 4 && (
                <>
                  {/* Section 12 */}
                  <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                    <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
                      <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-lg bg-blue-800 px-1.5 text-xs font-bold text-white">
                        12
                      </span>
                      <h2 className="text-base font-semibold text-slate-950 sm:text-lg">
                        Conclusion <span className="text-rose-600">*</span>
                      </h2>
                    </div>
                    <LongTextField
                      id="ar-conclusion"
                      label="Concluding statement on 2026 performance & commitment for 2027"
                      required
                      minRows={5}
                      allowExpand
                      value={draft.conclusion}
                      onChange={(val) => updateDraft("conclusion", val)}
                      placeholder="Provide a concluding statement on the overall performance of your unit in 2026 and your commitment to improving performance in 2027..."
                      error={issueByKey.get("conclusion")?.message}
                    />
                  </section>

                  {/* Full Review of All Entries Before Submitting */}
                  <div className="space-y-3">
                    <div className="px-1">
                      <h2 className="text-base font-semibold text-slate-950 sm:text-lg">
                        Review All Your Entries
                      </h2>
                      <p className="text-xs text-slate-600 sm:text-sm">
                        Read through every section below before signing off. Tap <strong>Edit</strong> on any section to make changes.
                      </p>
                    </div>
                    <AnnualReportViewer
                      report={previewRecord}
                      onEditStep={(targetStep) => {
                        setStep(targetStep);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      showAdminReview={false}
                    />
                  </div>

                  {/* Declaration and Sign-Off */}
                  <section
                    id="ar-declaration"
                    className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
                  >
                    <div className="border-b border-slate-100 pb-3">
                      <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-blue-800">
                        Final Confirmation
                      </p>
                      <h2 className="mt-0.5 text-base font-semibold text-slate-950 sm:text-lg">
                        Declaration and Sign-Off
                      </h2>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label className="field-label">Officer Name</label>
                        <input
                          type="text"
                          value={draft.declarantName || draft.officerName}
                          onChange={(e) => updateDraft("declarantName", e.target.value)}
                          className={`form-control ${CONTROL_MOBILE}`}
                        />
                      </div>
                      <div>
                        <label className="field-label">Designation</label>
                        <input
                          type="text"
                          value={draft.declarantDesignation || draft.designation}
                          onChange={(e) => updateDraft("declarantDesignation", e.target.value)}
                          className={`form-control ${CONTROL_MOBILE}`}
                        />
                      </div>
                      <div>
                        <label className="field-label">Date</label>
                        <input
                          type="date"
                          value={draft.declarantDate || draft.submissionDate}
                          onChange={(e) => updateDraft("declarantDate", e.target.value)}
                          className={`form-control ${CONTROL_MOBILE}`}
                        />
                      </div>
                    </div>

                    <label
                      className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 text-xs leading-relaxed ${
                        issueByKey.has("declarationConfirmed")
                          ? "border-rose-400 bg-rose-50 text-rose-900"
                          : "border-slate-200 bg-slate-50 text-slate-800"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={draft.declarationConfirmed}
                        onChange={(e) => updateDraft("declarationConfirmed", e.target.checked)}
                        className="mt-0.5 h-5 w-5 shrink-0 rounded border-slate-300 accent-blue-800"
                      />
                      <span>
                        <strong>Declaration:</strong> I hereby confirm that the information contained in this
                        report is accurate and represents the activities, performance and operational position of
                        my department, unit or subsidiary during the stated reporting period.
                      </span>
                    </label>
                    {issueByKey.get("declarationConfirmed") && (
                      <p className="text-xs font-semibold text-rose-600">
                        {issueByKey.get("declarationConfirmed")?.message}
                      </p>
                    )}

                    <p className="text-[11px] font-medium text-slate-500">
                      THE TANJURIEL WAY OF WORKING: PROFESSIONALISM · STRUCTURE · ACCOUNTABILITY · PERFORMANCE
                    </p>
                  </section>
                </>
              )}
            </div>
          </>
        )}
      </div>

      {/* Sticky Bottom Action Bar */}
      {!submittedRecord && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-3.5 py-3 sm:px-6">
            <button
              type="button"
              disabled={step === 0}
              onClick={() => {
                setStep((s) => Math.max(0, s - 1));
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="secondary-button min-h-[46px] disabled:opacity-40"
            >
              ← Back
            </button>

            <p className="hidden text-xs font-medium text-slate-500 sm:block">
              Step {step + 1} of {STEPS.length}: {STEPS[step].full}
            </p>

            {step < STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() => {
                  setStep((s) => Math.min(STEPS.length - 1, s + 1));
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="primary-button min-h-[46px] flex-1 sm:flex-none"
              >
                Continue →
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmit}
                className="primary-button min-h-[46px] flex-1 disabled:opacity-60 sm:flex-none"
              >
                {submitting ? "Submitting Report..." : "Submit 2026 Annual Report"}
              </button>
            )}
          </div>
        </div>
      )}

      {/* ==================== MY ENTRIES DRAWER / MODAL ==================== */}
      {myEntriesOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 sm:items-center sm:p-4">
          <div className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl bg-slate-50 shadow-2xl sm:max-w-3xl sm:rounded-3xl">
            <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3.5 sm:px-5">
              <div>
                <h2 className="text-base font-semibold text-slate-950">
                  {activeMyReport ? activeMyReport.reference_code : "My Submitted Annual Reports"}
                </h2>
                <p className="text-xs text-slate-500">
                  {activeMyReport
                    ? `${activeMyReport.officer_name} · ${activeMyReport.designation}`
                    : "Reopen your submissions from this device or look up any report with Reference Code + PIN."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMyEntriesOpen(false)}
                className="secondary-button !px-3 !py-1.5 !text-xs"
              >
                Close
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
              {activeMyReport ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveMyReport(null)}
                      className="secondary-button !px-3 !py-1.5 !text-xs"
                    >
                      ← Back to My Entries
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadAnnualReportPdf(activeMyReport)}
                      className="primary-button !px-3.5 !py-1.5 !text-xs"
                    >
                      Download Official PDF
                    </button>
                  </div>
                  <AnnualReportViewer report={activeMyReport} />
                </>
              ) : (
                <>
                  {/* Lookup by Reference Code + PIN */}
                  <form
                    onSubmit={handleManualLookup}
                    className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                  >
                    <p className="text-xs font-semibold text-slate-900">
                      Open a report from another device
                    </p>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <input
                        type="text"
                        value={lookupRef}
                        onChange={(e) => setLookupRef(e.target.value)}
                        placeholder="Reference (TAN-ANN-2026-...)"
                        className="form-control min-h-[44px] uppercase sm:col-span-2"
                      />
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={lookupPin}
                        onChange={(e) => setLookupPin(e.target.value)}
                        placeholder="4-digit PIN"
                        className="form-control min-h-[44px]"
                      />
                    </div>
                    {lookupError && (
                      <p className="text-xs font-semibold text-rose-600">{lookupError}</p>
                    )}
                    <button
                      type="submit"
                      disabled={lookupBusy}
                      className="primary-button min-h-[42px] w-full !text-xs disabled:opacity-60 sm:w-auto"
                    >
                      {lookupBusy ? "Searching..." : "View My Report"}
                    </button>
                  </form>

                  {/* Saved submissions on this device */}
                  <div className="space-y-2.5">
                    <p className="field-label">Saved on this device ({savedPointers.length})</p>
                    {loadingMyReports ? (
                      <p className="rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-500">
                        Loading your submitted entries...
                      </p>
                    ) : myReports.length > 0 ? (
                      myReports.map((rep) => (
                        <div
                          key={rep.id}
                          className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div>
                            <p className="font-mono text-xs font-semibold text-blue-800">
                              {rep.reference_code}
                            </p>
                            <p className="text-sm font-semibold text-slate-950">
                              {rep.officer_name} — {rep.designation}
                            </p>
                            <p className="text-xs text-slate-500">
                              {rep.subsidiary_name || "—"} · Submitted {rep.submission_date}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => downloadAnnualReportPdf(rep)}
                              className="secondary-button !px-3 !py-1.5 !text-xs"
                            >
                              PDF
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveMyReport(rep)}
                              className="primary-button !px-3 !py-1.5 !text-xs"
                            >
                              View Entries →
                            </button>
                          </div>
                        </div>
                      ))
                    ) : savedPointers.length > 0 ? (
                      savedPointers.map((ptr) => (
                        <div
                          key={ptr.referenceCode}
                          className="rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-600 shadow-sm"
                        >
                          <p className="font-mono font-bold text-slate-800">{ptr.referenceCode}</p>
                          <p className="mt-0.5">
                            {ptr.officerName} · PIN:{" "}
                            <span className="font-mono font-bold text-blue-800">{ptr.viewPin}</span>
                          </p>
                        </div>
                      ))
                    ) : (
                      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                        No reports submitted from this browser yet. Once you submit a report, it will appear here automatically.
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
