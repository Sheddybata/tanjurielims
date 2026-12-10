import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/client";
import type { AnnualReportRecord, ReportAttachment } from "@/lib/ims/annual-report";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BUCKET = "annual-report-attachments";

async function hydrateAttachments(
  admin: ReturnType<typeof getSupabaseAdmin>,
  attachments: ReportAttachment[] | null | undefined
): Promise<ReportAttachment[]> {
  if (!Array.isArray(attachments) || attachments.length === 0) return [];
  return Promise.all(
    attachments.map(async (item) => {
      if (!item?.path) return item;
      const { data } = await admin.storage.from(BUCKET).createSignedUrl(item.path, 60 * 30);
      return { ...item, signedUrl: data?.signedUrl ?? null };
    })
  );
}

/**
 * Private submitter lookup: requires BOTH exact Reference Code and 4-digit View PIN.
 * Supports either single lookup { referenceCode, viewPin } or batch refresh { entries: [...] }
 * for the submitter's "My Entries" drawer on /annual-report.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const admin = getSupabaseAdmin();

    // Batch refresh for saved local entries
    if (Array.isArray(body.entries)) {
      const pairs = body.entries
        .slice(0, 20)
        .map((item: any) => ({
          ref: String(item?.referenceCode ?? "").trim().toUpperCase(),
          pin: String(item?.viewPin ?? "").trim()
        }))
        .filter((item: { ref: string; pin: string }) => item.ref && item.pin);

      if (pairs.length === 0) {
        return NextResponse.json({ reports: [] });
      }

      const refs = Array.from(new Set(pairs.map((p: { ref: string }) => p.ref)));
      const { data, error } = await admin
        .from("annual_reports")
        .select("*")
        .in("reference_code", refs)
        .order("created_at", { ascending: false });

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }

      const pinMap = new Map(pairs.map((p: { ref: string; pin: string }) => [p.ref, p.pin]));
      const verified = ((data ?? []) as AnnualReportRecord[]).filter(
        (row) => pinMap.get(row.reference_code.toUpperCase()) === String(row.view_pin ?? "")
      );

      const hydrated = await Promise.all(
        verified.map(async (row) => ({
          ...row,
          attachments: await hydrateAttachments(admin, row.attachments)
        }))
      );

      return NextResponse.json({ reports: hydrated });
    }

    // Single lookup
    const referenceCode = String(body.referenceCode ?? "").trim().toUpperCase();
    const viewPin = String(body.viewPin ?? "").trim();

    if (!referenceCode || !viewPin) {
      return NextResponse.json(
        { error: "Enter both your Reference Code (e.g. TAN-ANN-2026-...) and 4-digit View PIN." },
        { status: 400 }
      );
    }

    const { data, error } = await admin
      .from("annual_reports")
      .select("*")
      .ilike("reference_code", referenceCode)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    if (!data || String((data as AnnualReportRecord).view_pin ?? "") !== viewPin) {
      return NextResponse.json(
        { error: "No matching report found for that Reference Code and View PIN." },
        { status: 404 }
      );
    }

    const hydrated: AnnualReportRecord = {
      ...(data as AnnualReportRecord),
      attachments: await hydrateAttachments(admin, (data as AnnualReportRecord).attachments)
    };

    return NextResponse.json({ report: hydrated });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not look up report." },
      { status: 500 }
    );
  }
}
