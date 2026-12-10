import { jsPDF } from "jspdf";
import { formatFileSize, type AnnualReportRecord } from "@/lib/ims/annual-report";

const NAVY: [number, number, number] = [15, 23, 42];
const GOLD: [number, number, number] = [180, 132, 39];
const SLATE: [number, number, number] = [71, 85, 105];
const BORDER: [number, number, number] = [203, 213, 225];
const LIGHT_BG: [number, number, number] = [248, 250, 252];

function sanitizeText(value?: string | null) {
  if (!value) return "—";
  return String(value).replace(/\r\n/g, "\n").trim() || "—";
}

function addWrappedParagraphs(
  doc: jsPDF,
  text: string,
  x: number,
  startY: number,
  maxWidth: number,
  lineHeight: number,
  ensureSpace: (needed: number) => void,
  getY: () => number,
  setY: (next: number) => void
) {
  const cleaned = sanitizeText(text);
  const paragraphs = cleaned.split("\n");
  setY(startY);
  for (let p = 0; p < paragraphs.length; p += 1) {
    const para = paragraphs[p];
    if (!para.trim()) {
      ensureSpace(lineHeight * 0.75);
      setY(getY() + lineHeight * 0.75);
      continue;
    }
    const lines = doc.splitTextToSize(para, maxWidth) as string[];
    for (let i = 0; i < lines.length; i += 1) {
      ensureSpace(lineHeight + 2);
      doc.text(lines[i], x, getY());
      setY(getY() + lineHeight);
    }
    if (p < paragraphs.length - 1) {
      setY(getY() + 1.5);
    }
  }
}

