export type RatingCode = "5" | "4" | "3" | "2" | "1" | "NO";

export type AppraisalType = "staff" | "management";

export type ManagementPositionCategory =
  | "general_manager"
  | "manager"
  | "administrator"
  | "principal"
  | "other";

export type ManagementSummaryData = {
  keyAchievements?: string;
  majorChallenges?: string;
  areasForImprovement?: string;
  strengthsDemonstrated?: string;
  leadershipGaps?: string;
};

export type ClarityAnswer = "yes" | "partly" | "no";

export type AppraisalEmploymentType =
  | "permanent"
  | "contract"
  | "temporary"
  | "casual"
  | "intern_nysc"
  | "other";

export type CoreRatingEntry = {
  rating: RatingCode;
  comment?: string;
};

export type CoreRatingsMap = Record<string, CoreRatingEntry>;

export type ObjectiveRow = {
  objective: string;
  expected: string;
  actual: string;
  rating: RatingCode | "";
};

export type DevPlanRow = {
  objective: string;
  action: string;
  responsible: string;
  dueDate: string;
  verification: string;
};

export type AchievementsData = {
  significant?: string;
  unitContribution?: string;
  initiative?: string;
  positiveFeedback?: string;
};

export type GapsData = {
  belowExpectations?: string;
  challenges?: string;
  supportRequired?: string;
  referralMatters?: string;
};

export type StrengthsDevData = {
  strengths?: string;
  skillsToStrengthen?: string;
  developmentAction?: string;
};

export type EmployeeSelfData = {
  achievement?: string;
  challenges?: string;
  supportNeeded?: string;
  priorities2027?: string;
};

export type AdminReviewData = {
  allSectionsComplete?: "yes" | "no" | "";
  roleChecked?: "yes" | "no" | "";
  evidenceProvided?: "yes" | "no" | "";
  employeeCommentsRecorded?: "yes" | "no" | "";
  developmentActionsIdentified?: "yes" | "no" | "";
  furtherAction?: string;
  dateReceived?: string;
  reviewerName?: string;
  notes?: string;
};

export type AppraisalRecord = {
  id: string;
  reference_code: string;
  appraisal_type?: AppraisalType;
  position_category?: ManagementPositionCategory | null;
  management_summary?: ManagementSummaryData | null;
  review_year: number;
  status: "submitted" | "admin_reviewed" | "archived";
  staff_id: string | null;
  is_unlisted_staff: boolean;
  employee_name: string;
  employee_number: string | null;
  job_title: string;
  subsidiary_id: string | null;
  department_id: string | null;
  subsidiary_name: string | null;
  department_name: string | null;
  work_location: string | null;
  employment_type: AppraisalEmploymentType;
  employment_type_other: string | null;
  commencement_date: string | null;
  supervisor_name: string;
  supervisor_position: string | null;
  review_period: string;
  meeting_date: string;
  role_purpose: string | null;
  key_duties: string | null;
  reports_to: string | null;
  work_expectations: string | null;
  duties_clear: ClarityAnswer | null;
  duties_clear_note: string | null;
  resources_adequate: ClarityAnswer | null;
  resources_adequate_note: string | null;
  core_ratings: CoreRatingsMap;
  average_rating: number | null;
  objectives: ObjectiveRow[];
  achievements: AchievementsData;
  gaps: GapsData;
  strengths_development: StrengthsDevData;
  overall_rating: RatingCode;
  overall_reason: string | null;
  most_important_contribution: string | null;
  most_important_improvement: string | null;
  recommended_actions: string[];
  recommended_action_other: string | null;
  development_plan: DevPlanRow[];
  employee_self: EmployeeSelfData;
  appraiser_recommendations: string[];
  appraiser_recommendation_other: string | null;
  employee_disagreement: string | null;
  employee_ack_name: string | null;
  employee_ack_date: string | null;
  supervisor_ack_name: string | null;
  supervisor_ack_date: string | null;
  head_of_unit_name: string | null;
  head_of_unit_date: string | null;
  discussion_confirmed: boolean;
  admin_review: AdminReviewData;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
};

export const APPRAISAL_EMPLOYMENT_TYPES: Array<{ value: AppraisalEmploymentType; label: string }> = [
  { value: "permanent", label: "Permanent" },
  { value: "contract", label: "Contract" },
  { value: "temporary", label: "Temporary" },
  { value: "casual", label: "Casual" },
  { value: "intern_nysc", label: "Intern / NYSC" },
  { value: "other", label: "Other" }
];

