import React from "react";
import { getSupabaseAdmin } from "@/lib/supabase/client";

export const dynamic = "force-dynamic";

const INACTIVE_STATUSES = new Set(["resigned", "retired", "dismissed", "terminated", "inactive"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function formatStatusLabel(raw?: string | null) {
  const s = (raw || "active").toLowerCase();
  if (s === "active") return "Active Staff";
  if (s === "permanent") return "Active (Permanent)";
  if (s === "probation") return "Active (Probation)";
  if (s === "contract") return "Active (Contract)";
  if (s === "intern") return "Active (Intern)";
  if (s === "nysc") return "Active (NYSC)";
  if (s === "on_leave") return "Active (On Leave)";
  if (s === "suspended") return "Suspended";
  if (s === "resigned") return "Former Staff (Resigned)";
  if (s === "retired") return "Former Staff (Retired)";
  if (s === "dismissed") return "Former Staff (Dismissed)";
  return raw || "Active";
}

function formatEmploymentType(raw?: string | null) {
  if (!raw) return "—";
  const s = raw.toLowerCase();
  if (s === "full_time") return "Full-Time";
  if (s === "part_time") return "Part-Time";
  if (s === "nysc") return "NYSC Corps Member";
  return raw
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatNationality(raw?: string | null) {
  if (!raw) return null;
  if (raw.trim().toLowerCase() === "nigeria") return "Nigerian";
  return raw.trim();
}

function formatJoinDate(raw?: string | null) {
  if (!raw) return "—";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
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

export default async function VerifyStaffIdPage({
  params
}: {
  params: { id: string };
}) {
  const rawParam = decodeURIComponent(params.id || "").trim();

  // Special preview mode for sample card QR code (/verify/sample)
  const isSample = rawParam.toLowerCase() === "sample";

  let staff: {
    id: string;
    staff_number: string;
    full_name: string;
    job_title: string | null;
    phone: string | null;
    work_email: string | null;
    employment_type: string | null;
    work_location: string | null;
    start_date: string | null;
    status: string | null;
    sex: string | null;
    nationality: string | null;
    blood_group: string | null;
    next_of_kin_name: string | null;
    next_of_kin_phone: string | null;
    subsidiary_name: string | null;
    department_name: string | null;
    photoUrl: string | null;
  } | null = null;

  if (isSample) {
    staff = {
      id: "sample",
      staff_number: "TAN/EMP/HDO/2026/003",
      full_name: "Shedrack Bata",
      job_title: "General Manager",
      phone: "09031110001",
      work_email: "gm@tanjuriel.com",
      employment_type: "full_time",
      work_location: "No. 1A Kashim Ibrahim Street (HQ)",
      start_date: "2026-01-15",
      status: "permanent",
      sex: "Male",
      nationality: "Nigerian",
      blood_group: "O+",
      next_of_kin_name: "Tanjuriel Administration (On File)",
      next_of_kin_phone: "09031110001",
      subsidiary_name: "Tanjuriel Corporation",
      department_name: "Head Office",
      photoUrl: "/gm-photo.jpg"
    };
  } else if (rawParam) {
    try {
      const admin = getSupabaseAdmin();
      const selectCols =
        "id, staff_number, full_name, job_title, phone, work_email, employment_type, work_location, start_date, status, sex, nationality, blood_group, next_of_kin_name, next_of_kin_phone, photograph_path, departments(name, subsidiaries(name))";

      const query = UUID_RE.test(rawParam)
        ? admin.from("staff").select(selectCols).eq("id", rawParam).maybeSingle()
        : admin.from("staff").select(selectCols).ilike("staff_number", rawParam).maybeSingle();

      const { data } = await query;
      if (data) {
        const dept = Array.isArray((data as any).departments)
          ? (data as any).departments[0]
          : (data as any).departments;
        const sub = dept
          ? Array.isArray(dept.subsidiaries)
            ? dept.subsidiaries[0]
            : dept.subsidiaries
          : null;

        let photoUrl: string | null = null;
        if ((data as any).photograph_path) {
          const { data: signed } = await admin.storage
            .from("staff-applications")
            .createSignedUrl((data as any).photograph_path, 60 * 30);
          photoUrl = signed?.signedUrl ?? null;
        }

        staff = {
          id: (data as any).id,
          staff_number: (data as any).staff_number || "—",
          full_name: (data as any).full_name,
          job_title: (data as any).job_title ?? null,
          phone: (data as any).phone ?? null,
          work_email: (data as any).work_email ?? null,
          employment_type: (data as any).employment_type ?? null,
          work_location: (data as any).work_location ?? null,
          start_date: (data as any).start_date ?? null,
          status: (data as any).status ?? "active",
          sex: (data as any).sex ?? null,
          nationality: formatNationality((data as any).nationality),
          blood_group: (data as any).blood_group ?? null,
          next_of_kin_name: (data as any).next_of_kin_name ?? null,
          next_of_kin_phone: (data as any).next_of_kin_phone ?? null,
          subsidiary_name: sub?.name ?? "Tanjuriel Corporation",
          department_name: dept?.name ?? null,
          photoUrl
        };
      }
    } catch {
      staff = null;
    }
  }

  const verifiedAt = new Date().toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });

  if (!staff) {
    return (
      <main className="min-h-screen bg-[linear-gradient(180deg,#f8fafc_0%,#eef2ff_45%,#f8fafc_100%)] px-4 py-10">
        <div className="mx-auto max-w-md rounded-3xl border border-rose-200 bg-white p-6 text-center shadow-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/tanjuriel-logo.jpg"
            alt="Tanjuriel Corporation"
            className="mx-auto h-16 w-16 rounded-full object-contain"
          />
          <p className="mt-2 text-sm font-extrabold tracking-wide text-slate-950">
            TANJURIEL CORPORATION
          </p>
          <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3.5 py-1 text-xs font-bold text-rose-700 ring-1 ring-rose-200">
            ✕ Unverified Identity Card
          </div>
          <h1 className="mt-3 text-lg font-bold text-slate-950">Staff Record Not Found</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            This QR code does not match an official record in the Tanjuriel Corporation staff registry.
            Please contact the Office of Administration to verify.
          </p>
          <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
            <p className="font-semibold text-slate-900">Tanjuriel Corporation Headquarters</p>
            <p className="mt-1">No. 1A Kashim Ibrahim Street</p>
            <a
              href="tel:09031110001"
              className="mt-2 inline-flex items-center justify-center rounded-xl bg-blue-800 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-900"
            >
              Call Administration · 09031110001
            </a>
          </div>
        </div>
      </main>
    );
  }

  const normalizedStatus = (staff.status || "active").toLowerCase();
  const isInactive = INACTIVE_STATUSES.has(normalizedStatus);
  const isSuspended = normalizedStatus === "suspended";

  return (
    <main className="min-h-screen bg-[linear-gradient(180deg,#f8fafc_0%,#eef2ff_45%,#f8fafc_100%)] px-3.5 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-lg space-y-4">
        {/* Main Official Identity Verification Card */}
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_18px_50px_rgba(15,23,42,0.08)]">
          {/* Status Top Banner */}
          <div
            className={`px-5 py-3 text-center text-xs font-bold uppercase tracking-[0.16em] text-white ${
              isInactive
                ? "bg-rose-600"
                : isSuspended
                  ? "bg-amber-600"
                  : "bg-emerald-600"
            }`}
          >
            {isInactive
              ? "✕ Former Staff — ID Card Inactive"
              : isSuspended
                ? "! Staff Account Suspended"
                : "✓ Verified Active Tanjuriel Staff"}
          </div>

          <div className="px-5 pt-6 pb-6 sm:px-7">
            {/* Centered Tanjuriel Brand Lockup (matches front of card) */}
            <div className="flex flex-col items-center text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/tanjuriel-logo.jpg"
                alt="Tanjuriel Corporation"
                className="h-14 w-14 rounded-full object-contain"
              />
              <p className="mt-1.5 text-sm font-extrabold tracking-[0.06em] text-slate-950">
                TANJURIEL CORPORATION
              </p>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-blue-800">
                Official Staff Identity Verification
              </p>
            </div>

            {/* Staff Portrait + Name + Designation */}
            <div className="mt-5 flex flex-col items-center text-center">
              <div className="h-36 w-32 overflow-hidden rounded-2xl border-4 border-white bg-slate-100 shadow-md ring-1 ring-slate-200">
                {staff.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={staff.photoUrl}
                    alt={staff.full_name}
                    className="h-full w-full object-cover object-top"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-slate-100 to-slate-200 text-2xl font-extrabold text-blue-800">
                    {getInitials(staff.full_name)}
                  </div>
                )}
              </div>

              <h1 className="mt-4 text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">
                {staff.full_name}
              </h1>

              <span className="mt-2 inline-flex items-center rounded-lg bg-blue-800 px-4 py-1.5 text-xs font-bold tracking-wide text-white shadow-sm">
                {staff.job_title || "Staff Member"}
              </span>

              <p className="mt-2 font-mono text-xs font-semibold text-slate-600">
                {staff.staff_number}
              </p>
            </div>

            {/* Full Official Details Grid */}
            <div className="mt-6 divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-slate-50/70 px-4">
              <div className="flex items-center justify-between gap-4 py-3 text-sm">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Employment Status
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    isInactive
                      ? "bg-rose-100 text-rose-800"
                      : isSuspended
                        ? "bg-amber-100 text-amber-800"
                        : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  {formatStatusLabel(staff.status)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 py-3 text-sm">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Subsidiary
                </span>
                <span className="text-right font-semibold text-slate-900">
                  {staff.subsidiary_name || "Tanjuriel Corporation"}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 py-3 text-sm">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Department / Unit
                </span>
                <span className="text-right font-semibold text-slate-900">
                  {staff.department_name || "—"}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 py-3 text-sm">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Employment Type
                </span>
                <span className="text-right font-medium text-slate-800">
                  {formatEmploymentType(staff.employment_type)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 py-3 text-sm">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Work Location
                </span>
                <span className="text-right font-medium text-slate-800">
                  {staff.work_location || "—"}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 py-3 text-sm">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Date Joined
                </span>
                <span className="text-right font-medium text-slate-800">
                  {formatJoinDate(staff.start_date)}
                </span>
              </div>

              {(staff.sex || staff.nationality) && (
                <div className="flex items-center justify-between gap-4 py-3 text-sm">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Gender / Nationality
                  </span>
                  <span className="text-right font-medium text-slate-800">
                    {[staff.sex, staff.nationality].filter(Boolean).join(" · ")}
                  </span>
                </div>
              )}

              {staff.phone && (
                <div className="flex items-center justify-between gap-4 py-3 text-sm">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Official Phone
                  </span>
                  <a
                    href={`tel:${staff.phone}`}
                    className="text-right font-semibold text-blue-800 hover:underline"
                  >
                    {staff.phone}
                  </a>
                </div>
              )}

              {staff.work_email && (
                <div className="flex items-center justify-between gap-4 py-3 text-sm">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Work Email
                  </span>
                  <a
                    href={`mailto:${staff.work_email}`}
                    className="truncate text-right font-medium text-blue-800 hover:underline"
                  >
                    {staff.work_email}
                  </a>
                </div>
              )}
            </div>

            {/* Emergency & Medical Information */}
            <div className="mt-5 overflow-hidden rounded-2xl border border-rose-200 bg-rose-50/40">
              <div className="flex items-center justify-between border-b border-rose-200/80 bg-rose-600/10 px-4 py-2.5">
                <span className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-rose-800">
                  + Emergency &amp; Vital Information
                </span>
                {staff.blood_group && (
                  <span className="inline-flex items-center rounded-md bg-rose-600 px-2.5 py-0.5 text-xs font-extrabold tracking-wide text-white shadow-sm">
                    Blood Group: {staff.blood_group}
                  </span>
                )}
              </div>

              <div className="divide-y divide-rose-100 px-4">
                <div className="flex items-center justify-between gap-4 py-3 text-sm">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Blood Group
                  </span>
                  {staff.blood_group ? (
                    <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-extrabold text-rose-800">
                      {staff.blood_group}
                    </span>
                  ) : (
                    <span className="text-right text-xs font-medium text-slate-500">
                      Not Recorded
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-4 py-3 text-sm">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Next of Kin
                  </span>
                  <span className="text-right font-semibold text-slate-900">
                    {staff.next_of_kin_name || "On file with HR"}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4 py-3 text-sm">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Emergency Contact
                  </span>
                  {staff.next_of_kin_phone ? (
                    <a
                      href={`tel:${staff.next_of_kin_phone}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1 text-xs font-bold text-white shadow-sm hover:bg-rose-700"
                    >
                      Call {staff.next_of_kin_phone}
                    </a>
                  ) : (
                    <a
                      href="tel:09031110001"
                      className="text-right text-xs font-bold text-rose-700 underline"
                    >
                      Call HQ · 09031110001
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* Verification Timestamp & HQ Contact Card */}
            <div className="mt-5 rounded-2xl border border-blue-100 bg-blue-50/50 p-4 text-center">
              <p className="text-xs font-bold text-slate-900">
                Found this ID card or need to confirm?
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Return to <strong>Tanjuriel Corporation Headquarters</strong>,{" "}
                <strong>No. 1A Kashim Ibrahim Street</strong>, or call{" "}
                <a href="tel:09031110001" className="font-bold text-blue-800 underline">
                  09031110001
                </a>
                .
              </p>
              <p className="mt-2 text-[11px] text-slate-500">
                Verified live via Tanjuriel IMS · {verifiedAt}
              </p>
            </div>
          </div>

          {/* Bottom Brand Band */}
          <div className="bg-[#1860b5] px-4 py-2.5 text-center">
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-white/95">
              Liberating The Nations
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
