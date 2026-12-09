import { jsPDF } from "jspdf";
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
  type AppraisalRecord
} from "@/lib/ims/appraisal";

function clean(value: string | null | undefined, fallback = "—") {
  const text = String(value ?? "").trim();
  return text || fallback;
}

function yesNoLabel(value: string | null | undefined) {
  if (value === "yes") return "Yes";
  if (value === "partly") return "Partly";
  if (value === "no") return "No";
  return "—";
}

export function downloadAppraisalPdf(record: AppraisalRecord) {
  if (record.appraisal_type === "management") {
    return downloadManagementAppraisalPdf(record);
  }
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let y = 16;

  function drawRunningHeader() {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(30, 64, 175);
    doc.text("TANJURIEL CORPORATION | OFFICE OF ADMINISTRATION", margin, 9);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(100, 116, 139);
    doc.text("CONFIDENTIAL — PERFORMANCE MANAGEMENT", pageWidth - margin, 9, { align: "right" });
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(margin, 11, pageWidth - margin, 11);
  }

  function ensureSpace(needed: number) {
    if (y + needed <= pageHeight - 16) return;
    doc.addPage();
    drawRunningHeader();
    y = 17;
  }

  function sectionHeader(title: string) {
    ensureSpace(12);
    y += 2;
    doc.setFillColor(15, 23, 42);
    doc.rect(margin, y, contentWidth, 6.5, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    doc.text(title, margin + 2.5, y + 4.4);
    y += 8.5;
  }

  function fieldPair(label: string, value: string, leftX = margin, colWidth = contentWidth) {
    const lines = doc.splitTextToSize(clean(value), colWidth - 2) as string[];
    const h = Math.max(8.5, 4 + lines.length * 4);
    ensureSpace(h + 2);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(label.toUpperCase(), leftX, y + 3);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(lines, leftX, y + 7);
    y += h + 1.5;
  }

  function twoColumnRow(leftLabel: string, leftVal: string, rightLabel: string, rightVal: string) {
    const half = (contentWidth - 6) / 2;
    const leftLines = doc.splitTextToSize(clean(leftVal), half - 2) as string[];
    const rightLines = doc.splitTextToSize(clean(rightVal), half - 2) as string[];
    const h = Math.max(leftLines.length, rightLines.length) * 4 + 5.5;
    ensureSpace(h + 2);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.3);
    doc.setTextColor(71, 85, 105);
    doc.text(leftLabel.toUpperCase(), margin, y + 3);
    doc.text(rightLabel.toUpperCase(), margin + half + 6, y + 3);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(leftLines, margin, y + 7);
    doc.text(rightLines, margin + half + 6, y + 7);

    doc.setDrawColor(241, 245, 249);
    doc.line(margin, y + h, pageWidth - margin, y + h);
    y += h + 2;
  }

  drawRunningHeader();

  // Title banner
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text(`STAFF PERFORMANCE APPRAISAL — ${record.review_year}`, margin, y + 4);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Reference: ${record.reference_code}   ·   Status: ${record.status.replace("_", " ").toUpperCase()}   ·   ${
      record.is_unlisted_staff ? "Unlisted staff (manual entry)" : "Linked to Staff Register"
    }`,
    margin,
    y + 9.5
  );
  y += 14;

  // Section A
  sectionHeader("A. EMPLOYEE AND APPRAISAL DETAILS");
  twoColumnRow("Employee full name", record.employee_name, "Employee number", clean(record.employee_number));
  twoColumnRow(
    "Job title / position",
    record.job_title,
    "Employment type",
    employmentTypeLabel(record.employment_type, record.employment_type_other)
  );
  twoColumnRow(
    "Subsidiary",
    clean(record.subsidiary_name),
    "Department / unit",
    clean(record.department_name)
  );
  twoColumnRow(
    "Work location",
    clean(record.work_location),
    "Commencement date",
    clean(record.commencement_date)
  );
  twoColumnRow(
    "Immediate supervisor / appraiser",
    record.supervisor_name,
    "Supervisor position",
    clean(record.supervisor_position)
  );
  twoColumnRow(
    "Period under review",
    clean(record.review_period),
    "Date of appraisal meeting",
    clean(record.meeting_date)
  );

  // Section B
  sectionHeader("B. ROLE CLARITY AND WORK EXPECTATIONS");
  twoColumnRow(
    "Were duties & expectations clear?",
    `${yesNoLabel(record.duties_clear)}${record.duties_clear_note ? ` — ${record.duties_clear_note}` : ""}`,
    "Adequate tools & resources available?",
    `${yesNoLabel(record.resources_adequate)}${record.resources_adequate_note ? ` — ${record.resources_adequate_note}` : ""}`
  );
  if (record.role_purpose) fieldPair("Main purpose of the position", record.role_purpose);
  if (record.key_duties) fieldPair("Key duties and responsibilities", record.key_duties);
  if (record.reports_to) fieldPair("Position the employee reports to", record.reports_to);
  if (record.work_expectations) fieldPair("Key work expectations / targets communicated", record.work_expectations);

  // Section D
  sectionHeader(
    `D. CORE PERFORMANCE ASSESSMENT${
      record.average_rating !== null ? `  (AVERAGE: ${Number(record.average_rating).toFixed(2)} / 5.00)` : ""
    }`
  );
  for (const area of CORE_PERFORMANCE_AREAS) {
    const entry = record.core_ratings?.[area.key];
    const ratingText = entry?.rating ? ratingLabel(entry.rating) : "Not rated";
    const commentLines = entry?.comment
      ? (doc.splitTextToSize(entry.comment, contentWidth - 4) as string[])
      : [];
    const blockH = 7 + (commentLines.length ? commentLines.length * 3.8 + 1.5 : 0);
    ensureSpace(blockH + 1.5);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(area.title, margin, y + 3.8);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(30, 64, 175);
    doc.text(ratingText, pageWidth - margin, y + 3.8, { align: "right" });

    if (commentLines.length) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      doc.text(commentLines, margin + 2, y + 8);
    }
    doc.setDrawColor(241, 245, 249);
    doc.line(margin, y + blockH, pageWidth - margin, y + blockH);
    y += blockH + 1.2;
  }

  // Section E
  const filledObjectives = (record.objectives ?? []).filter(
    (item) => item.objective?.trim() || item.expected?.trim() || item.actual?.trim()
  );
  if (filledObjectives.length) {
    sectionHeader("E. ROLE-SPECIFIC OBJECTIVES AND DELIVERABLES");
    filledObjectives.forEach((item, index) => {
      fieldPair(
        `${index + 1}. ${clean(item.objective, "Objective")}${item.rating ? `  [${ratingLabel(item.rating)}]` : ""}`,
        `Expected: ${clean(item.expected)}\nActual / Evidence: ${clean(item.actual)}`
      );
    });
  }

  // Section F, G, H
  const ach = record.achievements ?? {};
  if (ach.significant || ach.unitContribution || ach.initiative || ach.positiveFeedback) {
    sectionHeader("F. ACHIEVEMENTS AND CONTRIBUTIONS");
    if (ach.significant) fieldPair("Most significant achievements", ach.significant);
    if (ach.unitContribution) fieldPair("Contribution to unit / subsidiary", ach.unitContribution);
    if (ach.initiative) fieldPair("Initiative, innovation or additional responsibility", ach.initiative);
    if (ach.positiveFeedback) fieldPair("Positive feedback or notable outcomes", ach.positiveFeedback);
  }

  const gaps = record.gaps ?? {};
  if (gaps.belowExpectations || gaps.challenges || gaps.supportRequired || gaps.referralMatters) {
    sectionHeader("G. PERFORMANCE GAPS AND CHALLENGES");
    if (gaps.belowExpectations) fieldPair("Areas below expectations", gaps.belowExpectations);
    if (gaps.challenges) fieldPair("Challenges affecting performance", gaps.challenges);
    if (gaps.supportRequired) fieldPair("Support or management action required", gaps.supportRequired);
    if (gaps.referralMatters) fieldPair("Matters requiring referral / further review", gaps.referralMatters);
  }

  const sd = record.strengths_development ?? {};
  if (sd.strengths || sd.skillsToStrengthen || sd.developmentAction) {
    sectionHeader("H. STRENGTHS AND DEVELOPMENT NEEDS");
    if (sd.strengths) fieldPair("Strengths to retain and build on", sd.strengths);
    if (sd.skillsToStrengthen) fieldPair("Skills / behaviours to strengthen", sd.skillsToStrengthen);
    if (sd.developmentAction) fieldPair("Recommended development action", sd.developmentAction);
  }

  // Section I
  sectionHeader("I. OVERALL PERFORMANCE SUMMARY");
  const actionLabels = (record.recommended_actions ?? []).map((code) => {
    if (code === "other" && record.recommended_action_other) {
      return `Other (${record.recommended_action_other})`;
    }
    return SUMMARY_RECOMMENDED_ACTIONS.find((a) => a.value === code)?.label ?? code;
  });
  twoColumnRow(
    "Overall rating",
    ratingLabel(record.overall_rating),
    "Recommended action",
    actionLabels.length ? actionLabels.join(", ") : "—"
  );
  if (record.overall_reason) fieldPair("Key reason for overall rating", record.overall_reason);
  if (record.most_important_contribution) {
    fieldPair("Most important contribution", record.most_important_contribution);
  }
  if (record.most_important_improvement) {
    fieldPair("Most important improvement priority", record.most_important_improvement);
  }

  // Section J
  const filledPlan = (record.development_plan ?? []).filter(
    (item) => item.objective?.trim() || item.action?.trim()
  );
  if (filledPlan.length) {
    sectionHeader("J. PERFORMANCE IMPROVEMENT AND DEVELOPMENT PLAN — 2027");
    filledPlan.forEach((item, index) => {
      fieldPair(
        `${index + 1}. ${clean(item.objective, "Development objective")}`,
        `Action / support: ${clean(item.action)}\nResponsible: ${clean(item.responsible)}   ·   Due: ${clean(
          item.dueDate
        )}   ·   Verification: ${clean(item.verification)}`
      );
    });
  }

  // Section K
  const self = record.employee_self ?? {};
  sectionHeader("K. EMPLOYEE COMMENTS AND SELF-ASSESSMENT");
  fieldPair("Most important achievement in 2026", clean(self.achievement));
  fieldPair("Challenges that affected performance", clean(self.challenges));
  fieldPair("Skills, tools or support that would improve performance", clean(self.supportNeeded));
  fieldPair("Priorities for improvement in 2027", clean(self.priorities2027));

  // Section L
  sectionHeader("L. APPRAISER'S RECOMMENDATION");
  const recLabels = (record.appraiser_recommendations ?? []).map((code) => {
    if (code === "other" && record.appraiser_recommendation_other) {
      return `Other (${record.appraiser_recommendation_other})`;
    }
    return APPRAISER_RECOMMENDATIONS.find((r) => r.value === code)?.label ?? code;
  });
  fieldPair("Selected recommendations", recLabels.length ? recLabels.join("  ·  ") : "None selected");

  // Section M
  sectionHeader("M. DISCUSSION, ACKNOWLEDGEMENT AND SIGN-OFF");
  if (record.employee_disagreement) {
    fieldPair("Employee comments / disagreement", record.employee_disagreement);
  }
  twoColumnRow(
    "Employee acknowledgement",
    `${clean(record.employee_ack_name)}  (${clean(record.employee_ack_date)})`,
    "Immediate Supervisor / Appraiser",
    `${clean(record.supervisor_ack_name)}  (${clean(record.supervisor_ack_date)})`
  );
  if (record.head_of_unit_name) {
    fieldPair(
      "Head of Unit / General Manager",
      `${record.head_of_unit_name}  (${clean(record.head_of_unit_date)})`
    );
  }

  // Section N
  sectionHeader("N. ADMINISTRATION REVIEW — OFFICE USE");
  const admin = record.admin_review ?? {};
  const checkSummary = ADMIN_CHECKLIST_ITEMS.map(
    (item) => `${item.label}: ${yesNoLabel(admin[item.key])}`
  ).join("\n");
  fieldPair("Administrative checks", checkSummary);
  twoColumnRow(
    "Reviewer / officer",
    clean(admin.reviewerName),
    "Date received by Administration",
    clean(admin.dateReceived)
  );
  if (admin.furtherAction) fieldPair("Further action required by Administration", admin.furtherAction);
  if (admin.notes) fieldPair("Administration notes", admin.notes);

  // Page numbers
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Tanjuriel Corporation · Confidential Performance Appraisal · Page ${i} of ${totalPages}`,
      pageWidth / 2,
      pageHeight - 8,
      { align: "center" }
    );
  }

  const safeName = record.employee_name.replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "");
  doc.save(`Tanjuriel_Appraisal_${record.review_year}_${safeName || record.reference_code}.pdf`);
}

