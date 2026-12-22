"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { StaffIdCardData } from "@/app/components/staff-id-card";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import {
  downloadStaffIdCardA4Pdf,
  downloadStaffIdCardCr80Pdf
} from "@/lib/ims/staff-id-card-export";
import {
  ID_CARD_HEIGHT,
  ID_CARD_WIDTH,
  renderStaffIdCardBackCanvas,
  renderStaffIdCardFrontCanvas
} from "@/lib/ims/staff-id-card-render";

type PreviewStaff = StaffIdCardData & {
  id: string;
  status: string;
  hasPhoto: boolean;
};

type ExcludedStaff = { staffNumber: string; fullName: string; status: string };

type RenderedCard = {
  staff: PreviewStaff;
  front: string;
};

const GM_CARD: PreviewStaff = {
  id: "sample",
  fullName: "Shedrack Bata",
  jobTitle: "General Manager",
  staffNumber: "TAN/EMP/HDO/2026/003",
  subsidiaryName: "Tanjuriel Corporation",
  departmentName: "Head Office",
  photoUrl: "/gm-photo.jpg",
  validUntil: "December 2027",
  status: "general manager",
  hasPhoto: true
};

async function authHeaders(): Promise<Record<string, string>> {
  try {
    const { data } = await getSupabaseBrowser().auth.getSession();
    const token = data.session?.access_token;
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

async function preparePhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const maxSide = 1600;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not read the photo"))), "image/jpeg", 0.92);
  });
}

