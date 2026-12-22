"use client";

import React, { useEffect, useState } from "react";
import { StaffIdCardBack, StaffIdCardFront, type StaffIdCardData } from "@/app/components/staff-id-card";
import {
  downloadStaffIdCardA4Pdf,
  downloadStaffIdCardCr80Pdf,
  downloadStaffIdCardPngs
} from "@/lib/ims/staff-id-card-export";
import {
  ID_CARD_HEIGHT,
  ID_CARD_WIDTH,
  renderStaffIdCardBackCanvas,
  renderStaffIdCardFrontCanvas
} from "@/lib/ims/staff-id-card-render";

const SAMPLE_STAFF: StaffIdCardData = {
  id: "sample",
  fullName: "Shedrack Bata",
  jobTitle: "General Manager",
  staffNumber: "TAN/EMP/HDO/2026/003",
  subsidiaryName: "Tanjuriel Corporation",
  departmentName: "Head Office",
  phone: "09031110001",
  photoUrl: "/gm-photo.jpg",
  validUntil: "December 2027"
};

export default function IdCardPreviewPage() {
  const [sheetDataUrl, setSheetDataUrl] = useState<string | null>(null);
  const [frontDataUrl, setFrontDataUrl] = useState<string | null>(null);
  const [backDataUrl, setBackDataUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      if (document.fonts?.ready) await document.fonts.ready;
      const [front, back] = await Promise.all([
        renderStaffIdCardFrontCanvas(SAMPLE_STAFF),
        renderStaffIdCardBackCanvas(SAMPLE_STAFF)
      ]);
      const frontPng = front.toDataURL("image/png");
      const backPng = back.toDataURL("image/png");

      const sheet = document.createElement("canvas");
      const pad = 48;
      const gap = 48;
      const headerH = 54;
      sheet.width = pad * 2 + ID_CARD_WIDTH * 2 + gap;
      sheet.height = pad * 2 + headerH + ID_CARD_HEIGHT;
      const ctx = sheet.getContext("2d")!;

      ctx.fillStyle = "#f1f5f9";
      ctx.fillRect(0, 0, sheet.width, sheet.height);

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#1e40af";
      ctx.font = '700 22px "Inter", "Segoe UI", Arial, sans-serif';
      ctx.fillText("FRONT  (54mm × 85.6mm · CR80)", pad + ID_CARD_WIDTH / 2, pad + 20);
      ctx.fillText("BACK  (54mm × 85.6mm · CR80)", pad + ID_CARD_WIDTH + gap + ID_CARD_WIDTH / 2, pad + 20);

      const drawCard = (card: HTMLCanvasElement, x: number, y: number) => {
        ctx.save();
        ctx.shadowColor = "rgba(15, 23, 42, 0.16)";
        ctx.shadowBlur = 28;
        ctx.shadowOffsetY = 10;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.roundRect(x, y, ID_CARD_WIDTH, ID_CARD_HEIGHT, 28);
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x, y, ID_CARD_WIDTH, ID_CARD_HEIGHT, 28);
        ctx.clip();
        ctx.drawImage(card, x, y);
        ctx.restore();

        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(x, y, ID_CARD_WIDTH, ID_CARD_HEIGHT, 28);
        ctx.stroke();
      };

      drawCard(front, pad, pad + headerH);
      drawCard(back, pad + ID_CARD_WIDTH + gap, pad + headerH);

      if (active) {
        setFrontDataUrl(frontPng);
        setBackDataUrl(backPng);
        setSheetDataUrl(sheet.toDataURL("image/png"));
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function runExport(key: string, fn: () => Promise<void>) {
    setBusy(key);
    try {
      await fn();
    } finally {
      setBusy(null);
    }
  }

  return (
    <main className="min-h-screen bg-[linear-gradient(180deg,#f8fafc_0%,#eef2ff_45%,#f8fafc_100%)] px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="text-center">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-800">
            Tanjuriel Corporation · Print-Ready Preview
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950">
            Staff Identity Card — Front &amp; Back (CR80 Standard · 54mm × 85.6mm · 300 DPI)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Stacked brand header, scannable QR verification code, HQ return details, and Director of Administration signature.{" "}
            <a href="/verify/sample" className="font-semibold text-blue-800 underline">
              Preview scan verification page →
            </a>
          </p>

          {/* Direct Print-Ready Download Buttons */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => runExport("cr80", () => downloadStaffIdCardCr80Pdf([SAMPLE_STAFF]))}
              className="rounded-xl bg-blue-800 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-900 disabled:opacity-60"
            >
              {busy === "cr80" ? "Building PDF..." : "Download CR80 PDF (PVC Printer)"}
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => runExport("a4", () => downloadStaffIdCardA4Pdf([SAMPLE_STAFF]))}
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-slate-800 disabled:opacity-60"
            >
              {busy === "a4" ? "Building A4 PDF..." : "Download A4 Print Sheet PDF"}
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => runExport("front", () => downloadStaffIdCardPngs(SAMPLE_STAFF, "front"))}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 shadow-sm hover:bg-slate-50 disabled:opacity-60"
            >
              Download Front PNG (300 DPI)
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => runExport("back", () => downloadStaffIdCardPngs(SAMPLE_STAFF, "back"))}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 shadow-sm hover:bg-slate-50 disabled:opacity-60"
            >
              Download Back PNG (300 DPI)
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-start justify-center gap-8">
          <div className="flex flex-col items-center gap-2.5">
            <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-blue-800 ring-1 ring-blue-200">
              Front
            </span>
            <StaffIdCardFront staff={SAMPLE_STAFF} widthPx={324} />
          </div>

          <div className="flex flex-col items-center gap-2.5">
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold uppercase tracking-wider text-slate-700 ring-1 ring-slate-200">
              Back
            </span>
            <StaffIdCardBack staff={SAMPLE_STAFF} widthPx={324} />
          </div>
        </div>

        {sheetDataUrl && (
          <div className="hidden" id="id-card-sheet-data" data-url={sheetDataUrl} />
        )}
        {frontDataUrl && (
          <div className="hidden" id="id-card-front-data" data-url={frontDataUrl} />
        )}
        {backDataUrl && (
          <div className="hidden" id="id-card-back-data" data-url={backDataUrl} />
        )}
      </div>
    </main>
  );
}
