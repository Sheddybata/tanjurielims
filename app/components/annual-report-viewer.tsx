"use client";

import React from "react";
import {
  formatFileSize,
  ITEM_STATUS_BADGE,
  REPORT_STATUS_META,
  type AnnualReportRecord
} from "@/lib/ims/annual-report";

interface AnnualReportViewerProps {
  report: AnnualReportRecord;
  onEditStep?: (stepIndex: number) => void;
  showAdminReview?: boolean;
}

function SectionCard({
  number,
  title,
  onEdit,
  children
}: {
  number?: string;
  title: string;
  onEdit?: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-3 flex items-start justify-between gap-3 border-b border-slate-100 pb-2.5">
        <div className="flex items-center gap-2.5">
          {number && (
            <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-lg bg-blue-800 px-1.5 text-xs font-bold text-white">
              {number}
            </span>
          )}
          <h3 className="text-sm font-semibold text-slate-950 sm:text-base">{title}</h3>
        </div>
        {onEdit && (
          <button
            type="button"
            onClick={onEdit}
            className="shrink-0 rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-1 text-xs font-semibold text-blue-800 transition hover:bg-blue-100"
          >
            Edit
          </button>
        )}
      </div>
      {children}
    </section>
  );
}

function NarrativeBlock({
  label,
  text,
  empty = "None provided."
}: {
  label?: string;
  text?: string | null;
  empty?: string;
}) {
  return (
    <div className="space-y-1">
      {label && <p className="field-label">{label}</p>}
      <div className="whitespace-pre-wrap break-words rounded-xl border border-slate-200/80 bg-slate-50/80 px-3.5 py-3 text-sm leading-relaxed text-slate-800">
        {text?.trim() ? text : <span className="italic text-slate-400">{empty}</span>}
      </div>
    </div>
  );
}

