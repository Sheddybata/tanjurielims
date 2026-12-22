"use client";

import React, { useMemo } from "react";
import QRCode from "qrcode";

export interface StaffIdCardData {
  id?: string;
  fullName: string;
  jobTitle: string;
  staffNumber: string;
  subsidiaryName: string;
  departmentName: string;
  phone?: string;
  email?: string | null;
  photoUrl?: string | null;
  validUntil?: string;
  verifyBaseUrl?: string;
}

export function buildVerifyUrl(staff: StaffIdCardData) {
  const base = (staff.verifyBaseUrl || "https://ims.tanjuriel.com").replace(/\/+$/, "");
  const key = encodeURIComponent(staff.id || staff.staffNumber || "sample");
  return `${base}/verify/${key}`;
}

function getInitials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .join("") || "TC"
  );
}

function QrCodeSvg({ value, className }: { value: string; className?: string }) {
  const { size, rects } = useMemo(() => {
    const qr = QRCode.create(value, { errorCorrectionLevel: "M" });
    const n = qr.modules.size;
    const cells: Array<{ x: number; y: number }> = [];
    for (let y = 0; y < n; y += 1) {
      for (let x = 0; x < n; x += 1) {
        if (qr.modules.get(x, y)) cells.push({ x, y });
      }
    }
    return { size: n, rects: cells };
  }, [value]);

  const quiet = 2;
  const total = size + quiet * 2;

  return (
    <svg
      viewBox={`0 0 ${total} ${total}`}
      shapeRendering="crispEdges"
      aria-label={`Verification QR code for ${value}`}
      className={className}
    >
      <rect x={0} y={0} width={total} height={total} fill="#ffffff" />
      {rects.map((cell, idx) => (
        <rect
          key={idx}
          x={cell.x + quiet}
          y={cell.y + quiet}
          width={1}
          height={1}
          fill="#0b192c"
        />
      ))}
    </svg>
  );
}

/**
 * Tanjuriel Corporation Staff ID Card — FRONT (Standard CR80 Portrait: 54mm x 85.6mm)
 * Large legible typography, centered logo above "TANJURIEL CORPORATION", portrait photo,
 * Staff ID / Subsidiary / Unit (no staff phone), and scannable verification QR code.
 */
export function StaffIdCardFront({
  staff,
  widthPx = 324
}: {
  staff: StaffIdCardData;
  widthPx?: number;
}) {
  const heightPx = Math.round(widthPx * (85.6 / 54));
  const verifyUrl = buildVerifyUrl(staff);

  return (
    <div
      style={{ width: widthPx, height: heightPx }}
      className="relative overflow-hidden rounded-[18px] border border-slate-200 bg-white shadow-[0_14px_40px_rgba(15,23,42,0.14)] select-none"
    >
      {/* Background Geometric Ribbons & Subtle Curves */}
      <svg
        viewBox="0 0 324 514"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <polygon points="0,0 68,0 24,44 0,68" fill="#5da8f6" />
        <polygon points="0,0 24,0 24,232 0,256" fill="#1860b5" />
        <path
          d="M 244 102 Q 278 138 330 126"
          fill="none"
          stroke="#bfdbfe"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path
          d="M -6 410 Q 32 424 48 464"
          fill="none"
          stroke="#bfdbfe"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <polygon points="274,485 324,435 324,485" fill="#5da8f6" />
        <rect x="0" y="485" width="324" height="29" fill="#1860b5" />
        <polygon points="256,514 284,485 324,485 324,514" fill="#0f4c9c" />
      </svg>

      {/* Card Foreground Content */}
      <div className="relative z-10 flex h-full flex-col items-center px-5 pt-2.5 pb-8">
        {/* Centered Vertical Brand Lockup (Logo above TANJURIEL CORPORATION) */}
        <div className="flex flex-col items-center text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/tanjuriel-logo.jpg"
            alt="Tanjuriel Corporation"
            className="h-12 w-12 object-contain"
          />
          <p className="mt-0.5 text-[15.5px] font-extrabold tracking-[0.04em] text-[#0b192c]">
            TANJURIEL CORPORATION
          </p>
        </div>

        {/* Centered Portrait Photo Frame */}
        <div className="mt-2 h-[140px] w-[126px] overflow-hidden rounded-[7px] border-[3px] border-white bg-slate-100 shadow-[0_4px_16px_rgba(15,23,42,0.12)] ring-1 ring-slate-200">
          {staff.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={staff.photoUrl}
              alt={staff.fullName}
              className="h-full w-full object-cover object-top"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-b from-slate-100 to-slate-200 text-slate-500">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-lg font-bold text-[#1860b5] shadow-sm">
                {getInitials(staff.fullName)}
              </div>
              <span className="mt-1.5 text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                Staff Portrait
              </span>
            </div>
          )}
        </div>

        {/* Staff Full Name */}
        <h2 className="mt-2 max-w-full text-center text-[21px] font-extrabold leading-[1.12] tracking-tight text-[#0c1b33]">
          {staff.fullName}
        </h2>

        {/* Royal Blue Job Title Pill */}
        <div className="mt-1.5 inline-flex max-w-[94%] items-center justify-center rounded-[4px] bg-[#1860b5] px-4 py-1 shadow-sm">
          <span className="truncate text-[12.5px] font-bold tracking-wide text-white">
            {staff.jobTitle || "Staff Member"}
          </span>
        </div>

        {/* Structured Details Block (ID No, Subsidiary, Unit/Dept — no phone) */}
        <div className="mt-2.5 w-full pl-2 pr-0.5 text-[12.5px] leading-[1.6] text-slate-900">
          <div className="grid grid-cols-[76px_10px_1fr] items-baseline">
            <span className="font-bold text-slate-950">ID No</span>
            <span className="font-bold text-slate-700">:</span>
            <span className="truncate font-mono text-[11.5px] font-bold text-slate-900">
              {staff.staffNumber}
            </span>
          </div>
          <div className="grid grid-cols-[76px_10px_1fr] items-baseline">
            <span className="font-bold text-slate-950">Subsidiary</span>
            <span className="font-bold text-slate-700">:</span>
            <span className="truncate font-semibold text-slate-900">{staff.subsidiaryName}</span>
          </div>
          <div className="grid grid-cols-[76px_10px_1fr] items-baseline">
            <span className="font-bold text-slate-950">Unit / Dept</span>
            <span className="font-bold text-slate-700">:</span>
            <span className="truncate font-semibold text-slate-900">{staff.departmentName}</span>
          </div>
        </div>

        {/* Bottom Scannable Verification QR Code */}
        <div className="mt-auto flex flex-col items-center pt-1.5">
          <div className="rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
            <QrCodeSvg value={verifyUrl} className="h-[88px] w-[88px]" />
          </div>
          <p className="mt-1 text-[8.5px] font-bold uppercase tracking-[0.16em] text-slate-600">
            Scan to Verify Staff
          </p>
        </div>
      </div>

      {/* Bottom Footer Band */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex h-[29px] items-center justify-center">
        <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-white">
          Liberating The Nations
        </p>
      </div>
    </div>
  );
}