export const RATING_OPTIONS: Array<{
  value: RatingCode;
  shortLabel: string;
  label: string;
  interpretation: string;
}> = [
  {
    value: "5",
    shortLabel: "Outstanding",
    label: "5 — Outstanding",
    interpretation: "Consistently exceeds agreed expectations. Exceptional, sustained contribution supported by evidence."
  },
  {
    value: "4",
    shortLabel: "Exceeds",
    label: "4 — Exceeds expectations",
    interpretation: "Frequently performs above the expected standard. Strong contribution beyond normal role requirements."
  },
  {
    value: "3",
    shortLabel: "Meets",
    label: "3 — Meets expectations",
    interpretation: "Reliably performs required duties and standards. Competent and satisfactory performance."
  },
  {
    value: "2",
    shortLabel: "Needs imp.",
    label: "2 — Needs improvement",
    interpretation: "Meets some expectations but has material gaps. Improvement and support required within an agreed period."
  },
  {
    value: "1",
    shortLabel: "Unsatisf.",
    label: "1 — Unsatisfactory",
    interpretation: "Frequently fails to meet essential requirements. Significant gaps; documented improvement plan required."
  },
  {
    value: "NO",
    shortLabel: "N/O",
    label: "N/O — Not observed",
    interpretation: "Insufficient opportunity or evidence to assess. Do not score; explain briefly in comments."
  }
];

export const CORE_PERFORMANCE_AREAS: Array<{
  key: string;
  title: string;
  description: string;
}> = [
  {
    key: "job_knowledge",
    title: "Job knowledge and competence",
    description: "Understands the role, procedures, technical knowledge and required skills."
  },
  {
    key: "quality_accuracy",
    title: "Quality and accuracy of work",
    description: "Produces complete, accurate and reliable work to the required standard."
  },
  {
    key: "productivity",
    title: "Productivity and output",
    description: "Completes an appropriate volume of work and contributes to unit objectives."
  },
  {
    key: "timeliness",
    title: "Timeliness and dependability",
    description: "Meets deadlines, keeps commitments and can be relied upon."
  },
  {
    key: "attendance",
    title: "Attendance and punctuality",
    description: "Observes approved working hours and attendance / notification procedures."
  },
  {
    key: "initiative",
    title: "Initiative and problem-solving",
    description: "Identifies issues, takes appropriate initiative and proposes practical solutions."
  },
  {
    key: "communication",
    title: "Communication and reporting",
    description: "Communicates clearly, provides timely updates and follows reporting channels."
  },
  {
    key: "teamwork",
    title: "Teamwork and collaboration",
    description: "Works constructively with colleagues and supports shared objectives."
  },
  {
    key: "professional_conduct",
    title: "Professional conduct and respect",
    description: "Demonstrates courtesy, discipline, integrity and respect for others."
  },
  {
    key: "accountability",
    title: "Accountability and ownership",
    description: "Accepts responsibility, follows through and responds constructively to feedback."
  },
  {
    key: "compliance",
    title: "Compliance and procedures",
    description: "Follows approved policies, instructions, safety requirements and controls."
  },
  {
    key: "stewardship",
    title: "Stewardship of resources",
    description: "Uses company time, funds, equipment, information and assets responsibly."
  },
  {
    key: "stakeholder_service",
    title: "Customer / stakeholder service",
    description: "Treats clients, students, patients, partners or stakeholders appropriately, where relevant."
  },
  {
    key: "adaptability",
    title: "Adaptability and learning",
    description: "Responds constructively to change and applies learning to improve work."
  }
];

export const SUMMARY_RECOMMENDED_ACTIONS = [
  { value: "recognition", label: "Recognition" },
  { value: "maintain", label: "Maintain performance" },
  { value: "coaching", label: "Coaching" },
  { value: "training", label: "Training" },
  { value: "pip", label: "Performance Improvement Plan" },
  { value: "other", label: "Other" }
] as const;

export const APPRAISER_RECOMMENDATIONS = [
  { value: "continue_current_role", label: "Continue in current role with agreed objectives" },
  { value: "recognition_commendation", label: "Recognition / commendation (subject to approval)" },
  { value: "training_coaching", label: "Training / coaching / mentoring" },
  { value: "additional_supervision", label: "Additional supervision or support" },
  { value: "role_clarification", label: "Role clarification / updated job description" },
  { value: "pip", label: "Performance Improvement Plan" },
  { value: "hr_admin_review", label: "Further review by HR / Administration" },
  { value: "other", label: "Other recommendation" }
] as const;

export const ADMIN_CHECKLIST_ITEMS: Array<{
  key: keyof Pick<
    AdminReviewData,
    | "allSectionsComplete"
    | "roleChecked"
    | "evidenceProvided"
    | "employeeCommentsRecorded"
    | "developmentActionsIdentified"
  >;
  label: string;
}> = [
  { key: "allSectionsComplete", label: "Appraisal form completed for all required sections" },
  { key: "roleChecked", label: "Role / job description checked" },
  { key: "evidenceProvided", label: "Evidence and comments provided for ratings" },
  { key: "employeeCommentsRecorded", label: "Employee comments recorded" },
  { key: "developmentActionsIdentified", label: "Development actions and review dates identified" }
];