export function AnnualReportViewer({
  report,
  onEditStep,
  showAdminReview = true
}: AnnualReportViewerProps) {
  const unitDisplay =
    [report.subsidiary_name, report.department_name, report.unit_label].filter(Boolean).join(" · ") ||
    "—";
  const statusMeta = REPORT_STATUS_META[report.status] ?? REPORT_STATUS_META.submitted;
  const filledOperations = (report.operations_activities ?? []).filter(
    (row) => row.activitiesProgress?.trim() || row.outstandingIssues?.trim()
  );

  return (
    <div className="space-y-4">
      {/* Header Metadata Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-blue-800">
              Annual Management &amp; Administrative Report · {report.report_year}
            </p>
            <h2 className="mt-0.5 text-lg font-semibold text-slate-950">{report.officer_name}</h2>
            <p className="text-sm text-slate-600">{report.designation}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {report.reference_code && (
              <span className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-semibold text-slate-700">
                {report.reference_code}
              </span>
            )}
            <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${statusMeta.badge}`}>
              {statusMeta.label}
            </span>
          </div>
        </div>

        <dl className="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
              Directorate / Subsidiary / Unit
            </dt>
            <dd className="mt-0.5 font-medium text-slate-900">{unitDisplay}</dd>
          </div>
          <div>
            <dt className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
              Period Covered
            </dt>
            <dd className="mt-0.5 font-medium text-slate-900">{report.period_covered || "—"}</dd>
          </div>
          <div>
            <dt className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
              Location
            </dt>
            <dd className="mt-0.5 font-medium text-slate-900">{report.location || "—"}</dd>
          </div>
          <div>
            <dt className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
              Date of Submission
            </dt>
            <dd className="mt-0.5 font-medium text-slate-900">{report.submission_date || "—"}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
              Submitted To
            </dt>
            <dd className="mt-0.5 font-medium text-slate-900">{report.submitted_to || "—"}</dd>
          </div>
        </dl>
      </div>

      {/* 1. Executive Summary */}
      <SectionCard number="1" title="Executive Summary" onEdit={onEditStep ? () => onEditStep(0) : undefined}>
        <NarrativeBlock text={report.executive_summary} />
      </SectionCard>

      {/* 2. Key Activities */}
      <SectionCard
        number="2"
        title={`Key Activities and Assignments Undertaken (${(report.key_activities ?? []).length})`}
        onEdit={onEditStep ? () => onEditStep(1) : undefined}
      >
        {(report.key_activities ?? []).length === 0 ? (
          <p className="text-sm italic text-slate-400">No activities entered.</p>
        ) : (
          <div className="space-y-3">
            {report.key_activities.map((item, idx) => (
              <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-blue-800">Activity #{idx + 1}</span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      ITEM_STATUS_BADGE[item.status] ?? ITEM_STATUS_BADGE.Ongoing
                    }`}
                  >
                    {item.status}
                  </span>
                </div>
                <p className="mt-1.5 whitespace-pre-wrap break-words text-sm font-semibold text-slate-900">
                  {item.activity || "—"}
                </p>
                {item.expectedOutcome && (
                  <p className="mt-1.5 whitespace-pre-wrap break-words text-xs text-slate-700">
                    <span className="font-semibold text-slate-500">Expected outcome: </span>
                    {item.expectedOutcome}
                  </p>
                )}
                {item.remarks && (
                  <p className="mt-1 whitespace-pre-wrap break-words text-xs text-slate-600">
                    <span className="font-semibold text-slate-500">Remarks: </span>
                    {item.remarks}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {/* 3. Achievements */}
      <SectionCard
        number="3"
        title={`Achievements and Performance (${(report.achievements ?? []).length})`}
        onEdit={onEditStep ? () => onEditStep(1) : undefined}
      >
        {(report.achievements ?? []).length === 0 ? (
          <p className="text-sm italic text-slate-400">No achievements entered.</p>
        ) : (
          <div className="space-y-3">
            {report.achievements.map((item, idx) => (
              <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <span className="text-xs font-bold text-blue-800">Achievement #{idx + 1}</span>
                {item.target && (
                  <p className="mt-1 whitespace-pre-wrap break-words text-xs text-slate-600">
                    <span className="font-semibold text-slate-500">Target / Objective: </span>
                    {item.target}
                  </p>
                )}
                <p className="mt-1 whitespace-pre-wrap break-words text-sm font-semibold text-slate-900">
                  {item.achievement || "—"}
                </p>
                {item.evidence && (
                  <p className="mt-1.5 whitespace-pre-wrap break-words text-xs text-slate-700">
                    <span className="font-semibold text-slate-500">Evidence / Measurement: </span>
                    {item.evidence}
                  </p>
                )}
                {item.remarks && (
                  <p className="mt-1 whitespace-pre-wrap break-words text-xs text-slate-600">
                    <span className="font-semibold text-slate-500">Remarks: </span>
                    {item.remarks}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {/* 4. Staff and Personnel Management */}
      <SectionCard
        number="4"
        title="Staff and Personnel Management"
        onEdit={onEditStep ? () => onEditStep(1) : undefined}
      >
        {!report.has_supervised_staff && !report.staff_performance_summary && !report.staff_issues ? (
          <p className="text-sm italic text-slate-500">
            Marked as not applicable — officer does not directly supervise staff.
          </p>
        ) : (
          <div className="space-y-3">
            <NarrativeBlock
              label="Staff Performance Summary"
              text={report.staff_performance_summary}
              empty="No staff performance summary entered."
            />
            <NarrativeBlock
              label="Staff Issues Requiring Attention"
              text={report.staff_issues}
              empty="No outstanding staff issues reported."
            />
          </div>
        )}
      </SectionCard>

      {/* 5. Operational and Administrative Activities */}
      <SectionCard
        number="5"
        title="Operational and Administrative Activities"
        onEdit={onEditStep ? () => onEditStep(2) : undefined}
      >
        {filledOperations.length === 0 ? (
          <p className="text-sm italic text-slate-400">No operational updates entered.</p>
        ) : (
          <div className="space-y-3">
            {filledOperations.map((item, idx) => (
              <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <p className="text-xs font-bold uppercase tracking-wide text-blue-800">
                  {idx + 1}. {item.area}
                </p>
                {item.activitiesProgress && (
                  <p className="mt-1.5 whitespace-pre-wrap break-words text-sm text-slate-800">
                    <span className="font-semibold text-slate-500">Progress: </span>
                    {item.activitiesProgress}
                  </p>
                )}
                {item.outstandingIssues && (
                  <p className="mt-1.5 whitespace-pre-wrap break-words text-sm text-amber-900">
                    <span className="font-semibold text-amber-700">Outstanding Issues: </span>
                    {item.outstandingIssues}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {/* 6. Financial and Resource Management */}
      <SectionCard
        number="6"
        title="Financial and Resource Management"
        onEdit={onEditStep ? () => onEditStep(2) : undefined}
      >
        {(report.financial_resources ?? []).length === 0 &&
        !report.financial_notes?.trim() &&
        (report.attachments ?? []).length === 0 ? (
          <p className="text-sm italic text-slate-400">No financial entries recorded (where applicable).</p>
        ) : (
          <div className="space-y-3">
            {(report.financial_resources ?? []).length > 0 && (
              <div className="space-y-2.5">
                {report.financial_resources.map((item, idx) => (
                  <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900">{item.description || "—"}</p>
                      <span className="rounded-lg bg-white px-2.5 py-0.5 text-sm font-bold text-blue-800 ring-1 ring-blue-200">
                        {item.amountQuantity || "—"}
                      </span>
                    </div>
                    {item.remarks && (
                      <p className="mt-1.5 whitespace-pre-wrap break-words text-xs text-slate-600">
                        {item.remarks}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {report.financial_notes?.trim() && (
              <NarrativeBlock label="Additional Financial Notes" text={report.financial_notes} />
            )}

            {(report.attachments ?? []).length > 0 && (
              <div className="space-y-2">
                <p className="field-label">
                  Supporting Financial Records ({report.attachments.length})
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {report.attachments.map((file, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-800">{file.name}</p>
                        <p className="text-[11px] text-slate-500">{formatFileSize(file.size)}</p>
                      </div>
                      {file.signedUrl ? (
                        <a
                          href={file.signedUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="primary-button shrink-0 !px-3 !py-1.5 !text-xs"
                        >
                          Open / Download
                        </a>
                      ) : (
                        <span className="shrink-0 text-[11px] font-medium text-slate-400">Attached</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </SectionCard>

      {/* 7. Challenges */}
      <SectionCard
        number="7"
        title={`Challenges and Constraints (${(report.challenges ?? []).length})`}
        onEdit={onEditStep ? () => onEditStep(3) : undefined}
      >
        {(report.challenges ?? []).length === 0 ? (
          <p className="text-sm italic text-slate-400">No challenges reported.</p>
        ) : (
          <div className="space-y-3">
            {report.challenges.map((item, idx) => (
              <div key={idx} className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
                <p className="whitespace-pre-wrap break-words text-sm font-semibold text-slate-900">
                  {idx + 1}. {item.challenge || "—"}
                </p>
                {item.effectOnOperations && (
                  <p className="whitespace-pre-wrap break-words text-slate-700">
                    <span className="font-semibold text-slate-500">Effect on operations: </span>
                    {item.effectOnOperations}
                  </p>
                )}
                {item.actionTaken && (
                  <p className="whitespace-pre-wrap break-words text-slate-700">
                    <span className="font-semibold text-slate-500">Action taken: </span>
                    {item.actionTaken}
                  </p>
                )}
                {item.supportRequired && (
                  <p className="whitespace-pre-wrap break-words text-blue-900">
                    <span className="font-semibold text-blue-800">Support required: </span>
                    {item.supportRequired}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {/* 8. Compliance & Management Directives */}
      <SectionCard
        number="8"
        title={`Compliance and Implementation of Management Directives (${(report.compliance_directives ?? []).length})`}
        onEdit={onEditStep ? () => onEditStep(3) : undefined}
      >
        {(report.compliance_directives ?? []).length === 0 ? (
          <p className="text-sm italic text-slate-400">No management directives recorded.</p>
        ) : (
          <div className="space-y-3">
            {report.compliance_directives.map((item, idx) => (
              <div key={idx} className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-blue-800">
                    Directive #{idx + 1}
                    {item.dateIssued ? ` · Issued ${item.dateIssued}` : ""}
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      ITEM_STATUS_BADGE[item.status] ?? ITEM_STATUS_BADGE.Ongoing
                    }`}
                  >
                    {item.status}
                  </span>
                </div>
                <p className="whitespace-pre-wrap break-words text-sm font-semibold text-slate-900">
                  {item.directive || "—"}
                </p>
                {item.actionTaken && (
                  <p className="whitespace-pre-wrap break-words text-slate-700">
                    <span className="font-semibold text-slate-500">Action taken: </span>
                    {item.actionTaken}
                  </p>
                )}
                {item.remarks && (
                  <p className="whitespace-pre-wrap break-words text-slate-600">
                    <span className="font-semibold text-slate-500">Remarks: </span>
                    {item.remarks}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {/* 9. Recommendations */}
      <SectionCard
        number="9"
        title={`Recommendations and Areas for Improvement (${(report.recommendations ?? []).length})`}
        onEdit={onEditStep ? () => onEditStep(3) : undefined}
      >
        {(report.recommendations ?? []).length === 0 ? (
          <p className="text-sm italic text-slate-400">No recommendations entered.</p>
        ) : (
          <div className="space-y-3">
            {report.recommendations.map((item, idx) => (
              <div key={idx} className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
                <p className="whitespace-pre-wrap break-words text-sm font-semibold text-slate-900">
                  {idx + 1}. {item.recommendation || "—"}
                </p>
                {item.gap && (
                  <p className="whitespace-pre-wrap break-words text-slate-700">
                    <span className="font-semibold text-slate-500">Identified gap: </span>
                    {item.gap}
                  </p>
                )}
                {item.expectedOutcome && (
                  <p className="whitespace-pre-wrap break-words text-slate-700">
                    <span className="font-semibold text-slate-500">Expected outcome: </span>
                    {item.expectedOutcome}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {/* 10. Plan and Priorities for Next Period (2027) */}
      <SectionCard
        number="10"
        title={`Plan and Priorities for ${report.report_year + 1} (${(report.next_period_plan ?? []).length})`}
        onEdit={onEditStep ? () => onEditStep(3) : undefined}
      >
        {(report.next_period_plan ?? []).length === 0 ? (
          <p className="text-sm italic text-slate-400">No next-period plans recorded.</p>
        ) : (
          <div className="space-y-3">
            {report.next_period_plan.map((item, idx) => (
              <div key={idx} className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-blue-800">Priority #{idx + 1}</span>
                  <div className="flex flex-wrap gap-1.5">
                    {item.timeline && (
                      <span className="rounded-md bg-white px-2 py-0.5 font-semibold text-blue-800 ring-1 ring-blue-200">
                        {item.timeline}
                      </span>
                    )}
                    {item.responsiblePerson && (
                      <span className="rounded-md bg-white px-2 py-0.5 font-medium text-slate-600 ring-1 ring-slate-200">
                        {item.responsiblePerson}
                      </span>
                    )}
                  </div>
                </div>
                <p className="whitespace-pre-wrap break-words text-sm font-semibold text-slate-900">
                  {item.activity || "—"}
                </p>
                {item.expectedResult && (
                  <p className="whitespace-pre-wrap break-words text-slate-700">
                    <span className="font-semibold text-slate-500">Expected result: </span>
                    {item.expectedResult}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {/* 11. Management Support & Approvals Required */}
      <SectionCard
        number="11"
        title={`Management Support and Approvals Required (${(report.management_support ?? []).length})`}
        onEdit={onEditStep ? () => onEditStep(3) : undefined}
      >
        {(report.management_support ?? []).length === 0 ? (
          <p className="text-sm italic text-slate-400">No escalations or management approvals listed.</p>
        ) : (
          <div className="space-y-3">
            {report.management_support.map((item, idx) => (
              <div key={idx} className="space-y-1.5 rounded-xl border border-blue-200 bg-blue-50/40 p-3.5 text-xs">
                <p className="whitespace-pre-wrap break-words text-sm font-semibold text-slate-900">
                  {idx + 1}. {item.matter || "—"}
                </p>
                {item.reason && (
                  <p className="whitespace-pre-wrap break-words text-slate-700">
                    <span className="font-semibold text-slate-500">Reason / Justification: </span>
                    {item.reason}
                  </p>
                )}
                {item.decisionRequired && (
                  <p className="whitespace-pre-wrap break-words font-medium text-blue-950">
                    <span className="font-semibold text-blue-800">Decision / Support required: </span>
                    {item.decisionRequired}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {/* 12. Conclusion & Declaration */}
      <SectionCard number="12" title="Conclusion & Declaration" onEdit={onEditStep ? () => onEditStep(4) : undefined}>
        <NarrativeBlock text={report.conclusion} />
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
          <p className="italic text-slate-600">
            &ldquo;I hereby confirm that the information contained in this report is accurate and represents
            the activities, performance and operational position of my department, unit or subsidiary during
            the stated reporting period.&rdquo;
          </p>
          <div className="mt-2.5 flex flex-wrap gap-x-6 gap-y-1 font-medium text-slate-900">
            <span>Name: {report.declarant_name || report.officer_name}</span>
            <span>Designation: {report.declarant_designation || report.designation}</span>
            <span>Date: {report.declarant_date || report.submission_date}</span>
          </div>
        </div>
      </SectionCard>

      {/* Management / Administration Review (if present) */}
      {showAdminReview &&
        (report.admin_review?.observations ||
          report.admin_review?.actionRequired ||
          report.admin_review?.reviewedByName) && (
          <SectionCard title="Management / Administration Review">
            <div className="space-y-3">
              <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-600">
                <span>
                  <strong className="text-slate-900">Reviewed By:</strong>{" "}
                  {report.admin_review?.reviewedByName || "—"}
                </span>
                <span>
                  <strong className="text-slate-900">Review Date:</strong>{" "}
                  {report.admin_review?.reviewDate || "—"}
                </span>
              </div>
              <NarrativeBlock
                label="Observations / Comments"
                text={report.admin_review?.observations}
                empty="No observations entered."
              />
              <NarrativeBlock
                label="Action Required"
                text={report.admin_review?.actionRequired}
                empty="No follow-up action specified."
              />
            </div>
          </SectionCard>
        )}
    </div>
  );
}
