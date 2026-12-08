"use client";

import Image from "next/image";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { SubsidiaryDepartmentFields, type OrgDepartment } from "@/app/components/org-select";
import {
  APPRAISAL_EMPLOYMENT_TYPES,
  APPRAISER_RECOMMENDATIONS,
  CORE_PERFORMANCE_AREAS,
  RATING_OPTIONS,
  SUMMARY_RECOMMENDED_ACTIONS,
  computeAverageRating,
  mapStaffEmploymentType,
  ratingLabel,
  suggestedOverallRating,
  type AppraisalEmploymentType,
  type AppraisalRecord,
  type ClarityAnswer,
  type CoreRatingsMap,
  type DevPlanRow,
  type ObjectiveRow,
  type RatingCode
} from "@/lib/ims/appraisal";
import { downloadAppraisalPdf } from "@/lib/ims/appraisal-pdf";

type StaffOption = {
  id: string;
  fullName: string;
  departmentId: string | null;
  staffNumber: string | null;
  jobTitle: string | null;
  employmentType: string | null;
  startDate: string | null;
  workLocation: string | null;
};

type ValidationFieldKey =
  | "subsidiaryId"
  | "departmentId"
  | "employeeName"
  | "jobTitle"
  | "supervisorName"
  | "meetingDate"
  | "coreRatings"
  | "objectivePrimary"
  | "objectiveRating"
  | "overallRating"
  | "overallReason"
  | "achSignificant"
  | "achUnitContribution"
  | "achInitiative"
  | "gapsBelowExpectations"
  | "gapsChallenges"
  | "gapsSupportRequired"
  | "sdStrengths"
  | "sdSkills"
  | "sdAction"
  | "discussionConfirmed";

type FieldIssue = {
  field: ValidationFieldKey;
  step: number;
  label: string;
  message: string;
};

type DraftState = {
  step: number;
  subsidiaryId: string;
  departmentId: string;
  manualStaffMode: boolean;
  staffId: string;
  employeeName: string;
  employeeNumber: string;
  jobTitle: string;
  workLocation: string;
  employmentType: AppraisalEmploymentType;
  employmentTypeOther: string;
  commencementDate: string;
  supervisorName: string;
  supervisorPosition: string;
  reviewPeriod: string;
  meetingDate: string;
  dutiesClear: ClarityAnswer | "";
  dutiesClearNote: string;
  resourcesAdequate: ClarityAnswer | "";
  resourcesAdequateNote: string;
  rolePurpose: string;
  keyDuties: string;
  reportsTo: string;
  workExpectations: string;
  coreRatings: CoreRatingsMap;
  objectives: ObjectiveRow[];
  achievements: {
    significant: string;
    unitContribution: string;
    initiative: string;
    positiveFeedback: string;
  };
  gaps: {
    belowExpectations: string;
    challenges: string;
    supportRequired: string;
    referralMatters: string;
  };
  strengthsDevelopment: {
    strengths: string;
    skillsToStrengthen: string;
    developmentAction: string;
  };
  overallRating: RatingCode | "";
  overallReason: string;
  mostImportantContribution: string;
  mostImportantImprovement: string;
  recommendedActions: string[];
  recommendedActionOther: string;
  developmentPlan: DevPlanRow[];
  employeeSelf: {
    achievement: string;
    challenges: string;
    supportNeeded: string;
    priorities2027: string;
  };
  appraiserRecommendations: string[];
  appraiserRecommendationOther: string;
  employeeDisagreement: string;
  employeeAckName: string;
  employeeAckDate: string;
  supervisorAckName: string;
  supervisorAckDate: string;
  headOfUnitName: string;
  headOfUnitDate: string;
  discussionConfirmed: boolean;
};

const DRAFT_STORAGE_KEY = "tanjuriel_appraisal_2026_draft_v1";

const STEPS = [
  { id: 1, title: "Employee & Role", short: "Employee" },
  { id: 2, title: "Performance Ratings", short: "Ratings" },
  { id: 3, title: "Summary & 2027 Plan", short: "Summary" },
  { id: 4, title: "Employee Voice & Sign-off", short: "Sign-off" }
];

const CONTROL_MOBILE = "min-h-[46px] text-base sm:min-h-[42px] sm:text-sm";
const TEXTAREA_MOBILE = "text-base sm:text-sm";