function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function loadPhotoAsDataUrl(url: string, headers: Record<string, string>) {
  const response = await fetch(url, { headers });
  if (!response.ok) return null;
  const blob = await response.blob();
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export default function AllStaffIdCardPreviewPage() {
  const [cards, setCards] = useState<RenderedCard[]>([]);
  const [excluded, setExcluded] = useState<ExcludedStaff[]>([]);
  const [backPreview, setBackPreview] = useState<string | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [department, setDepartment] = useState("all");
  const [includeGm, setIncludeGm] = useState(true);
  const [guides, setGuides] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [selected, setSelected] = useState<RenderedCard | null>(null);
  const [newPhoto, setNewPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [newPhotoCard, setNewPhotoCard] = useState<string | null>(null);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadMessage, setUploadMessage] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  function openCard(card: RenderedCard) {
    setSelected(card);
    setNewPhoto(null);
    setNewPhotoCard(null);
    setUploadMessage(null);
    setUploadError(null);
  }

  async function choosePhoto(file: File | undefined) {
    if (!file || !selected) return;
    setUploadError(null);
    setUploadMessage(null);
    if (!file.type.startsWith("image/")) {
      setUploadError("Choose a JPG, PNG, or WebP image.");
      return;
    }
    try {
      const blob = await preparePhoto(file);
      const url = await blobToDataUrl(blob);
      setNewPhoto({ blob, url });
      const preview = await renderStaffIdCardFrontCanvas({ ...selected.staff, photoUrl: url });
      setNewPhotoCard(preview.toDataURL("image/jpeg", 0.9));
    } catch {
      setUploadError("This image could not be opened. Try a JPG or PNG file.");
    }
  }

  async function savePhoto() {
    if (!selected || !newPhoto || !newPhotoCard) return;
    setUploadBusy(true);
    setUploadError(null);
    try {
      const headers = await authHeaders();
      const body = new FormData();
      body.set("photo", newPhoto.blob, "portrait.jpg");
      const response = await fetch(`/api/id-cards/photo/${selected.staff.id}`, {
        method: "POST",
        headers,
        body
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "The photo could not be replaced");

      const updatedStaff = { ...selected.staff, photoUrl: newPhoto.url, hasPhoto: true };
      const updatedCard = { staff: updatedStaff, front: newPhotoCard };
      setCards((current) => current.map((card) => (card.staff.id === selected.staff.id ? updatedCard : card)));
      setSelected(updatedCard);
      setNewPhoto(null);
      setNewPhotoCard(null);
      setUploadMessage(`The photo for ${selected.staff.fullName} has been replaced.`);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "The photo could not be replaced");
    } finally {
      setUploadBusy(false);
    }
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const headers = await authHeaders();
        const response = await fetch("/api/id-cards/staff", { headers });
        const json = await response.json();
        if (!response.ok) throw new Error(json.error || "Could not load staff");

        const list: PreviewStaff[] = [...(includeGm ? [GM_CARD] : []), ...json.staff];
        if (active) {
          setTotal(list.length);
          setExcluded(json.excluded || []);
        }

        if (document.fonts?.ready) await document.fonts.ready;
        const back = await renderStaffIdCardBackCanvas(list[0] || GM_CARD);
        if (active) setBackPreview(back.toDataURL("image/png"));

        const rendered: RenderedCard[] = [];
        let cursor = 0;
        const worker = async () => {
          while (cursor < list.length) {
            const index = cursor++;
            const staff = { ...list[index] };
            if (staff.photoUrl?.startsWith("/api/")) {
              staff.photoUrl = await loadPhotoAsDataUrl(staff.photoUrl, headers).catch(() => null);
              if (!staff.photoUrl) staff.hasPhoto = false;
            }
            const canvas = await renderStaffIdCardFrontCanvas(staff);
            rendered[index] = { staff, front: canvas.toDataURL("image/jpeg", 0.86) };
            if (active && rendered.filter(Boolean).length % 6 === 0) {
              setCards(rendered.filter(Boolean));
            }
          }
        };
        await Promise.all(Array.from({ length: 4 }, worker));
        if (active) setCards(rendered.filter(Boolean));
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Could not load staff ID cards");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [includeGm]);

  const departments = useMemo(
    () => Array.from(new Set(cards.map((c) => c.staff.departmentName))).sort(),
    [cards]
  );

  const visible = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return cards.filter((c) => {
      if (department !== "all" && c.staff.departmentName !== department) return false;
      if (!q) return true;
      return [c.staff.fullName, c.staff.staffNumber, c.staff.jobTitle, c.staff.departmentName]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [cards, filter, department]);

  const missingPhotos = cards.filter((c) => !c.staff.hasPhoto);

  async function exportPdf(kind: "a4" | "cr80") {
    setBusy(kind);
    try {
      const list = visible.map((c) => c.staff);
      if (kind === "a4") {
        await downloadStaffIdCardA4Pdf(list, `Tanjuriel-All-Staff-ID-Cards-A4-${list.length}.pdf`);
      } else {
        await downloadStaffIdCardCr80Pdf(list, `Tanjuriel-All-Staff-ID-Cards-CR80-${list.length}.pdf`);
      }
    } finally {
      setBusy(null);
    }
  }

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-[1500px] space-y-5">
        <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-800">
            Tanjuriel Corporation · Mass Production
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950">
            Print Preview — All Staff ID Cards
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Every front card is drawn by the same 300 DPI renderer used for the print PDFs, so this
            preview matches what will be printed. Click any card to inspect it at full size or replace its photo.
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-4 text-sm">
            <span className="rounded-full bg-blue-50 px-3 py-1 font-semibold text-blue-800">
              {cards.length} / {total || "…"} cards rendered
            </span>
            <span
              className={`rounded-full px-3 py-1 font-semibold ${
                missingPhotos.length ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-800"
              }`}
            >
              {missingPhotos.length} without photo
            </span>
            {excluded.length > 0 && (
              <span className="rounded-full bg-slate-100 px-3 py-1 font-semibold text-slate-600">
                {excluded.length} former staff excluded
              </span>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Search name, staff ID, job title"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm sm:w-72"
            />
            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="all">All units / departments</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={includeGm}
                onChange={(e) => setIncludeGm(e.target.checked)}
              />
              Include General Manager (Shedrack Bata)
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={guides} onChange={(e) => setGuides(e.target.checked)} />
              Show photo alignment guides
            </label>
          </div>

          <div className="mt-4 flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={loading || busy !== null || visible.length === 0}
              onClick={() => exportPdf("cr80")}
              className="rounded-xl bg-blue-800 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-900 disabled:opacity-60"
            >
              {busy === "cr80" ? "Building PDF…" : `Download CR80 PDF (${visible.length} staff)`}
            </button>
            <button
              type="button"
              disabled={loading || busy !== null || visible.length === 0}
              onClick={() => exportPdf("a4")}
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-slate-800 disabled:opacity-60"
            >
              {busy === "a4" ? "Building A4 PDF…" : `Download A4 Print Sheets (${visible.length} staff)`}
            </button>
          </div>
        </header>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>
        )}

        {(missingPhotos.length > 0 || excluded.length > 0) && !loading && (
          <div className="grid gap-3 md:grid-cols-2">
            {missingPhotos.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                <p className="font-bold">No photo on file</p>
                <ul className="mt-1 list-disc pl-5">
                  {missingPhotos.map((c) => (
                    <li key={c.staff.id}>
                      {c.staff.fullName} · {c.staff.staffNumber} · {c.staff.jobTitle}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {excluded.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
                <p className="font-bold">Excluded former staff</p>
                <ul className="mt-1 list-disc pl-5">
                  {excluded.map((s) => (
                    <li key={s.staffNumber}>
                      {s.fullName} · {s.staffNumber} · {s.status}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        <div className="grid gap-5 lg:grid-cols-[1fr_260px]">
          <section className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
            {visible.map((card) => (
              <button
                key={card.staff.id}
                type="button"
                onClick={() => openCard(card)}
                className="group flex flex-col items-center gap-1.5 rounded-2xl border border-slate-200 bg-white p-2.5 text-left shadow-sm transition hover:border-blue-400 hover:shadow-md"
              >
                <div className="relative w-full">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={card.front}
                    alt={`${card.staff.fullName} ID card front`}
                    className="w-full rounded-lg"
                  />
                  {guides && (
                    <svg
                      viewBox={`0 0 ${ID_CARD_WIDTH} ${ID_CARD_HEIGHT}`}
                      className="pointer-events-none absolute inset-0 h-full w-full"
                      aria-hidden="true"
                    >
                      <line x1={ID_CARD_WIDTH / 2} y1={0} x2={ID_CARD_WIDTH / 2} y2={ID_CARD_HEIGHT} stroke="#ef4444" strokeWidth={3} strokeDasharray="12 10" />
                      <rect x={(ID_CARD_WIDTH - 248) / 2} y={162} width={248} height={276} fill="none" stroke="#ef4444" strokeWidth={3} />
                    </svg>
                  )}
                </div>
                <span className="w-full truncate text-center text-xs font-semibold text-slate-800">
                  {card.staff.fullName}
                </span>
                <span className="w-full truncate text-center font-mono text-[10px] text-slate-500">
                  {card.staff.staffNumber}
                </span>
                {!card.staff.hasPhoto && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                    No photo
                  </span>
                )}
              </button>
            ))}
          </section>

          <aside className="space-y-3 lg:sticky lg:top-6 lg:self-start">
            <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
              <p className="mb-2 text-center text-xs font-bold uppercase tracking-wider text-slate-600">
                Back (same for every card)
              </p>
              {backPreview && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={backPreview} alt="ID card back" className="w-full rounded-lg" />
              )}
            </div>
          </aside>
        </div>

        {loading && (
          <p className="text-center text-sm text-slate-500">Rendering staff ID cards…</p>
        )}
      </div>

      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4"
          onClick={() => !uploadBusy && setSelected(null)}
        >
          <div
            className="flex max-h-full w-full max-w-4xl flex-col overflow-auto rounded-2xl bg-white p-4 sm:p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs font-semibold text-blue-800">{selected.staff.staffNumber}</p>
                <h2 className="text-lg font-bold text-slate-950">{selected.staff.fullName}</h2>
                <p className="text-sm text-slate-500">{selected.staff.jobTitle}</p>
              </div>
              <button
                type="button"
                disabled={uploadBusy}
                onClick={() => setSelected(null)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700"
              >
                Close
              </button>
            </div>

            <div className="mt-4 grid items-start gap-5 md:grid-cols-2">
              <div>
                <p className="mb-2 text-center text-xs font-bold uppercase tracking-wider text-slate-500">
                  {newPhotoCard ? "Current card" : "Card preview"}
                </p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={selected.front}
                  alt={`${selected.staff.fullName} ID card front`}
                  className="mx-auto h-auto max-h-[68vh] rounded-xl shadow"
                />
              </div>

              <div className="space-y-3">
                {selected.staff.id === "sample" ? (
                  <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                    The General Manager does not have a record in the staff list yet, so this photo cannot be
                    replaced here.
                  </p>
                ) : (
                  <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-4">
                    <p className="text-sm font-bold text-slate-900">Replace photo</p>
                    <p className="mt-1 text-xs text-slate-600">
                      Choose a clear, front-facing portrait. You will see the new card before anything is saved.
                      The replacement is used on the ID card, the staff record, and the QR verification page.
                    </p>
                    <label className="mt-3 inline-flex cursor-pointer items-center rounded-lg bg-blue-800 px-4 py-2 text-xs font-bold text-white hover:bg-blue-900">
                      {newPhoto ? "Choose a different photo" : "Choose new photo"}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        disabled={uploadBusy}
                        onChange={(e) => {
                          choosePhoto(e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  </div>
                )}

                {newPhotoCard && (
                  <div>
                    <p className="mb-2 text-center text-xs font-bold uppercase tracking-wider text-emerald-700">
                      New card preview
                    </p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={newPhotoCard}
                      alt={`New ID card preview for ${selected.staff.fullName}`}
                      className="mx-auto h-auto max-h-[52vh] rounded-xl shadow ring-2 ring-emerald-400"
                    />
                    <div className="mt-3 flex justify-center gap-2">
                      <button
                        type="button"
                        disabled={uploadBusy}
                        onClick={savePhoto}
                        className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                      >
                        {uploadBusy ? "Saving…" : "Save new photo"}
                      </button>
                      <button
                        type="button"
                        disabled={uploadBusy}
                        onClick={() => {
                          setNewPhoto(null);
                          setNewPhotoCard(null);
                        }}
                        className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {uploadMessage && (
                  <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                    {uploadMessage}
                  </p>
                )}
                {uploadError && (
                  <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{uploadError}</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