export function downloadAnnualReportPdf(record: AnnualReportRecord) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const bottomLimit = pageHeight - 16;

  let y = 14;

  const ensureSpace = (needed: number) => {
    if (y + needed > bottomLimit) {
      doc.addPage();
      y = 16;
    }
  };

  const drawSectionHeading = (title: string) => {
    ensureSpace(12);
    y += 3;
    doc.setFillColor(...NAVY);
    doc.rect(margin, y, contentWidth, 6.8, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(255, 255, 255);
    doc.text(title.toUpperCase(), margin + 2.5, y + 4.7);
    doc.setTextColor(...NAVY);
    y += 9.5;
  };

  const drawSubLabel = (label: string) => {
    ensureSpace(7);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.8);
    doc.setTextColor(...NAVY);
    doc.text(label, margin, y);
    y += 4.2;
  };

  const drawLongTextBox = (text: string) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.8);
    doc.setTextColor(30, 41, 59);
    const cleaned = sanitizeText(text);
    const paragraphs = cleaned.split("\n");
    const wrappedBlocks: string[] = [];
    for (const para of paragraphs) {
      if (!para.trim()) {
        wrappedBlocks.push("");
      } else {
        const lines = doc.splitTextToSize(para, contentWidth - 6) as string[];
        for (const l of lines) wrappedBlocks.push(l);
      }
    }

    const lineHeight = 4.4;
    // If short enough to fit in one bordered box on the current page, render as a bordered box
    const totalHeight = wrappedBlocks.length * lineHeight + 5;
    if (y + totalHeight <= bottomLimit && totalHeight < 180) {
      doc.setFillColor(...LIGHT_BG);
      doc.setDrawColor(...BORDER);
      doc.roundedRect(margin, y - 1, contentWidth, totalHeight, 1.5, 1.5, "FD");
      let cursor = y + 3.5;
      for (const line of wrappedBlocks) {
        if (line) doc.text(line, margin + 3, cursor);
        cursor += lineHeight;
      }
      y += totalHeight + 2.5;
      return;
    }

    // For very long multi-page narratives, stream cleanly with a left accent rule across pages
    for (let i = 0; i < wrappedBlocks.length; i += 1) {
      ensureSpace(lineHeight + 2);
      doc.setDrawColor(...BORDER);
      doc.setLineWidth(0.6);
      doc.line(margin + 1, y - 3.2, margin + 1, y + 1.2);
      if (wrappedBlocks[i]) {
        doc.text(wrappedBlocks[i], margin + 4, y);
      }
      y += lineHeight;
    }
    doc.setLineWidth(0.2);
    y += 2.5;
  };

  const drawStructuredTable = (
    columns: Array<{ label: string; width: number }>,
    rows: string[][],
    emptyMessage: string
  ) => {
    if (!rows.length) {
      doc.setFont("helvetica", "italic");
      doc.setFontSize(8.5);
      doc.setTextColor(...SLATE);
      ensureSpace(7);
      doc.text(emptyMessage, margin + 2, y);
      y += 6;
      return;
    }

    const drawHeader = () => {
      ensureSpace(9);
      doc.setFillColor(241, 245, 249);
      doc.setDrawColor(...BORDER);
      doc.rect(margin, y, contentWidth, 6.8, "FD");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(...NAVY);
      let cx = margin;
      for (const col of columns) {
        doc.text(col.label, cx + 1.8, y + 4.5);
        cx += col.width;
        if (cx < margin + contentWidth - 0.5) {
          doc.line(cx, y, cx, y + 6.8);
        }
      }
      y += 6.8;
    };

    drawHeader();

    const lineHeight = 4.1;
    for (let r = 0; r < rows.length; r += 1) {
      const cells = rows[r];
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.2);
      doc.setTextColor(30, 41, 59);

      const cellLines = columns.map((col, idx) =>
        (doc.splitTextToSize(sanitizeText(cells[idx]), Math.max(8, col.width - 3.6)) as string[])
      );
      const maxLines = Math.max(1, ...cellLines.map((l) => l.length));
      const rowHeight = maxLines * lineHeight + 3.6;

      // If single row is taller than remaining space (and fits on a fresh page), break cleanly and repeat header
      if (y + rowHeight > bottomLimit && rowHeight < bottomLimit - 24) {
        doc.addPage();
        y = 16;
        drawHeader();
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.2);
        doc.setTextColor(30, 41, 59);
      }

      // If a single cell is extremely long (multi-page pasted content), render it as a flowing item block
      if (rowHeight >= bottomLimit - 24) {
        ensureSpace(14);
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(...BORDER);
        doc.rect(margin, y, contentWidth, 5.5, "FD");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8.2);
        doc.setTextColor(...NAVY);
        doc.text(`Entry #${r + 1}`, margin + 2, y + 3.9);
        y += 8;
        for (let c = 0; c < columns.length; c += 1) {
          if (columns[c].label === "S/N") continue;
          drawSubLabel(columns[c].label);
          doc.setFont("helvetica", "normal");
          doc.setFontSize(8.3);
          doc.setTextColor(30, 41, 59);
          addWrappedParagraphs(
            doc,
            cells[c] || "—",
            margin + 2,
            y,
            contentWidth - 4,
            4.2,
            ensureSpace,
            () => y,
            (next) => {
              y = next;
            }
          );
          y += 1.5;
        }
        continue;
      }

      doc.setDrawColor(...BORDER);
      doc.setFillColor(r % 2 === 1 ? 250 : 255, r % 2 === 1 ? 251 : 255, r % 2 === 1 ? 253 : 255);
      doc.rect(margin, y, contentWidth, rowHeight, "FD");

      let cx = margin;
      for (let c = 0; c < columns.length; c += 1) {
        const lines = cellLines[c];
        let ly = y + 4.2;
        for (const line of lines) {
          doc.text(line, cx + 1.8, ly);
          ly += lineHeight;
        }
        cx += columns[c].width;
        if (cx < margin + contentWidth - 0.5) {
          doc.line(cx, y, cx, y + rowHeight);
        }
      }
      y += rowHeight;
    }
    y += 3;
  };

  // Header Banner
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageWidth, 30, "F");
  doc.setFillColor(...GOLD);
  doc.rect(0, 30, pageWidth, 1.5, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(13.5);
  doc.setTextColor(255, 255, 255);
  doc.text("TANJURIEL CORPORATION", margin, 11);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(226, 232, 240);
  doc.text("BUILDING GENERATIONS  •  CREATING WEALTH  •  ADVANCING THE KINGDOM", margin, 16);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(253, 224, 71);
  doc.text(`ANNUAL MANAGEMENT AND ADMINISTRATIVE REPORT — ${record.report_year}`, margin, 24);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(226, 232, 240);
  doc.text(`Ref: ${record.reference_code}`, pageWidth - margin, 11, { align: "right" });
  doc.text(`Submitted: ${record.submission_date}`, pageWidth - margin, 16.5, { align: "right" });
  doc.text(`Period: ${record.reporting_period}`, pageWidth - margin, 22, { align: "right" });

  y = 37;

  // Report Metadata Grid
  const unitDisplay = [record.subsidiary_name, record.department_name, record.unit_label]
    .filter(Boolean)
    .join(" — ") || "—";

  const metaRows: Array<[string, string, string, string]> = [
    ["Name of Officer", sanitizeText(record.officer_name), "Designation", sanitizeText(record.designation)],
    ["Directorate / Subsidiary / Unit", unitDisplay, "Period Covered", sanitizeText(record.period_covered)],
    ["Location", sanitizeText(record.location), "Date of Submission", sanitizeText(record.submission_date)],
    ["Submitted To", sanitizeText(record.submitted_to), "Reference Code", sanitizeText(record.reference_code)]
  ];

  const half = contentWidth / 2;
  const labelW = 36;
  const valW = half - labelW;
  for (const [l1, v1, l2, v2] of metaRows) {
    const v1Lines = doc.splitTextToSize(v1, valW - 3) as string[];
    const v2Lines = doc.splitTextToSize(v2, valW - 3) as string[];
    const h = Math.max(v1Lines.length, v2Lines.length) * 4 + 3.5;
    ensureSpace(h + 2);
    doc.setDrawColor(...BORDER);
    doc.setFillColor(248, 250, 252);
    doc.rect(margin, y, labelW, h, "FD");
    doc.rect(margin + half, y, labelW, h, "FD");
    doc.setFillColor(255, 255, 255);
    doc.rect(margin + labelW, y, valW, h, "FD");
    doc.rect(margin + half + labelW, y, valW, h, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.8);
    doc.setTextColor(...SLATE);
    doc.text(l1, margin + 1.8, y + 4.3);
    doc.text(l2, margin + half + 1.8, y + 4.3);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.2);
    doc.setTextColor(...NAVY);
    v1Lines.forEach((line, idx) => doc.text(line, margin + labelW + 1.8, y + 4.3 + idx * 4));
    v2Lines.forEach((line, idx) => doc.text(line, margin + half + labelW + 1.8, y + 4.3 + idx * 4));
    y += h;
  }
  y += 2;

  // 1. EXECUTIVE SUMMARY
  drawSectionHeading("1. Executive Summary");
  drawLongTextBox(record.executive_summary);

  // 2. KEY ACTIVITIES AND ASSIGNMENTS UNDERTAKEN
  drawSectionHeading("2. Key Activities and Assignments Undertaken");
  drawStructuredTable(
    [
      { label: "S/N", width: 10 },
      { label: "Activity / Assignment", width: 62 },
      { label: "Expected Outcome", width: 48 },
      { label: "Status", width: 22 },
      { label: "Remarks", width: contentWidth - 142 }
    ],
    (record.key_activities ?? []).map((row, idx) => [
      String(idx + 1),
      row.activity,
      row.expectedOutcome,
      row.status,
      row.remarks
    ]),
    "No activities recorded."
  );

  // 3. ACHIEVEMENTS AND PERFORMANCE
  drawSectionHeading("3. Achievements and Performance");
  drawStructuredTable(
    [
      { label: "S/N", width: 10 },
      { label: "Target / Objective", width: 46 },
      { label: "Achievement / Result", width: 52 },
      { label: "Evidence / Measurement", width: 42 },
      { label: "Remarks", width: contentWidth - 150 }
    ],
    (record.achievements ?? []).map((row, idx) => [
      String(idx + 1),
      row.target,
      row.achievement,
      row.evidence,
      row.remarks
    ]),
    "No achievements recorded."
  );

  // 4. STAFF AND PERSONNEL MANAGEMENT
  drawSectionHeading("4. Staff and Personnel Management");
  if (!record.has_supervised_staff && !record.staff_performance_summary && !record.staff_issues) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(8.5);
    doc.setTextColor(...SLATE);
    ensureSpace(7);
    doc.text("Not applicable — officer does not directly supervise staff.", margin + 2, y);
    y += 6;
  } else {
    drawSubLabel("Staff Performance Summary");
    drawLongTextBox(record.staff_performance_summary || "None reported.");
    drawSubLabel("Staff Issues Requiring Attention");
    drawLongTextBox(record.staff_issues || "None reported.");
  }

  // 5. OPERATIONAL AND ADMINISTRATIVE ACTIVITIES
  drawSectionHeading("5. Operational and Administrative Activities");
  drawStructuredTable(
    [
      { label: "S/N", width: 10 },
      { label: "Area", width: 44 },
      { label: "Activities / Progress", width: 72 },
      { label: "Outstanding Issues", width: contentWidth - 126 }
    ],
    (record.operations_activities ?? [])
      .filter((r) => r.activitiesProgress?.trim() || r.outstandingIssues?.trim())
      .map((row, idx) => [String(idx + 1), row.area, row.activitiesProgress, row.outstandingIssues]),
    "No operational & administrative updates entered."
  );

  // 6. FINANCIAL AND RESOURCE MANAGEMENT
  drawSectionHeading("6. Financial and Resource Management");
  drawStructuredTable(
    [
      { label: "S/N", width: 10 },
      { label: "Description", width: 62 },
      { label: "Amount / Quantity", width: 42 },
      { label: "Remarks", width: contentWidth - 114 }
    ],
    (record.financial_resources ?? []).map((row, idx) => [
      String(idx + 1),
      row.description,
      row.amountQuantity,
      row.remarks
    ]),
    "No financial entries recorded (where applicable)."
  );
  if (record.financial_notes?.trim()) {
    drawSubLabel("Additional Financial & Resource Notes");
    drawLongTextBox(record.financial_notes);
  }
  if ((record.attachments ?? []).length > 0) {
    drawSubLabel("Supporting Financial Records Attached");
    for (const file of record.attachments) {
      ensureSpace(5);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.2);
      doc.setTextColor(30, 41, 59);
      doc.text(`• ${file.name} (${formatFileSize(file.size)})`, margin + 2, y);
      y += 4.5;
    }
    y += 2;
  }

  // 7. CHALLENGES AND CONSTRAINTS
  drawSectionHeading("7. Challenges and Constraints");
  drawStructuredTable(
    [
      { label: "S/N", width: 10 },
      { label: "Challenge Identified", width: 44 },
      { label: "Effect on Operations", width: 44 },
      { label: "Action Taken", width: 44 },
      { label: "Support Required", width: contentWidth - 142 }
    ],
    (record.challenges ?? []).map((row, idx) => [
      String(idx + 1),
      row.challenge,
      row.effectOnOperations,
      row.actionTaken,
      row.supportRequired
    ]),
    "No challenges reported."
  );

  // 8. COMPLIANCE AND IMPLEMENTATION OF MANAGEMENT DIRECTIVES
  drawSectionHeading("8. Compliance and Implementation of Management Directives");
  drawStructuredTable(
    [
      { label: "S/N", width: 10 },
      { label: "Management Directive", width: 52 },
      { label: "Date Issued", width: 24 },
      { label: "Action Taken", width: 44 },
      { label: "Status", width: 20 },
      { label: "Remarks", width: contentWidth - 150 }
    ],
    (record.compliance_directives ?? []).map((row, idx) => [
      String(idx + 1),
      row.directive,
      row.dateIssued,
      row.actionTaken,
      row.status,
      row.remarks
    ]),
    "No management directives recorded."
  );

  // 9. RECOMMENDATIONS AND AREAS FOR IMPROVEMENT
  drawSectionHeading("9. Recommendations and Areas for Improvement");
  drawStructuredTable(
    [
      { label: "S/N", width: 10 },
      { label: "Identified Gap / Area", width: 52 },
      { label: "Recommendation", width: 62 },
      { label: "Expected Outcome", width: contentWidth - 124 }
    ],
    (record.recommendations ?? []).map((row, idx) => [
      String(idx + 1),
      row.gap,
      row.recommendation,
      row.expectedOutcome
    ]),
    "No recommendations entered."
  );

  // 10. PLAN AND PRIORITIES FOR THE NEXT REPORTING PERIOD (2027)
  drawSectionHeading(`10. Plan and Priorities for ${record.report_year + 1}`);
  drawStructuredTable(
    [
      { label: "S/N", width: 10 },
      { label: "Planned Activity / Target", width: 58 },
      { label: "Expected Result", width: 50 },
      { label: "Timeline", width: 28 },
      { label: "Responsible Person", width: contentWidth - 146 }
    ],
    (record.next_period_plan ?? []).map((row, idx) => [
      String(idx + 1),
      row.activity,
      row.expectedResult,
      row.timeline,
      row.responsiblePerson
    ]),
    "No next-period plans recorded."
  );

  // 11. MANAGEMENT SUPPORT AND APPROVALS REQUIRED
  drawSectionHeading("11. Management Support and Approvals Required");
  drawStructuredTable(
    [
      { label: "S/N", width: 10 },
      { label: "Matter Requiring Attention", width: 52 },
      { label: "Reason / Justification", width: 60 },
      { label: "Decision / Support Required", width: contentWidth - 122 }
    ],
    (record.management_support ?? []).map((row, idx) => [
      String(idx + 1),
      row.matter,
      row.reason,
      row.decisionRequired
    ]),
    "No management approvals or escalations listed."
  );

  // 12. CONCLUSION
  drawSectionHeading("12. Conclusion");
  drawLongTextBox(record.conclusion);

  // DECLARATION AND SIGN-OFF
  drawSectionHeading("Declaration and Sign-Off");
  ensureSpace(26);
  doc.setFont("helvetica", "italic");
  doc.setFontSize(8.2);
  doc.setTextColor(...SLATE);
  const declText =
    "I hereby confirm that the information contained in this report is accurate and represents the activities, performance and operational position of my department, unit or subsidiary during the stated reporting period.";
  const declLines = doc.splitTextToSize(declText, contentWidth) as string[];
  declLines.forEach((line) => {
    doc.text(line, margin, y);
    y += 4;
  });
  y += 2;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...NAVY);
  doc.text(`Name: ${sanitizeText(record.declarant_name)}`, margin, y);
  doc.text(`Designation: ${sanitizeText(record.declarant_designation)}`, margin + half, y);
  y += 5.5;
  doc.text(`Date: ${sanitizeText(record.declarant_date)}`, margin, y);
  doc.text(
    `Electronic Declaration: ${record.declaration_confirmed ? "Confirmed" : "Pending"}`,
    margin + half,
    y
  );
  y += 7;

  // MANAGEMENT / ADMINISTRATION REVIEW
  drawSectionHeading("Management / Administration Review");
  const review = record.admin_review ?? {};
  ensureSpace(24);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...NAVY);
  doc.text(`Reviewed By: ${sanitizeText(review.reviewedByName)}`, margin, y);
  doc.text(`Review Date: ${sanitizeText(review.reviewDate)}`, margin + half, y);
  y += 5.5;
  drawSubLabel("Observations / Comments");
  drawLongTextBox(review.observations || "Pending Management / Administration review.");
  drawSubLabel("Action Required");
  drawLongTextBox(review.actionRequired || "—");

  // Page Footers
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(...BORDER);
    doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(...SLATE);
    doc.text(
      "THE TANJURIEL WAY OF WORKING: PROFESSIONALISM • STRUCTURE • ACCOUNTABILITY • PERFORMANCE",
      margin,
      pageHeight - 7.5
    );
    doc.setFont("helvetica", "normal");
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 7.5, { align: "right" });
  }

  const safeOfficer = record.officer_name.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "");
  doc.save(`Tanjuriel_Annual_Report_${record.report_year}_${safeOfficer || record.reference_code}.pdf`);
}
