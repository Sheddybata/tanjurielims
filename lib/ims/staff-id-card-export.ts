"use client";

import type { StaffIdCardData } from "@/app/components/staff-id-card";
import {
  renderStaffIdCardBackCanvas,
  renderStaffIdCardFrontCanvas
} from "@/lib/ims/staff-id-card-render";

// Standard CR80 Portrait dimensions in millimetres
export const CR80_WIDTH_MM = 54;
export const CR80_HEIGHT_MM = 85.6;

function safeFileSlug(text: string) {
  return (
    text
      .trim()
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "staff"
  );
}

function triggerDownload(blobOrDataUrl: Blob | string, filename: string) {
  const url =
    typeof blobOrDataUrl === "string" ? blobOrDataUrl : URL.createObjectURL(blobOrDataUrl);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  if (typeof blobOrDataUrl !== "string") {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export async function downloadStaffIdCardPngs(staff: StaffIdCardData, side: "front" | "back" | "both" = "both") {
  if (document.fonts?.ready) await document.fonts.ready;
  const slug = safeFileSlug(`${staff.fullName}-${staff.staffNumber}`);

  if (side === "front" || side === "both") {
    const front = await renderStaffIdCardFrontCanvas(staff);
    triggerDownload(front.toDataURL("image/png"), `${slug}-FRONT-300dpi.png`);
  }
  if (side === "back" || side === "both") {
    const back = await renderStaffIdCardBackCanvas(staff);
    triggerDownload(back.toDataURL("image/png"), `${slug}-BACK-300dpi.png`);
  }
}

/**
 * Exact CR80 (54mm x 85.6mm) 2-page PDF per staff member:
 * Page 1 = Front, Page 2 = Back (ready for PVC ID card printers like Evolis / Fargo / Zebra)
 */
export async function downloadStaffIdCardCr80Pdf(staffList: StaffIdCardData[], filename?: string) {
  if (staffList.length === 0) return;
  if (document.fonts?.ready) await document.fonts.ready;
  const { jsPDF } = await import("jspdf");

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: [CR80_WIDTH_MM, CR80_HEIGHT_MM],
    compress: true
  });

  for (let i = 0; i < staffList.length; i++) {
    const staff = staffList[i];
    const [front, back] = await Promise.all([
      renderStaffIdCardFrontCanvas(staff),
      renderStaffIdCardBackCanvas(staff)
    ]);

    if (i > 0) doc.addPage([CR80_WIDTH_MM, CR80_HEIGHT_MM], "portrait");
    doc.addImage(front.toDataURL("image/png"), "PNG", 0, 0, CR80_WIDTH_MM, CR80_HEIGHT_MM, undefined, "FAST");

    doc.addPage([CR80_WIDTH_MM, CR80_HEIGHT_MM], "portrait");
    doc.addImage(back.toDataURL("image/png"), "PNG", 0, 0, CR80_WIDTH_MM, CR80_HEIGHT_MM, undefined, "FAST");
  }

  const outName =
    filename ||
    (staffList.length === 1
      ? `${safeFileSlug(staffList[0].fullName)}-ID-Card-CR80.pdf`
      : `Tanjuriel-Staff-ID-Cards-CR80-${staffList.length}.pdf`);
  doc.save(outName);
}

function drawCropMarks(doc: any, x: number, y: number, w: number, h: number) {
  const len = 3.5;
  const gap = 1.2;
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.2);

  // Top-left
  doc.line(x - gap - len, y, x - gap, y);
  doc.line(x, y - gap - len, x, y - gap);
  // Top-right
  doc.line(x + w + gap, y, x + w + gap + len, y);
  doc.line(x + w, y - gap - len, x + w, y - gap);
  // Bottom-left
  doc.line(x - gap - len, y + h, x - gap, y + h);
  doc.line(x, y + h + gap, x, y + h + gap + len);
  // Bottom-right
  doc.line(x + w + gap, y + h, x + w + gap + len, y + h);
  doc.line(x + w, y + h + gap, x + w, y + h + gap + len);
}

/**
 * Standard A4 (210mm x 297mm) print sheet with Front + Back placed side-by-side
 * at true CR80 (54mm x 85.6mm) scale with trim crop marks (3 staff per A4 page).
 */
export async function downloadStaffIdCardA4Pdf(staffList: StaffIdCardData[], filename?: string) {
  if (staffList.length === 0) return;
  if (document.fonts?.ready) await document.fonts.ready;
  const { jsPDF } = await import("jspdf");

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
    compress: true
  });

  const rowsPerPage = 3;
  const startY = 18;
  const rowGap = 8;
  const colGap = 14;
  const totalRowW = CR80_WIDTH_MM * 2 + colGap;
  const leftX = (210 - totalRowW) / 2;
  const rightX = leftX + CR80_WIDTH_MM + colGap;

  for (let i = 0; i < staffList.length; i++) {
    const rowIdx = i % rowsPerPage;
    if (i > 0 && rowIdx === 0) doc.addPage("a4", "portrait");

    if (rowIdx === 0) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(30, 64, 175);
      doc.text(
        "TANJURIEL CORPORATION — PRINT-READY STAFF ID CARDS (100% SCALE · CR80 54mm x 85.6mm)",
        105,
        10,
        { align: "center" }
      );
    }

    const staff = staffList[i];
    const [front, back] = await Promise.all([
      renderStaffIdCardFrontCanvas(staff),
      renderStaffIdCardBackCanvas(staff)
    ]);

    const y = startY + rowIdx * (CR80_HEIGHT_MM + rowGap);
    doc.addImage(front.toDataURL("image/png"), "PNG", leftX, y, CR80_WIDTH_MM, CR80_HEIGHT_MM, undefined, "FAST");
    doc.addImage(back.toDataURL("image/png"), "PNG", rightX, y, CR80_WIDTH_MM, CR80_HEIGHT_MM, undefined, "FAST");

    drawCropMarks(doc, leftX, y, CR80_WIDTH_MM, CR80_HEIGHT_MM);
    drawCropMarks(doc, rightX, y, CR80_WIDTH_MM, CR80_HEIGHT_MM);
  }

  const outName =
    filename ||
    (staffList.length === 1
      ? `${safeFileSlug(staffList[0].fullName)}-ID-Card-A4-Sheet.pdf`
      : `Tanjuriel-Staff-ID-Cards-A4-Sheets-${staffList.length}.pdf`);
  doc.save(outName);
}
