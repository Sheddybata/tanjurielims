export type AnnualReportStatus = "submitted" | "reviewed" | "archived";
export type ItemProgressStatus = "Completed" | "Ongoing" | "Pending";

export interface KeyActivityRow {
  activity: string;
  expectedOutcome: string;
  status: ItemProgressStatus;
  remarks: string;
}

export interface AchievementRow {
  target: string;
  achievement: string;
  evidence: string;
  remarks: string;
}

export interface OperationalAreaRow {
  area: string;
  activitiesProgress: string;
  outstandingIssues: string;
}

export interface FinancialResourceRow {
  description: string;
  amountQuantity: string;
  remarks: string;
}

export interface ReportAttachment {
  name: string;
  path: string;
  size: number;
  contentType: string;
  uploadedAt: string;
  signedUrl?: string | null;
}

export interface ChallengeRow {
  challenge: string;
  effectOnOperations: string;
  actionTaken: string;
  supportRequired: string;
}

export interface ComplianceDirectiveRow {
  directive: string;
  dateIssued: string;
  actionTaken: string;
  status: ItemProgressStatus;
  remarks: string;
}

export interface RecommendationRow {
  gap: string;
  recommendation: string;
  expectedOutcome: string;
}

export interface NextPeriodPlanRow {
  activity: string;
  expectedResult: string;
  timeline: string;
  responsiblePerson: string;
}

export interface ManagementSupportRow {
  matter: string;
  reason: string;
  decisionRequired: string;
}

export interface AnnualReportAdminReview {
  reviewedByName?: string;
  observations?: string;
  actionRequired?: string;
  reviewDate?: string;
}

export interface AnnualReportRecord {
  id: string;
  reference_code: string;
  view_pin?: string;
  report_year: number;
  reporting_period: string;
  period_covered: string;
  status: AnnualReportStatus;
  submitted_by_user_id: string | null;
  staff_id: string | null;
  is_unlisted_officer: boolean;
  officer_name: string;
  designation: string;
  subsidiary_id: string | null;
  department_id: string | null;
  subsidiary_name: string | null;
  department_name: string | null;
  unit_label: string | null;
  location: string | null;
  submission_date: string;
  submitted_to: string;
  executive_summary: string;
  key_activities: KeyActivityRow[];
  achievements: AchievementRow[];
  has_supervised_staff: boolean;
  staff_performance_summary: string | null;
  staff_issues: string | null;
  operations_activities: OperationalAreaRow[];
  financial_resources: FinancialResourceRow[];
  financial_notes: string | null;
  attachments: ReportAttachment[];
  challenges: ChallengeRow[];
  compliance_directives: ComplianceDirectiveRow[];
  recommendations: RecommendationRow[];
  next_period_plan: NextPeriodPlanRow[];
  management_support: ManagementSupportRow[];
  conclusion: string;
  declaration_confirmed: boolean;
  declarant_name: string;
  declarant_designation: string;
  declarant_date: string;
  admin_review: AnnualReportAdminReview;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export const ACTIVITY_STATUS_OPTIONS: ItemProgressStatus[] = ["Completed", "Ongoing", "Pending"];

export const STANDARD_OPERATIONAL_AREAS: string[] = [
  "Office / Facility Management",
  "Records and Documentation",
  "Communication and Reporting",
  "Equipment and Asset Management",
  "Compliance with Directives and Procedures",
  "Other Relevant Operations"
];

export const SUGGESTED_FINANCIAL_DESCRIPTIONS: string[] = [
  "Approved Budget / Allocation",
  "Expenditure",
  "Outstanding Financial Obligations",
  "Resources Required"
];

export const REPORT_STATUS_META: Record<AnnualReportStatus, { label: string; badge: string }> = {
  submitted: { label: "Pending Review", badge: "bg-amber-50 text-amber-800 border-amber-200" },
  reviewed: { label: "Reviewed", badge: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  archived: { label: "Archived", badge: "bg-slate-100 text-slate-700 border-slate-200" }
};

export const ITEM_STATUS_BADGE: Record<ItemProgressStatus, string> = {
  Completed: "bg-emerald-50 text-emerald-800 border-emerald-200",
  Ongoing: "bg-sky-50 text-sky-800 border-sky-200",
  Pending: "bg-amber-50 text-amber-800 border-amber-200"
};

export const MAX_ATTACHMENT_FILES = 5;
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_ATTACHMENT_ACCEPT =
  ".pdf,.xls,.xlsx,.csv,.doc,.docx,.png,.jpg,.jpeg,.webp,application/pdf,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/png,image/jpeg,image/webp";

export function generateAnnualReportReference(year = 2026) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 6; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `TAN-ANN-${year}-${suffix}`;
}

export function generateViewPin() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export function formatFileSize(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function countWords(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}