function downloadManagementAppraisalPdf(record: AppraisalRecord) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let y = 16;

  function drawRunningHeader() {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(30, 64, 175);
    doc.text("TANJURIEL CORPORATION | OFFICE OF ADMINISTRATION", margin, 9);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(100, 116, 139);
    doc.text("CONFIDENTIAL — MANAGEMENT PERFORMANCE APPRAISAL", pageWidth - margin, 9, { align: "right" });
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(margin, 11, pageWidth - margin, 11);
  }

  function ensureSpace(needed: number) {
    if (y + needed <= pageHeight - 16) return;
    doc.addPage();
    drawRunningHeader();
    y = 17;
  }

  function sectionHeader(title: string) {
    ensureSpace(12);
    y += 2;
    doc.setFillColor(15, 23, 42);
    doc.rect(margin, y, contentWidth, 6.5, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    doc.text(title, margin + 2.5, y + 4.4);
    y += 8.5;
  }

  function fieldPair(label: string, value: string) {
    const lines = doc.splitTextToSize(clean(value), contentWidth - 2) as string[];
    const h = Math.max(8.5, 4 + lines.length * 4);
    ensureSpace(h + 2);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(label.toUpperCase(), margin, y + 3);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(lines, margin, y + 7);
    y += h + 1.5;
  }

  function twoColumnRow(leftLabel: string, leftVal: string, rightLabel: string, rightVal: string) {
    const half = (contentWidth - 6) / 2;
    const leftLines = doc.splitTextToSize(clean(leftVal), half - 2) as string[];
    const rightLines = doc.splitTextToSize(clean(rightVal), half - 2) as string[];
    const h = Math.max(leftLines.length, rightLines.length) * 4 + 5.5;
    ensureSpace(h + 2);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.3);
    doc.setTextColor(71, 85, 105);
    doc.text(leftLabel.toUpperCase(), margin, y + 3);
    doc.text(rightLabel.toUpperCase(), margin + half + 6, y + 3);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(leftLines, margin, y + 7);
    doc.text(rightLines, margin + half + 6, y + 7);

    doc.setDrawColor(241, 245, 249);
    doc.line(margin, y + h, pageWidth - margin, y + h);
    y += h + 2;
  }

  drawRunningHeader();

  doc.setFont("helvetica", "bold");
  doc.setFontSize(14.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`MANAGEMENT & ADMINISTRATOR APPRAISAL — ${record.review_year}`, margin, y + 4);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Reference: ${record.reference_code}   ·   Status: ${record.status.replace("_", " ").toUpperCase()}`,
    margin,
    y + 9.5
  );
  y += 14;

  // Section 1
  sectionHeader("1. APPRAISEE DETAILS");
  twoColumnRow(
    "Name",
    record.employee_name,
    "Position",
    positionCategoryLabel(record.position_category, record.job_title)
  );
  twoColumnRow(
    "Subsidiary / Unit",
    [record.subsidiary_name, record.department_name].filter(Boolean).join(" · ") || "—",
    "Reporting to",
    clean(record.reports_to)
  );
  twoColumnRow("Period under review", clean(record.review_period), "Date of appraisal", clean(record.meeting_date));

  // Section 3
  sectionHeader(
    `3. CORE MANAGEMENT PERFORMANCE${
      record.average_rating !== null ? `  (AVERAGE: ${Number(record.average_rating).toFixed(2)} / 5.00)` : ""
    }`
  );
  for (const area of MANAGEMENT_CORE_AREAS) {
    const entry = record.core_ratings?.[area.key];
    const ratingText = entry?.rating ? ratingLabel(entry.rating) : "Not rated";
    const commentLines = entry?.comment
      ? (doc.splitTextToSize(entry.comment, contentWidth - 4) as string[])
      : [];
    const blockH = 7 + (commentLines.length ? commentLines.length * 3.8 + 1.5 : 0);
    ensureSpace(blockH + 1.5);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(area.title, margin, y + 3.8);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(30, 64, 175);
    doc.text(ratingText, pageWidth - margin, y + 3.8, { align: "right" });

    if (commentLines.length) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      doc.text(commentLines, margin + 2, y + 8);
    }
    doc.setDrawColor(241, 245, 249);
    doc.line(margin, y + blockH, pageWidth - margin, y + blockH);
    y += blockH + 1.2;
  }

  // Section 4
  const summary = record.management_summary ?? {};
  sectionHeader("4. PERFORMANCE SUMMARY");
  fieldPair("Key achievements and contributions in 2026", clean(summary.keyAchievements));
  fieldPair("Major challenges or constraints encountered", clean(summary.majorChallenges));
  fieldPair("Areas requiring improvement", clean(summary.areasForImprovement));
  fieldPair("Strengths demonstrated", clean(summary.strengthsDemonstrated));
  fieldPair("Leadership / management gaps requiring attention", clean(summary.leadershipGaps));

  // Section 5
  const filledPlan = (record.development_plan ?? []).filter(
    (item) => item.objective?.trim() || item.action?.trim()
  );
  if (filledPlan.length) {
    sectionHeader("5. 2027 DEVELOPMENT AND PERFORMANCE COMMITMENTS");
    filledPlan.forEach((item, index) => {
      fieldPair(
        `${index + 1}. ${clean(item.objective, "Commitment")}`,
        `Action / support required: ${clean(item.action)}\nTarget date: ${clean(item.dueDate)}`
      );
    });
  }

  // Section 6
  sectionHeader("6. OVERALL ASSESSMENT AND ADMINISTRATION RECOMMENDATION");
  const actionLabels = (record.recommended_actions ?? []).map(
    (code) => MANAGEMENT_RECOMMENDED_ACTIONS.find((a) => a.value === code)?.label ?? code
  );
  twoColumnRow(
    "Overall rating",
    ratingLabel(record.overall_rating),
    "Recommended action",
    actionLabels.length ? actionLabels.join(", ") : "—"
  );
  fieldPair("Administration's overall comment", clean(record.overall_reason));

  // Section 7
  sectionHeader("7. APPRAISAL DISCUSSION AND ACKNOWLEDGEMENT");
  if (record.employee_disagreement) {
    fieldPair("Appraisee's comments / response", record.employee_disagreement);
  }
  twoColumnRow(
    "Appraisee",
    `${clean(record.employee_ack_name || record.employee_name)}  (${clean(record.employee_ack_date)})`,
    "Director of Administration / Appraiser",
    `${clean(record.supervisor_ack_name || record.supervisor_name)}  (${clean(record.supervisor_ack_date)})`
  );

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Tanjuriel Corporation · Confidential Management Appraisal · Page ${i} of ${totalPages}`,
      pageWidth / 2,
      pageHeight - 8,
      { align: "center" }
    );
  }

  const safeName = record.employee_name.replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "");
  doc.save(`Tanjuriel_Management_Appraisal_${record.review_year}_${safeName || record.reference_code}.pdf`);
}