function fieldDomId(field: ValidationFieldKey) {
  return `appraisal-field-${field}`;
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function emptyObjective(): ObjectiveRow {
  return { objective: "", expected: "", actual: "", rating: "" };
}

function emptyDevPlan(): DevPlanRow {
  return { objective: "", action: "", responsible: "", dueDate: "", verification: "" };
}

function initialDraft(): DraftState {
  const today = todayIso();
  return {
    step: 1,
    subsidiaryId: "",
    departmentId: "",
    manualStaffMode: false,
    staffId: "",
    employeeName: "",
    employeeNumber: "",
    jobTitle: "",
    workLocation: "",
    employmentType: "permanent",
    employmentTypeOther: "",
    commencementDate: "",
    supervisorName: "",
    supervisorPosition: "",
    reviewPeriod: "1 January – 31 December 2026",
    meetingDate: today,
    dutiesClear: "",
    dutiesClearNote: "",
    resourcesAdequate: "",
    resourcesAdequateNote: "",
    rolePurpose: "",
    keyDuties: "",
    reportsTo: "",
    workExpectations: "",
    coreRatings: {},
    objectives: [emptyObjective()],
    achievements: {
      significant: "",
      unitContribution: "",
      initiative: "",
      positiveFeedback: ""
    },
    gaps: {
      belowExpectations: "",
      challenges: "",
      supportRequired: "",
      referralMatters: ""
    },
    strengthsDevelopment: {
      strengths: "",
      skillsToStrengthen: "",
      developmentAction: ""
    },
    overallRating: "",
    overallReason: "",
    mostImportantContribution: "",
    mostImportantImprovement: "",
    recommendedActions: [],
    recommendedActionOther: "",
    developmentPlan: [emptyDevPlan()],
    employeeSelf: {
      achievement: "",
      challenges: "",
      supportNeeded: "",
      priorities2027: ""
    },
    appraiserRecommendations: [],
    appraiserRecommendationOther: "",
    employeeDisagreement: "",
    employeeAckName: "",
    employeeAckDate: today,
    supervisorAckName: "",
    supervisorAckDate: today,
    headOfUnitName: "",
    headOfUnitDate: "",
    discussionConfirmed: false
  };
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

export default function AppraisalFormPage() {
  const [departments, setDepartments] = useState<OrgDepartment[]>([]);
  const [staffOptions, setStaffOptions] = useState<StaffOption[]>([]);
  const [loadError, setLoadError] = useState("");
  const [loadingOptions, setLoadingOptions] = useState(true);

  const [draft, setDraft] = useState<DraftState>(initialDraft);
  const [hydrated, setHydrated] = useState(false);
  const [showRoleDetails, setShowRoleDetails] = useState(false);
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
      // Ignore malformed local draft
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated || submitted) return;
    try {
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // Storage full or unavailable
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

  // Scroll smoothly and focus the target field whenever a validation jump is requested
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

  const departmentStaff = useMemo(() => {
    if (!draft.departmentId) return [];
    return staffOptions.filter((person) => person.departmentId === draft.departmentId);
  }, [staffOptions, draft.departmentId]);

  const ratedCount = useMemo(() => {
    return CORE_PERFORMANCE_AREAS.filter((area) => Boolean(draft.coreRatings[area.key]?.rating)).length;
  }, [draft.coreRatings]);

  const averageRating = useMemo(() => computeAverageRating(draft.coreRatings), [draft.coreRatings]);
  const suggestedOverall = useMemo(() => suggestedOverallRating(averageRating), [averageRating]);

  function clearFieldError(field: ValidationFieldKey) {
    setFieldIssues((prev) => {
      if (!prev.some((item) => item.field === field)) return prev;
      const next = prev.filter((item) => item.field !== field);
      if (next.length === 0) setError("");
      return next;
    });
  }

  function update<K extends keyof DraftState>(key: K, value: DraftState[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }));
    if (
      key === "subsidiaryId" ||
      key === "departmentId" ||
      key === "employeeName" ||
      key === "jobTitle" ||
      key === "supervisorName" ||
      key === "meetingDate" ||
      key === "overallRating" ||
      key === "overallReason" ||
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
      setDraft((prev) => ({
        ...prev,
        manualStaffMode: false,
        staffId: ""
      }));
      return;
    }
    const person = staffOptions.find((item) => item.id === value);
    if (!person) return;
    setDraft((prev) => ({
      ...prev,
      manualStaffMode: false,
      staffId: person.id,
      employeeName: person.fullName,
      employeeNumber: person.staffNumber ?? "",
      jobTitle: person.jobTitle || prev.jobTitle,
      employmentType: person.employmentType ? mapStaffEmploymentType(person.employmentType) : prev.employmentType,
      commencementDate: person.startDate || prev.commencementDate,
      workLocation: person.workLocation || prev.workLocation,
      employeeAckName: person.fullName
    }));
    clearFieldError("employeeName");
    if (person.jobTitle) clearFieldError("jobTitle");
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

  function toggleArrayItem(
    key: "recommendedActions" | "appraiserRecommendations",
    value: string
  ) {
    setDraft((prev) => {
      const current = prev[key];
      const next = current.includes(value) ? current.filter((item) => item !== value) : [...current, value];
      return { ...prev, [key]: next };
    });
  }

  function goToStep(nextStep: number, skipScroll = false) {
    setError("");
    if (nextStep === 4) {
      setDraft((prev) => ({
        ...prev,
        step: nextStep,
        employeeAckName: prev.employeeAckName || prev.employeeName,
        employeeAckDate: prev.employeeAckDate || prev.meetingDate,
        supervisorAckName: prev.supervisorAckName || prev.supervisorName,
        supervisorAckDate: prev.supervisorAckDate || prev.meetingDate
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
          message: "Please select the subsidiary."
        });
      }
      if (!draft.departmentId) {
        issues.push({
          field: "departmentId",
          step: 1,
          label: "Department",
          message: "Please select the department or unit."
        });
      }
      if (!draft.employeeName.trim()) {
        issues.push({
          field: "employeeName",
          step: 1,
          label: "Employee name",
          message: "Please pick the employee from the list or type their full name."
        });
      }
      if (!draft.jobTitle.trim()) {
        issues.push({
          field: "jobTitle",
          step: 1,
          label: "Job title",
          message: "Please enter the employee's job title / position."
        });
      }
      if (!draft.supervisorName.trim()) {
        issues.push({
          field: "supervisorName",
          step: 1,
          label: "Supervisor name",
          message: "Please enter the immediate supervisor / appraiser's name."
        });
      }
      if (!draft.meetingDate) {
        issues.push({
          field: "meetingDate",
          step: 1,
          label: "Appraisal date",
          message: "Please choose the date of the appraisal meeting."
        });
      }
    }
    if (stepsToCheck.includes(2)) {
      if (ratedCount === 0) {
        issues.push({
          field: "coreRatings",
          step: 2,
          label: "Performance ratings",
          message: "Please tap ratings for the performance areas before continuing."
        });
      }
      const firstObj = draft.objectives[0];
      if (!firstObj || !firstObj.objective.trim()) {
        issues.push({
          field: "objectivePrimary",
          step: 2,
          label: "Role-specific objective",
          message: "Please enter at least one role-specific objective or key responsibility."
        });
      }
      const unratedIdx = draft.objectives.findIndex(
        (row, idx) =>
          (idx === 0 || row.objective.trim() || row.expected.trim() || row.actual.trim()) && !row.rating
      );
      if (unratedIdx !== -1) {
        issues.push({
          field: "objectiveRating",
          step: 2,
          label: `Objective ${unratedIdx + 1} rating`,
          message: `Please select a rating for Objective ${unratedIdx + 1}.`
        });
      }
    }
    if (stepsToCheck.includes(3)) {
      if (!draft.overallRating) {
        issues.push({
          field: "overallRating",
          step: 3,
          label: "Overall rating",
          message: "Please choose an overall performance rating in Section I."
        });
      }
      if (!draft.overallReason.trim()) {
        issues.push({
          field: "overallReason",
          step: 3,
          label: "Reason for overall rating",
          message: "Please explain the key reason for the overall rating."
        });
      }
      if (!draft.achievements.significant.trim()) {
        issues.push({
          field: "achSignificant",
          step: 3,
          label: "Section F: Achievements",
          message: "Please state the most significant achievements in 2026."
        });
      }
      if (!draft.achievements.unitContribution.trim()) {
        issues.push({
          field: "achUnitContribution",
          step: 3,
          label: "Section F: Unit contribution",
          message: "Please describe the employee's contribution to the unit or subsidiary."
        });
      }
      if (!draft.achievements.initiative.trim()) {
        issues.push({
          field: "achInitiative",
          step: 3,
          label: "Section F: Initiative",
          message: "Please note examples of initiative, innovation, or additional responsibility."
        });
      }
      if (!draft.gaps.belowExpectations.trim()) {
        issues.push({
          field: "gapsBelowExpectations",
          step: 3,
          label: "Section G: Gaps",
          message: "Please note any areas where performance fell below expectations (or state 'None')."
        });
      }
      if (!draft.gaps.challenges.trim()) {
        issues.push({
          field: "gapsChallenges",
          step: 3,
          label: "Section G: Challenges",
          message: "Please describe the challenges affecting performance."
        });
      }
      if (!draft.gaps.supportRequired.trim()) {
        issues.push({
          field: "gapsSupportRequired",
          step: 3,
          label: "Section G: Support required",
          message: "Please state what support or management action is required."
        });
      }
      if (!draft.strengthsDevelopment.strengths.trim()) {
        issues.push({
          field: "sdStrengths",
          step: 3,
          label: "Section H: Strengths",
          message: "Please note the strengths to retain and build on."
        });
      }
      if (!draft.strengthsDevelopment.skillsToStrengthen.trim()) {
        issues.push({
          field: "sdSkills",
          step: 3,
          label: "Section H: Skills to strengthen",
          message: "Please identify skills or behaviours to strengthen."
        });
      }
      if (!draft.strengthsDevelopment.developmentAction.trim()) {
        issues.push({
          field: "sdAction",
          step: 3,
          label: "Section H: Development action",
          message: "Please state the recommended development action."
        });
      }
    }
    if (stepsToCheck.includes(4)) {
      if (!draft.discussionConfirmed) {
        issues.push({
          field: "discussionConfirmed",
          step: 4,
          label: "Confirmation box",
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
    goToStep(Math.min(4, draft.step + 1));
  }

  function clearDraft() {
    if (!window.confirm("Clear this draft and start a fresh appraisal form?")) return;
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

    const allIssues = collectIssues([1, 2, 3, 4]);
    if (allIssues.length > 0) {
      setFieldIssues(allIssues);
      jumpToIssue(allIssues[0]);
      return;
    }

    setFieldIssues([]);
    setBusy(true);
    try {
      const selectedDept = departments.find((d) => d.id === draft.departmentId);
      const response = await fetch("/api/appraisals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reviewYear: 2026,
          staffId: draft.manualStaffMode ? null : draft.staffId || null,
          isUnlistedStaff: draft.manualStaffMode || !draft.staffId,
          employeeName: draft.employeeName.trim(),
          employeeNumber: draft.employeeNumber.trim() || null,
          jobTitle: draft.jobTitle.trim(),
          subsidiaryId: draft.subsidiaryId || selectedDept?.subsidiaryId || null,
          departmentId: draft.departmentId || null,
          subsidiaryName: selectedDept?.subsidiaryName ?? null,
          departmentName: selectedDept?.name ?? null,
          workLocation: draft.workLocation.trim() || null,
          employmentType: draft.employmentType,
          employmentTypeOther: draft.employmentTypeOther.trim() || null,
          commencementDate: draft.commencementDate || null,
          supervisorName: draft.supervisorName.trim(),
          supervisorPosition: draft.supervisorPosition.trim() || null,
          reviewPeriod: draft.reviewPeriod.trim() || "1 January – 31 December 2026",
          meetingDate: draft.meetingDate,
          dutiesClear: draft.dutiesClear || null,
          dutiesClearNote: draft.dutiesClearNote.trim() || null,
          resourcesAdequate: draft.resourcesAdequate || null,
          resourcesAdequateNote: draft.resourcesAdequateNote.trim() || null,
          coreRatings: draft.coreRatings,
          objectives: draft.objectives,
          achievements: draft.achievements,
          gaps: draft.gaps,
          strengthsDevelopment: draft.strengthsDevelopment,
          overallRating: draft.overallRating,
          overallReason: draft.overallReason.trim() || null,
          mostImportantContribution: draft.mostImportantContribution.trim() || null,
          mostImportantImprovement: draft.mostImportantImprovement.trim() || null,
          recommendedActions: draft.recommendedActions,
          recommendedActionOther: draft.recommendedActionOther.trim() || null,
          developmentPlan: draft.developmentPlan,
          employeeSelf: draft.employeeSelf,
          appraiserRecommendations: draft.appraiserRecommendations,
          appraiserRecommendationOther: draft.appraiserRecommendationOther.trim() || null,
          employeeDisagreement: draft.employeeDisagreement.trim() || null,
          employeeAckName: (draft.employeeAckName || draft.employeeName).trim(),
          employeeAckDate: draft.employeeAckDate || draft.meetingDate,
          supervisorAckName: (draft.supervisorAckName || draft.supervisorName).trim(),
          supervisorAckDate: draft.supervisorAckDate || draft.meetingDate,
          headOfUnitName: draft.headOfUnitName.trim() || null,
          headOfUnitDate: draft.headOfUnitDate || null,
          discussionConfirmed: draft.discussionConfirmed
        })
      });

      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not submit appraisal");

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
      setError(err instanceof Error ? err.message : "Could not submit appraisal");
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
                Tanjuriel Corporation · Administration
              </p>
              <h1 className="mt-0.5 text-xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
                2026 Staff Performance Appraisal
              </h1>
              <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
                Confidential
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
              Appraisal recorded for {submitted.appraisal.employee_name}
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
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Section D Average</p>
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
                Appraise another staff member
              </button>
            </div>
          </section>
        ) : (
          <>
            {/* Compact mobile-friendly Stepper */}
            <div className="mb-5 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:mb-6 sm:p-4">
              <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                {STEPS.map((item) => {
                  const active = draft.step === item.id;
                  const completed = draft.step > item.id;
                  const stepHasIssue = fieldIssues.some((issue) => issue.step === item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => goToStep(item.id)}
                      className={`relative rounded-xl px-2 py-2 text-center transition sm:px-3 sm:py-2.5 sm:text-left ${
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
                        <span className="sm:hidden">{item.id}/4</span>
                        <span className="hidden sm:inline">Step {item.id} of 4</span>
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

            {/* Missing fields quick-jump strip */}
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
              {/* STEP 1: EMPLOYEE & ROLE */}
              {draft.step === 1 && (
                <>
                  <Card
                    title="A. Employee and Appraisal Details"
                    subtitle="Pick the subsidiary and department, then select the employee — or type their name if they are not on the system yet."
                  >
                    <div className="grid gap-4 md:grid-cols-2">
                      {loadingOptions ? (
                        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-500 md:col-span-2">
                          Loading subsidiaries and departments...
                        </div>
                      ) : (
                        <SubsidiaryDepartmentFields
                          departments={departments}
                          subsidiaryId={draft.subsidiaryId}
                          departmentId={draft.departmentId}
                          subsidiaryInputId={fieldDomId("subsidiaryId")}
                          departmentInputId={fieldDomId("departmentId")}
                          subsidiaryError={fieldErrorMap.subsidiaryId}
                          departmentError={fieldErrorMap.departmentId}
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
                            if (id) clearFieldError("departmentId");
                          }}
                        />
                      )}

                      {/* Staff picker + manual entry fallback */}
                      <div
                        className={`rounded-2xl border p-3.5 sm:p-4 md:col-span-2 ${
                          fieldErrorMap.employeeName
                            ? "border-rose-300 bg-rose-50/50"
                            : "border-blue-100 bg-blue-50/50"
                        }`}
                      >
                        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
                          <span className="field-label !mb-0 text-blue-900">Employee being appraised *</span>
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
                              : "Staff not on the system? Type name"}
                          </button>
                        </div>

                        {!draft.manualStaffMode ? (
                          <div className="mt-2.5 space-y-2">
                            <select
                              id={!draft.staffId ? fieldDomId("employeeName") : undefined}
                              className={controlClasses(!draft.staffId ? "employeeName" : undefined)}
                              value={draft.staffId}
                              onChange={(e) => handleSelectStaff(e.target.value)}
                              disabled={!draft.departmentId || loadingOptions}
                              aria-invalid={Boolean(fieldErrorMap.employeeName)}
                            >
                              <option value="">
                                {!draft.departmentId
                                  ? "Select a subsidiary and department first"
                                  : departmentStaff.length
                                    ? `Select staff member (${departmentStaff.length} listed)`
                                    : "No staff listed in this department — tap manual entry below"}
                              </option>
                              {departmentStaff.map((person) => (
                                <option key={person.id} value={person.id}>
                                  {person.fullName}
                                  {person.jobTitle ? ` — ${person.jobTitle}` : ""}
                                </option>
                              ))}
                              {draft.departmentId && (
                                <option value="__manual__">Not listed? Type employee name manually →</option>
                              )}
                            </select>
                            {!draft.staffId && <FieldError message={fieldErrorMap.employeeName} />}
                            {draft.departmentId && departmentStaff.length === 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  update("manualStaffMode", true);
                                  setPendingFocusField("employeeName");
                                }}
                                className="secondary-button min-h-[42px] w-full text-xs sm:w-auto"
                              >
                                Type employee name manually
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                            <label className="block">
                              <span className="field-label">Employee full name *</span>
                              <input
                                id={fieldDomId("employeeName")}
                                type="text"
                                className={controlClasses("employeeName")}
                                placeholder="e.g. Amina Bello"
                                value={draft.employeeName}
                                onChange={(e) => update("employeeName", e.target.value)}
                                aria-invalid={Boolean(fieldErrorMap.employeeName)}
                                required
                              />
                              <FieldError message={fieldErrorMap.employeeName} />
                            </label>
                            <label className="block">
                              <span className="field-label">Employee number (optional)</span>
                              <input
                                type="text"
                                className={controlClasses()}
                                placeholder="Leave blank if not yet assigned"
                                value={draft.employeeNumber}
                                onChange={(e) => update("employeeNumber", e.target.value)}
                              />
                            </label>
                          </div>
                        )}
                      </div>

                      {!draft.manualStaffMode && draft.staffId && (
                        <>
                          <label className="block">
                            <span className="field-label">Employee full name *</span>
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
                          <label className="block">
                            <span className="field-label">Employee number (if assigned)</span>
                            <input
                              type="text"
                              className={controlClasses()}
                              value={draft.employeeNumber}
                              onChange={(e) => update("employeeNumber", e.target.value)}
                            />
                          </label>
                        </>
                      )}

                      <label className="block">
                        <span className="field-label">Job title / position *</span>
                        <input
                          id={fieldDomId("jobTitle")}
                          type="text"
                          className={controlClasses("jobTitle")}
                          placeholder="e.g. Operations Officer"
                          value={draft.jobTitle}
                          onChange={(e) => update("jobTitle", e.target.value)}
                          aria-invalid={Boolean(fieldErrorMap.jobTitle)}
                          required
                        />
                        <FieldError message={fieldErrorMap.jobTitle} />
                      </label>

                      <label className="block">
                        <span className="field-label">Work location (optional)</span>
                        <input
                          type="text"
                          className={controlClasses()}
                          placeholder="e.g. HQ Jos, Jalingo Site, Abuja"
                          value={draft.workLocation}
                          onChange={(e) => update("workLocation", e.target.value)}
                        />
                      </label>

                      <label className="block">
                        <span className="field-label">Employment type</span>
                        <select
                          className={controlClasses()}
                          value={draft.employmentType}
                          onChange={(e) => update("employmentType", e.target.value as AppraisalEmploymentType)}
                        >
                          {APPRAISAL_EMPLOYMENT_TYPES.map((item) => (
                            <option key={item.value} value={item.value}>
                              {item.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      {draft.employmentType === "other" ? (
                        <label className="block">
                          <span className="field-label">Specify employment type</span>
                          <input
                            type="text"
                            className={controlClasses()}
                            placeholder="e.g. Consultant"
                            value={draft.employmentTypeOther}
                            onChange={(e) => update("employmentTypeOther", e.target.value)}
                          />
                        </label>
                      ) : (
                        <label className="block">
                          <span className="field-label">Commencement date (optional)</span>
                          <input
                            type="date"
                            className={controlClasses()}
                            value={draft.commencementDate}
                            onChange={(e) => update("commencementDate", e.target.value)}
                          />
                        </label>
                      )}

                      <label className="block">
                        <span className="field-label">Immediate supervisor / appraiser *</span>
                        <input
                          id={fieldDomId("supervisorName")}
                          type="text"
                          className={controlClasses("supervisorName")}
                          placeholder="Full name of supervisor"
                          value={draft.supervisorName}
                          onChange={(e) => update("supervisorName", e.target.value)}
                          aria-invalid={Boolean(fieldErrorMap.supervisorName)}
                          required
                        />
                        <FieldError message={fieldErrorMap.supervisorName} />
                      </label>

                      <label className="block">
                        <span className="field-label">Supervisor&apos;s position (optional)</span>
                        <input
                          type="text"
                          className={controlClasses()}
                          placeholder="e.g. Head of Department"
                          value={draft.supervisorPosition}
                          onChange={(e) => update("supervisorPosition", e.target.value)}
                        />
                      </label>

                      <label className="block">
                        <span className="field-label">Period under review</span>
                        <input
                          type="text"
                          className={controlClasses()}
                          value={draft.reviewPeriod}
                          onChange={(e) => update("reviewPeriod", e.target.value)}
                        />
                      </label>

                      <label className="block">
                        <span className="field-label">Date of appraisal meeting *</span>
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

                  <Card
                    title="B. Role Clarity and Work Expectations"
                    subtitle="Quick check on whether expectations and work tools were clear this year."
                  >
                    <div className="grid gap-5 md:grid-cols-2">
                      <div>
                        <span className="field-label">Were duties and expectations clear?</span>
                        <div className="mt-1.5 grid grid-cols-3 gap-2">
                          {(["yes", "partly", "no"] as ClarityAnswer[]).map((ans) => (
                            <button
                              key={ans}
                              type="button"
                              onClick={() => update("dutiesClear", ans)}
                              className={`min-h-[44px] rounded-xl border px-3 py-2 text-sm font-semibold capitalize transition ${
                                draft.dutiesClear === ans
                                  ? "border-blue-700 bg-blue-700 text-white"
                                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                              }`}
                            >
                              {ans}
                            </button>
                          ))}
                        </div>
                        {(draft.dutiesClear === "partly" || draft.dutiesClear === "no") && (
                          <input
                            type="text"
                            className={`mt-2 ${controlClasses()}`}
                            placeholder="Explain briefly (optional)"
                            value={draft.dutiesClearNote}
                            onChange={(e) => update("dutiesClearNote", e.target.value)}
                          />
                        )}
                      </div>

                      <div>
                        <span className="field-label">Were adequate tools &amp; resources available?</span>
                        <div className="mt-1.5 grid grid-cols-3 gap-2">
                          {(["yes", "partly", "no"] as ClarityAnswer[]).map((ans) => (
                            <button
                              key={ans}
                              type="button"
                              onClick={() => update("resourcesAdequate", ans)}
                              className={`min-h-[44px] rounded-xl border px-3 py-2 text-sm font-semibold capitalize transition ${
                                draft.resourcesAdequate === ans
                                  ? "border-blue-700 bg-blue-700 text-white"
                                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                              }`}
                            >
                              {ans}
                            </button>
                          ))}
                        </div>
                        {(draft.resourcesAdequate === "partly" || draft.resourcesAdequate === "no") && (
                          <input
                            type="text"
                            className={`mt-2 ${controlClasses()}`}
                            placeholder="What tools or resources were missing? (optional)"
                            value={draft.resourcesAdequateNote}
                            onChange={(e) => update("resourcesAdequateNote", e.target.value)}
                          />
                        )}
                      </div>
                    </div>

                    <div className="mt-4 border-t border-slate-100 pt-4">
                      <button
                        type="button"
                        onClick={() => setShowRoleDetails((v) => !v)}
                        className="py-1 text-left text-sm font-semibold text-blue-800 hover:text-blue-950"
                      >
                        {showRoleDetails
                          ? "− Hide detailed role notes"
                          : "+ Add role purpose, key duties & targets (optional)"}
                      </button>

                      {showRoleDetails && (
                        <div className="mt-4 grid gap-4 md:grid-cols-2">
                          <label className="block">
                            <span className="field-label">Main purpose of the position</span>
                            <textarea
                              rows={2}
                              className={`form-control ${TEXTAREA_MOBILE}`}
                              value={draft.rolePurpose}
                              onChange={(e) => update("rolePurpose", e.target.value)}
                            />
                          </label>
                          <label className="block">
                            <span className="field-label">Position the employee reports to</span>
                            <input
                              type="text"
                              className={controlClasses()}
                              value={draft.reportsTo}
                              onChange={(e) => update("reportsTo", e.target.value)}
                            />
                          </label>
                          <label className="block">
                            <span className="field-label">Key duties and responsibilities</span>
                            <textarea
                              rows={3}
                              className={`form-control ${TEXTAREA_MOBILE}`}
                              value={draft.keyDuties}
                              onChange={(e) => update("keyDuties", e.target.value)}
                            />
                          </label>
                          <label className="block">
                            <span className="field-label">Key work expectations / targets communicated</span>
                            <textarea
                              rows={3}
                              className={`form-control ${TEXTAREA_MOBILE}`}
                              value={draft.workExpectations}
                              onChange={(e) => update("workExpectations", e.target.value)}
                            />
                          </label>
                        </div>
                      )}
                    </div>
                  </Card>
                </>
              )}

              {/* STEP 2: CORE RATINGS & OBJECTIVES */}
              {draft.step === 2 && (
                <>
                  {/* Sticky score bar */}
                  <div className="sticky top-2 z-20 rounded-2xl border border-slate-200 bg-white/95 px-3.5 py-2.5 shadow-md backdrop-blur sm:top-3 sm:px-4 sm:py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                        <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-800 ring-1 ring-blue-200">
                          {ratedCount} / {CORE_PERFORMANCE_AREAS.length} rated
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
                        {showScaleGuide ? "Hide scale" : "Rating guide"}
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

                  <div
                    id={fieldDomId("coreRatings")}
                    tabIndex={-1}
                    className={`rounded-2xl outline-none sm:rounded-3xl ${
                      fieldErrorMap.coreRatings ? "ring-4 ring-rose-200" : ""
                    }`}
                  >
                    <Card
                      title="D. Core Performance Assessment"
                      subtitle="Tap a score for each area. Use N/O if there wasn't enough opportunity to observe. Comments are optional."
                    >
                      {fieldErrorMap.coreRatings && (
                        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                          {fieldErrorMap.coreRatings}
                        </div>
                      )}
                      <div className="space-y-3.5 sm:space-y-4">
                        {CORE_PERFORMANCE_AREAS.map((area, index) => {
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
                                  {commentVisible ? "Hide note" : "+ Add note"}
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
                                  placeholder={
                                    entry?.rating === "NO"
                                      ? "Briefly explain why this could not be observed (optional)"
                                      : "Specific example or evidence (optional)"
                                  }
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

                  <Card
                    title="E. Role-Specific Objectives & Deliverables"
                    subtitle="Enter at least one key duty, project, or target specific to this employee's role and select a rating (up to 5)."
                  >
                    <div className="space-y-4">
                      {(() => {
                        const firstUnratedIdx = draft.objectives.findIndex(
                          (item, index) =>
                            (index === 0 ||
                              item.objective.trim() ||
                              item.expected.trim() ||
                              item.actual.trim()) &&
                            !item.rating
                        );
                        return draft.objectives.map((row, idx) => {
                          const isPrimaryMissing = idx === 0 && Boolean(fieldErrorMap.objectivePrimary);
                          const isRatingMissing =
                            idx === firstUnratedIdx && Boolean(fieldErrorMap.objectiveRating);
                          return (
                            <div
                              key={idx}
                              className={`rounded-2xl border p-3.5 sm:p-4 ${
                                isPrimaryMissing || isRatingMissing
                                  ? "border-rose-300 bg-rose-50/40"
                                  : "border-slate-200 bg-slate-50/50"
                              }`}
                            >
                              <div className="mb-3 flex items-center justify-between">
                                <span className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500">
                                  Objective {idx + 1} {idx === 0 ? "*" : ""}
                                </span>
                                {draft.objectives.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      update(
                                        "objectives",
                                        draft.objectives.filter((_, i) => i !== idx)
                                      );
                                      clearFieldError("objectiveRating");
                                    }}
                                    className="text-xs font-semibold text-rose-700 hover:underline"
                                  >
                                    Remove
                                  </button>
                                )}
                              </div>
                              <div className="grid gap-3 md:grid-cols-2">
                                <div>
                                  <input
                                    id={idx === 0 ? fieldDomId("objectivePrimary") : undefined}
                                    type="text"
                                    className={`!bg-white ${controlClasses(
                                      isPrimaryMissing ? "objectivePrimary" : undefined
                                    )}`}
                                    placeholder={
                                      idx === 0
                                        ? "Objective or key responsibility *"
                                        : "Objective or key responsibility"
                                    }
                                    value={row.objective}
                                    aria-invalid={isPrimaryMissing}
                                    onChange={(e) => {
                                      const next = [...draft.objectives];
                                      next[idx] = { ...next[idx], objective: e.target.value };
                                      update("objectives", next);
                                      if (idx === 0 && e.target.value.trim()) {
                                        clearFieldError("objectivePrimary");
                                      }
                                    }}
                                  />
                                  {isPrimaryMissing && <FieldError message={fieldErrorMap.objectivePrimary} />}
                                </div>
                                <input
                                  type="text"
                                  className={`!bg-white ${controlClasses()}`}
                                  placeholder="Expected result / standard"
                                  value={row.expected}
                                  onChange={(e) => {
                                    const next = [...draft.objectives];
                                    next[idx] = { ...next[idx], expected: e.target.value };
                                    update("objectives", next);
                                  }}
                                />
                                <input
                                  type="text"
                                  className={`!bg-white ${controlClasses()}`}
                                  placeholder="Actual result / evidence"
                                  value={row.actual}
                                  onChange={(e) => {
                                    const next = [...draft.objectives];
                                    next[idx] = { ...next[idx], actual: e.target.value };
                                    update("objectives", next);
                                  }}
                                />
                                <div>
                                  <select
                                    id={idx === firstUnratedIdx ? fieldDomId("objectiveRating") : undefined}
                                    className={`!bg-white ${controlClasses(
                                      isRatingMissing ? "objectiveRating" : undefined
                                    )}`}
                                    value={row.rating}
                                    aria-invalid={isRatingMissing}
                                    onChange={(e) => {
                                      const next = [...draft.objectives];
                                      next[idx] = { ...next[idx], rating: e.target.value as RatingCode | "" };
                                      update("objectives", next);
                                      if (e.target.value) clearFieldError("objectiveRating");
                                    }}
                                  >
                                    <option value="">Select rating *</option>
                                    {RATING_OPTIONS.map((opt) => (
                                      <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                      </option>
                                    ))}
                                  </select>
                                  {isRatingMissing && <FieldError message={fieldErrorMap.objectiveRating} />}
                                </div>
                              </div>
                            </div>
                          );
                        });
                      })()}

                      {draft.objectives.length < 5 && (
                        <button
                          type="button"
                          onClick={() => update("objectives", [...draft.objectives, emptyObjective()])}
                          className="secondary-button min-h-[44px] w-full text-xs sm:w-auto"
                        >
                          + Add another objective
                        </button>
                      )}
                    </div>
                  </Card>
                </>
              )}

              {/* STEP 3: SUMMARY, FEEDBACK & 2027 PLAN */}
              {draft.step === 3 && (
                <>
                  <Card
                    title="I. Overall Performance Summary"
                    subtitle="Select the overall rating for 2026 and recommended follow-up action."
                  >
                    {averageRating !== null && (
                      <div className="mb-4 flex flex-col gap-2 rounded-xl bg-blue-50 px-3.5 py-3 text-sm text-blue-900 sm:flex-row sm:items-center sm:justify-between sm:px-4">
                        <span>
                          Section D average: <strong>{averageRating.toFixed(2)} / 5.00</strong>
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
                        {RATING_OPTIONS.map((opt) => {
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
                        {SUMMARY_RECOMMENDED_ACTIONS.map((act) => {
                          const checked = draft.recommendedActions.includes(act.value);
                          return (
                            <button
                              key={act.value}
                              type="button"
                              onClick={() => toggleArrayItem("recommendedActions", act.value)}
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
                      {draft.recommendedActions.includes("other") && (
                        <input
                          type="text"
                          className={`mt-2 ${controlClasses()}`}
                          placeholder="Specify other recommended action"
                          value={draft.recommendedActionOther}
                          onChange={(e) => update("recommendedActionOther", e.target.value)}
                        />
                      )}
                    </div>

                    <div className="mt-5 grid gap-4 md:grid-cols-2">
                      <label className="block md:col-span-2">
                        <span className="field-label">Key reason for overall rating *</span>
                        <textarea
                          id={fieldDomId("overallReason")}
                          rows={2}
                          className={textareaClasses("overallReason")}
                          placeholder="Explain the key reason supporting the overall score"
                          value={draft.overallReason}
                          aria-invalid={Boolean(fieldErrorMap.overallReason)}
                          required
                          onChange={(e) => update("overallReason", e.target.value)}
                        />
                        <FieldError message={fieldErrorMap.overallReason} />
                      </label>
                      <label className="block">
                        <span className="field-label">Most important contribution (optional)</span>
                        <input
                          type="text"
                          className={controlClasses()}
                          value={draft.mostImportantContribution}
                          onChange={(e) => update("mostImportantContribution", e.target.value)}
                        />
                      </label>
                      <label className="block">
                        <span className="field-label">Most important improvement priority (optional)</span>
                        <input
                          type="text"
                          className={controlClasses()}
                          value={draft.mostImportantImprovement}
                          onChange={(e) => update("mostImportantImprovement", e.target.value)}
                        />
                      </label>
                    </div>
                  </Card>

                  <Card
                    title="F, G & H. Achievements, Challenges & Strengths"
                    subtitle="Compulsory sections — complete the required fields (*) for achievements, performance gaps/challenges, and strengths & development."
                  >
                    <div className="space-y-6">
                      {/* Section F */}
                      <div>
                        <h3 className="mb-3 text-xs font-bold uppercase tracking-[0.14em] text-blue-800">
                          F. Achievements and Contributions
                        </h3>
                        <div className="grid gap-4 md:grid-cols-2">
                          <label className="block">
                            <span className="field-label">Most significant achievements in 2026 *</span>
                            <textarea
                              id={fieldDomId("achSignificant")}
                              rows={2}
                              className={textareaClasses("achSignificant")}
                              value={draft.achievements.significant}
                              aria-invalid={Boolean(fieldErrorMap.achSignificant)}
                              required
                              onChange={(e) => {
                                update("achievements", { ...draft.achievements, significant: e.target.value });
                                if (e.target.value.trim()) clearFieldError("achSignificant");
                              }}
                            />
                            <FieldError message={fieldErrorMap.achSignificant} />
                          </label>
                          <label className="block">
                            <span className="field-label">Contribution to unit / subsidiary *</span>
                            <textarea
                              id={fieldDomId("achUnitContribution")}
                              rows={2}
                              className={textareaClasses("achUnitContribution")}
                              value={draft.achievements.unitContribution}
                              aria-invalid={Boolean(fieldErrorMap.achUnitContribution)}
                              required
                              onChange={(e) => {
                                update("achievements", {
                                  ...draft.achievements,
                                  unitContribution: e.target.value
                                });
                                if (e.target.value.trim()) clearFieldError("achUnitContribution");
                              }}
                            />
                            <FieldError message={fieldErrorMap.achUnitContribution} />
                          </label>
                          <label className="block">
                            <span className="field-label">Initiative, innovation or extra responsibility *</span>
                            <textarea
                              id={fieldDomId("achInitiative")}
                              rows={2}
                              className={textareaClasses("achInitiative")}
                              value={draft.achievements.initiative}
                              aria-invalid={Boolean(fieldErrorMap.achInitiative)}
                              required
                              onChange={(e) => {
                                update("achievements", { ...draft.achievements, initiative: e.target.value });
                                if (e.target.value.trim()) clearFieldError("achInitiative");
                              }}
                            />
                            <FieldError message={fieldErrorMap.achInitiative} />
                          </label>
                          <label className="block">
                            <span className="field-label">Positive feedback or notable outcomes (if applicable)</span>
                            <textarea
                              rows={2}
                              className={`form-control ${TEXTAREA_MOBILE}`}
                              value={draft.achievements.positiveFeedback}
                              onChange={(e) =>
                                update("achievements", {
                                  ...draft.achievements,
                                  positiveFeedback: e.target.value
                                })
                              }
                            />
                          </label>
                        </div>
                      </div>

                      {/* Section G */}
                      <div className="border-t border-slate-100 pt-5">
                        <h3 className="mb-3 text-xs font-bold uppercase tracking-[0.14em] text-blue-800">
                          G. Performance Gaps and Challenges
                        </h3>
                        <div className="grid gap-4 md:grid-cols-2">
                          <label className="block">
                            <span className="field-label">Areas where performance fell below expectations *</span>
                            <textarea
                              id={fieldDomId("gapsBelowExpectations")}
                              rows={2}
                              className={textareaClasses("gapsBelowExpectations")}
                              placeholder="Note specific areas, or write 'None' if all expectations were met"
                              value={draft.gaps.belowExpectations}
                              aria-invalid={Boolean(fieldErrorMap.gapsBelowExpectations)}
                              required
                              onChange={(e) => {
                                update("gaps", { ...draft.gaps, belowExpectations: e.target.value });
                                if (e.target.value.trim()) clearFieldError("gapsBelowExpectations");
                              }}
                            />
                            <FieldError message={fieldErrorMap.gapsBelowExpectations} />
                          </label>
                          <label className="block">
                            <span className="field-label">Challenges affecting performance *</span>
                            <textarea
                              id={fieldDomId("gapsChallenges")}
                              rows={2}
                              className={textareaClasses("gapsChallenges")}
                              placeholder="Skills, resources, workload, process, instructions..."
                              value={draft.gaps.challenges}
                              aria-invalid={Boolean(fieldErrorMap.gapsChallenges)}
                              required
                              onChange={(e) => {
                                update("gaps", { ...draft.gaps, challenges: e.target.value });
                                if (e.target.value.trim()) clearFieldError("gapsChallenges");
                              }}
                            />
                            <FieldError message={fieldErrorMap.gapsChallenges} />
                          </label>
                          <label className="block">
                            <span className="field-label">Support or management action required *</span>
                            <textarea
                              id={fieldDomId("gapsSupportRequired")}
                              rows={2}
                              className={textareaClasses("gapsSupportRequired")}
                              value={draft.gaps.supportRequired}
                              aria-invalid={Boolean(fieldErrorMap.gapsSupportRequired)}
                              required
                              onChange={(e) => {
                                update("gaps", { ...draft.gaps, supportRequired: e.target.value });
                                if (e.target.value.trim()) clearFieldError("gapsSupportRequired");
                              }}
                            />
                            <FieldError message={fieldErrorMap.gapsSupportRequired} />
                          </label>
                          <label className="block">
                            <span className="field-label">Matters requiring referral / further review (if any)</span>
                            <textarea
                              rows={2}
                              className={`form-control ${TEXTAREA_MOBILE}`}
                              value={draft.gaps.referralMatters}
                              onChange={(e) =>
                                update("gaps", { ...draft.gaps, referralMatters: e.target.value })
                              }
                            />
                          </label>
                        </div>
                      </div>

                      {/* Section H */}
                      <div className="border-t border-slate-100 pt-5">
                        <h3 className="mb-3 text-xs font-bold uppercase tracking-[0.14em] text-blue-800">
                          H. Strengths and Development Needs
                        </h3>
                        <div className="grid gap-4 md:grid-cols-2">
                          <label className="block">
                            <span className="field-label">Strengths to retain and build on *</span>
                            <textarea
                              id={fieldDomId("sdStrengths")}
                              rows={2}
                              className={textareaClasses("sdStrengths")}
                              value={draft.strengthsDevelopment.strengths}
                              aria-invalid={Boolean(fieldErrorMap.sdStrengths)}
                              required
                              onChange={(e) => {
                                update("strengthsDevelopment", {
                                  ...draft.strengthsDevelopment,
                                  strengths: e.target.value
                                });
                                if (e.target.value.trim()) clearFieldError("sdStrengths");
                              }}
                            />
                            <FieldError message={fieldErrorMap.sdStrengths} />
                          </label>
                          <label className="block">
                            <span className="field-label">Skills / behaviours to strengthen *</span>
                            <textarea
                              id={fieldDomId("sdSkills")}
                              rows={2}
                              className={textareaClasses("sdSkills")}
                              value={draft.strengthsDevelopment.skillsToStrengthen}
                              aria-invalid={Boolean(fieldErrorMap.sdSkills)}
                              required
                              onChange={(e) => {
                                update("strengthsDevelopment", {
                                  ...draft.strengthsDevelopment,
                                  skillsToStrengthen: e.target.value
                                });
                                if (e.target.value.trim()) clearFieldError("sdSkills");
                              }}
                            />
                            <FieldError message={fieldErrorMap.sdSkills} />
                          </label>
                          <label className="block md:col-span-2">
                            <span className="field-label">Recommended development action *</span>
                            <input
                              id={fieldDomId("sdAction")}
                              type="text"
                              className={controlClasses("sdAction")}
                              value={draft.strengthsDevelopment.developmentAction}
                              aria-invalid={Boolean(fieldErrorMap.sdAction)}
                              required
                              onChange={(e) => {
                                update("strengthsDevelopment", {
                                  ...draft.strengthsDevelopment,
                                  developmentAction: e.target.value
                                });
                                if (e.target.value.trim()) clearFieldError("sdAction");
                              }}
                            />
                            <FieldError message={fieldErrorMap.sdAction} />
                          </label>
                        </div>
                      </div>
                    </div>
                  </Card>

                  <Card
                    title="J. 2027 Improvement & Development Plan (Optional)"
                    subtitle="Agree up to 3 practical, time-bound actions for 2027."
                  >
                    <div className="space-y-4">
                      {draft.developmentPlan.map((row, idx) => (
                        <div key={idx} className="rounded-2xl border border-slate-200 bg-slate-50/50 p-3.5 sm:p-4">
                          <div className="mb-3 flex items-center justify-between">
                            <span className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500">
                              2027 Action {idx + 1}
                            </span>
                            {draft.developmentPlan.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  update(
                                    "developmentPlan",
                                    draft.developmentPlan.filter((_, i) => i !== idx)
                                  )
                                }
                                className="text-xs font-semibold text-rose-700 hover:underline"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                          <div className="grid gap-3 md:grid-cols-2">
                            <input
                              type="text"
                              className={`!bg-white ${controlClasses()}`}
                              placeholder="Development / improvement objective"
                              value={row.objective}
                              onChange={(e) => {
                                const next = [...draft.developmentPlan];
                                next[idx] = { ...next[idx], objective: e.target.value };
                                update("developmentPlan", next);
                              }}
                            />
                            <input
                              type="text"
                              className={`!bg-white ${controlClasses()}`}
                              placeholder="Action / support required"
                              value={row.action}
                              onChange={(e) => {
                                const next = [...draft.developmentPlan];
                                next[idx] = { ...next[idx], action: e.target.value };
                                update("developmentPlan", next);
                              }}
                            />
                            <input
                              type="text"
                              className={`!bg-white ${controlClasses()}`}
                              placeholder="Responsible person"
                              value={row.responsible}
                              onChange={(e) => {
                                const next = [...draft.developmentPlan];
                                next[idx] = { ...next[idx], responsible: e.target.value };
                                update("developmentPlan", next);
                              }}
                            />
                            <input
                              type="date"
                              className={`!bg-white ${controlClasses()}`}
                              value={row.dueDate}
                              onChange={(e) => {
                                const next = [...draft.developmentPlan];
                                next[idx] = { ...next[idx], dueDate: e.target.value };
                                update("developmentPlan", next);
                              }}
                            />
                            <input
                              type="text"
                              className={`!bg-white md:col-span-2 ${controlClasses()}`}
                              placeholder="How success will be verified"
                              value={row.verification}
                              onChange={(e) => {
                                const next = [...draft.developmentPlan];
                                next[idx] = { ...next[idx], verification: e.target.value };
                                update("developmentPlan", next);
                              }}
                            />
                          </div>
                        </div>
                      ))}

                      {draft.developmentPlan.length < 3 && (
                        <button
                          type="button"
                          onClick={() => update("developmentPlan", [...draft.developmentPlan, emptyDevPlan()])}
                          className="secondary-button min-h-[44px] w-full text-xs sm:w-auto"
                        >
                          + Add 2027 action
                        </button>
                      )}
                    </div>
                  </Card>
                </>
              )}

              {/* STEP 4: EMPLOYEE VOICE & SIGN-OFF */}
              {draft.step === 4 && (
                <>
                  <Card
                    title="K. Employee Comments and Self-Assessment"
                    subtitle="Give the employee a chance to share their own view of 2026 and priorities for 2027."
                  >
                    <div className="grid gap-4 md:grid-cols-2">
                      <label className="block">
                        <span className="field-label">Most important achievement in 2026</span>
                        <textarea
                          rows={2}
                          className={`form-control ${TEXTAREA_MOBILE}`}
                          value={draft.employeeSelf.achievement}
                          onChange={(e) =>
                            update("employeeSelf", { ...draft.employeeSelf, achievement: e.target.value })
                          }
                        />
                      </label>
                      <label className="block">
                        <span className="field-label">Challenges that affected performance</span>
                        <textarea
                          rows={2}
                          className={`form-control ${TEXTAREA_MOBILE}`}
                          value={draft.employeeSelf.challenges}
                          onChange={(e) =>
                            update("employeeSelf", { ...draft.employeeSelf, challenges: e.target.value })
                          }
                        />
                      </label>
                      <label className="block">
                        <span className="field-label">Skills, tools or support that would help</span>
                        <textarea
                          rows={2}
                          className={`form-control ${TEXTAREA_MOBILE}`}
                          value={draft.employeeSelf.supportNeeded}
                          onChange={(e) =>
                            update("employeeSelf", { ...draft.employeeSelf, supportNeeded: e.target.value })
                          }
                        />
                      </label>
                      <label className="block">
                        <span className="field-label">Priorities for improvement in 2027</span>
                        <textarea
                          rows={2}
                          className={`form-control ${TEXTAREA_MOBILE}`}
                          value={draft.employeeSelf.priorities2027}
                          onChange={(e) =>
                            update("employeeSelf", { ...draft.employeeSelf, priorities2027: e.target.value })
                          }
                        />
                      </label>
                    </div>
                  </Card>

                  <Card
                    title="L. Appraiser's Recommendation"
                    subtitle="Tick any recommendations that apply."
                  >
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {APPRAISER_RECOMMENDATIONS.map((rec) => {
                        const checked = draft.appraiserRecommendations.includes(rec.value);
                        return (
                          <button
                            key={rec.value}
                            type="button"
                            onClick={() => toggleArrayItem("appraiserRecommendations", rec.value)}
                            className={`flex min-h-[46px] items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-sm transition ${
                              checked
                                ? "border-blue-700 bg-blue-50 font-semibold text-blue-950"
                                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            <span
                              className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[11px] ${
                                checked
                                  ? "border-blue-700 bg-blue-700 text-white"
                                  : "border-slate-300 bg-white"
                              }`}
                            >
                              {checked ? "✓" : ""}
                            </span>
                            <span>{rec.label}</span>
                          </button>
                        );
                      })}
                    </div>
                    {draft.appraiserRecommendations.includes("other") && (
                      <input
                        type="text"
                        className={`mt-3 ${controlClasses()}`}
                        placeholder="Specify other recommendation"
                        value={draft.appraiserRecommendationOther}
                        onChange={(e) => update("appraiserRecommendationOther", e.target.value)}
                      />
                    )}
                  </Card>

                  <Card
                    title="M. Discussion, Acknowledgement & Sign-off"
                    subtitle="Acknowledgement confirms the discussion took place and the employee could comment. It does not require agreement with every rating."
                  >
                    <label className="block">
                      <span className="field-label">Employee comments / disagreement (if any)</span>
                      <textarea
                        rows={2}
                        className={`form-control ${TEXTAREA_MOBILE}`}
                        placeholder="Record any point the employee disagrees with (optional)"
                        value={draft.employeeDisagreement}
                        onChange={(e) => update("employeeDisagreement", e.target.value)}
                      />
                    </label>

                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                      <label className="block">
                        <span className="field-label">Employee name (acknowledgement)</span>
                        <input
                          type="text"
                          className={controlClasses()}
                          value={draft.employeeAckName}
                          onChange={(e) => update("employeeAckName", e.target.value)}
                        />
                      </label>
                      <label className="block">
                        <span className="field-label">Employee date</span>
                        <input
                          type="date"
                          className={controlClasses()}
                          value={draft.employeeAckDate}
                          onChange={(e) => update("employeeAckDate", e.target.value)}
                        />
                      </label>

                      <label className="block">
                        <span className="field-label">Immediate supervisor / appraiser name</span>
                        <input
                          type="text"
                          className={controlClasses()}
                          value={draft.supervisorAckName}
                          onChange={(e) => update("supervisorAckName", e.target.value)}
                        />
                      </label>
                      <label className="block">
                        <span className="field-label">Supervisor date</span>
                        <input
                          type="date"
                          className={controlClasses()}
                          value={draft.supervisorAckDate}
                          onChange={(e) => update("supervisorAckDate", e.target.value)}
                        />
                      </label>

                      <label className="block">
                        <span className="field-label">Head of Unit / General Manager (if applicable)</span>
                        <input
                          type="text"
                          className={controlClasses()}
                          placeholder="Optional"
                          value={draft.headOfUnitName}
                          onChange={(e) => update("headOfUnitName", e.target.value)}
                        />
                      </label>
                      <label className="block">
                        <span className="field-label">Head of Unit / GM date</span>
                        <input
                          type="date"
                          className={controlClasses()}
                          value={draft.headOfUnitDate}
                          onChange={(e) => update("headOfUnitDate", e.target.value)}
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
                          <strong>Confirmation:</strong> We confirm that the 2026 performance appraisal discussion took
                          place and that the employee had an opportunity to review and comment. This form goes straight
                          to the Office of Administration for confidential filing (Section N).
                        </span>
                      </label>
                      <FieldError message={fieldErrorMap.discussionConfirmed} />
                    </div>
                  </Card>
                </>
              )}

              {/* Thumb-friendly sticky bottom controls on mobile, card bar on desktop */}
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

                  {draft.step < 4 ? (
                    <button type="button" onClick={handleNext} className="primary-button min-h-[46px] flex-1 sm:flex-initial sm:px-6">
                      Continue →
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={busy}
                      className="primary-button min-h-[46px] flex-1 disabled:opacity-60 sm:flex-initial sm:px-6"
                    >
                      {busy ? "Submitting..." : "Submit 2026 Appraisal"}
                    </button>
                  )}
                </div>
              </div>
            </form>

            <p className="mt-6 text-center text-xs text-slate-500">
              Confidential — for official Tanjuriel Corporation performance management use only. Do not circulate
              completed appraisals in open staff or WhatsApp groups.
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