/**
 * Tanjuriel Corporation Staff ID Card — BACK (Standard CR80 Portrait: 54mm x 85.6mm)
 * Large legible policy clauses, HQ return address (No. 1A Kashim Ibrahim Street) & phone (09031110001),
 * Validity only (no Staff ID on back), and transparent Director of Administration signature.
 */
export function StaffIdCardBack({
  staff,
  widthPx = 324
}: {
  staff: StaffIdCardData;
  widthPx?: number;
}) {
  const heightPx = Math.round(widthPx * (85.6 / 54));

  return (
    <div
      style={{ width: widthPx, height: heightPx }}
      className="relative overflow-hidden rounded-[18px] border border-slate-200 bg-white shadow-[0_14px_40px_rgba(15,23,42,0.14)] select-none"
    >
      {/* Matching Geometric Accent Frame */}
      <svg
        viewBox="0 0 324 514"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <rect x="0" y="0" width="324" height="39" fill="#1860b5" />
        <polygon points="0,39 74,39 46,54 0,54" fill="#5da8f6" />
        <polygon points="0,485 48,485 0,437" fill="#5da8f6" />
        <rect x="0" y="485" width="324" height="29" fill="#1860b5" />
      </svg>

      {/* Top Band Text */}
      <div className="relative z-10 flex h-[39px] items-center justify-center">
        <p className="text-[12px] font-extrabold uppercase tracking-[0.16em] text-white">
          Official Staff Identity Card
        </p>
      </div>

      {/* Back Body Content */}
      <div className="relative z-10 flex h-[calc(100%-68px)] flex-col items-center justify-between px-4 pt-3.5 pb-3 text-center">
        <div className="flex flex-col items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/tanjuriel-logo.jpg"
            alt="Tanjuriel Corporation"
            className="h-14 w-14 rounded-full object-contain"
          />
          <p className="mt-1 text-[15px] font-extrabold tracking-[0.03em] text-slate-950">
            TANJURIEL CORPORATION
          </p>
          <p className="text-[9.5px] font-bold uppercase tracking-[0.1em] text-[#1860b5]">
            Office of Administration &amp; Human Resources
          </p>
        </div>

        {/* Terms & Return Policy with HQ Address and Phone */}
        <div className="w-full space-y-2 rounded-xl border border-slate-200 bg-slate-50/90 p-3 text-left text-[11px] leading-[1.45] text-slate-800">
          <p>
            <strong className="text-slate-950">1.</strong> This identity card remains the property of{" "}
            <strong className="text-slate-950">Tanjuriel Corporation</strong> and is strictly non-transferable.
          </p>
          <p>
            <strong className="text-slate-950">2.</strong> The bearer is an authorised member of staff and
            must display this card while on official premises or duty.
          </p>
          <p>
            <strong className="text-slate-950">3.</strong> If found, please return immediately to{" "}
            <strong className="text-slate-950">
              Tanjuriel Corporation HQ, No. 1A Kashim Ibrahim Street
            </strong>{" "}
            or call <strong className="text-[#1860b5]">09031110001</strong>.
          </p>
        </div>

        {/* Validity Only (Staff ID is on front only) */}
        <div className="flex w-full items-center justify-between rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2 text-[11px]">
          <span className="font-bold text-slate-600">Valid Until</span>
          <span className="font-extrabold text-[#1860b5]">{staff.validUntil || "December 2027"}</span>
        </div>

        {/* Authorised Signatory with Transparent DOA Signature */}
        <div className="flex w-full flex-col items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/doa-signature.png"
            alt="Director of Administration Signature"
            className="-mb-3 h-14 w-auto object-contain"
          />
          <div className="w-48 border-b border-slate-500" />
          <p className="mt-1 text-[12px] font-extrabold text-slate-950">Director of Administration</p>
          <p className="text-[9.5px] font-medium text-slate-600">
            Authorised Signatory · Tanjuriel Corporation
          </p>
        </div>
      </div>

      {/* Bottom Footer Band */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex h-[29px] items-center justify-center">
        <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-white">
          Liberating The Nations
        </p>
      </div>
    </div>
  );
}