export const MANAGEMENT_POSITION_CATEGORIES: Array<{
  value: ManagementPositionCategory;
  label: string;
}> = [
  { value: "general_manager", label: "General Manager" },
  { value: "manager", label: "Manager" },
  { value: "administrator", label: "Administrator" },
  { value: "principal", label: "Principal" },
  { value: "other", label: "Other" }
];

export const MANAGEMENT_CORE_AREAS: Array<{
  key: string;
  title: string;
  description: string;
}> = [
  {
    key: "leadership_direction",
    title: "Leadership and direction",
    description: "Provides direction, sets priorities and leads by example."
  },
  {
    key: "planning_organisation",
    title: "Planning and organisation",
    description: "Plans work, sets targets and organises people and resources."
  },
  {
    key: "execution_results",
    title: "Execution and results",
    description: "Delivers agreed responsibilities and follows through on decisions."
  },
  {
    key: "staff_supervision",
    title: "Staff supervision and development",
    description: "Delegates, guides, motivates and develops staff."
  },
  {
    key: "communication_reporting",
    title: "Communication and reporting",
    description: "Communicates clearly and submits accurate, timely reports."
  },
  {
    key: "accountability_discipline",
    title: "Accountability and discipline",
    description: "Takes ownership, addresses gaps and applies standards fairly."
  },
  {
    key: "admin_operational_control",
    title: "Administrative / operational control",
    description: "Maintains records, processes, attendance and required procedures."
  },
  {
    key: "teamwork_collaboration",
    title: "Teamwork and collaboration",
    description: "Works constructively with colleagues, other units and management."
  },
  {
    key: "integrity_stewardship",
    title: "Integrity and stewardship",
    description: "Demonstrates honesty and uses company resources responsibly."
  },
  {
    key: "problem_solving_initiative",
    title: "Problem-solving and initiative",
    description: "Identifies issues, recommends solutions and escalates appropriately."
  }
];

export const MANAGEMENT_RECOMMENDED_ACTIONS = [
  { value: "continue_in_role", label: "Continue in role" },
  { value: "recognition", label: "Recognition (subject to approval)" },
  { value: "coaching_training", label: "Coaching / training" },
  { value: "closer_supervision", label: "Closer supervision" },
  { value: "pip", label: "Performance Improvement Plan" },
  { value: "further_management_review", label: "Further management review" }
] as const;

export function positionCategoryLabel(
  category: string | null | undefined,
  jobTitle?: string | null
): string {
  const match = MANAGEMENT_POSITION_CATEGORIES.find((item) => item.value === category);
  if (category === "other" && jobTitle) return `Other (${jobTitle})`;
  if (match) return match.label;
  return jobTitle || "—";
}

export function computeAverageRating(
  coreRatings: CoreRatingsMap,
  areas: Array<{ key: string }> = CORE_PERFORMANCE_AREAS
): number | null {
  let sum = 0;
  let count = 0;
  for (const area of areas) {
    const entry = coreRatings[area.key];
    if (!entry) continue;
    const numeric = Number(entry.rating);
    if (Number.isFinite(numeric) && numeric >= 1 && numeric <= 5) {
      sum += numeric;
      count += 1;
    }
  }
  if (!count) return null;
  return Math.round((sum / count) * 100) / 100;
}

export function suggestedOverallRating(avg: number | null): RatingCode | null {
  if (avg === null) return null;
  const rounded = Math.min(5, Math.max(1, Math.round(avg)));
  return String(rounded) as RatingCode;
}

export function ratingLabel(code: string | null | undefined): string {
  const match = RATING_OPTIONS.find((item) => item.value === code);
  return match ? match.label : code || "—";
}

export function employmentTypeLabel(code: string | null | undefined, other?: string | null): string {
  if (code === "other" && other) return `Other (${other})`;
  const match = APPRAISAL_EMPLOYMENT_TYPES.find((item) => item.value === code);
  return match ? match.label : code || "—";
}

export function mapStaffEmploymentType(raw: string | null | undefined): AppraisalEmploymentType {
  const text = String(raw ?? "").toLowerCase();
  if (text.includes("contract")) return "contract";
  if (text.includes("temp")) return "temporary";
  if (text.includes("casual")) return "casual";
  if (text.includes("intern") || text.includes("nysc")) return "intern_nysc";
  if (text.includes("consult")) return "other";
  return "permanent";
}

export function generateAppraisalReference(year = 2026, type: AppraisalType = "staff") {
  const stamp = Date.now().toString(36).toUpperCase().slice(-5);
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  const prefix = type === "management" ? "TAN-MGT" : "TAN-APR";
  return `${prefix}-${year}-${stamp}${rand}`;
}
