import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/client";
import { isCaller, requireCaller } from "@/lib/ims/require-user";
import {
  generateAnnualReportReference,
  generateViewPin,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENT_FILES,
  type AnnualReportRecord,
  type ItemProgressStatus,
  type ReportAttachment
} from "@/lib/ims/annual-report";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EXECUTIVE_VIEW_ROLES = new Set([
  "chairman",
  "managing_director",
  "director_of_administration",
  "human_resources",
  "executive_director"
]);

const DELETE_ROLES = new Set(["chairman", "managing_director", "director_of_administration"]);

const BUCKET = "annual-report-attachments";

function cleanString(value: unknown, maxLength?: number): string {
  if (typeof value !== "string") return "";
  const trimmed = value.replace(/\r\n/g, "\n").trim();
  return maxLength ? trimmed.slice(0, maxLength) : trimmed;
}

function cleanOptional(value: unknown, maxLength?: number): string | null {
  const cleaned = cleanString(value, maxLength);
  return cleaned.length > 0 ? cleaned : null;
}

function cleanProgressStatus(value: unknown): ItemProgressStatus {
  if (value === "Completed" || value === "Ongoing" || value === "Pending") return value;
  return "Ongoing";
}

function isMissingTableError(error: { code?: string; message?: string } | null | undefined) {
  if (!error) return false;
  const msg = String(error.message ?? "");
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    (msg.includes("annual_reports") && (msg.includes("does not exist") || msg.includes("schema cache")))
  );
}

async function attachSignedUrls(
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

async function resolveOptionalUserId(request: NextRequest): Promise<string | null> {
  const authHeader = request.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) return null;
  const caller = await requireCaller(request);
  return isCaller(caller) ? caller.userId : null;
}

export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get("content-type") || "";
    let body: Record<string, any> = {};
    const uploadedFiles: File[] = [];

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const rawPayload = formData.get("payload");
      if (typeof rawPayload !== "string") {
        return NextResponse.json({ error: "Missing report payload." }, { status: 400 });
      }
      body = JSON.parse(rawPayload);
      const rawFiles = formData.getAll("files");
      for (const entry of rawFiles) {
        if (entry instanceof File && entry.size > 0) {
          uploadedFiles.push(entry);
        }
      }
    } else {
      body = await request.json();
    }

    if (uploadedFiles.length > MAX_ATTACHMENT_FILES) {
      return NextResponse.json(
        { error: `You can attach up to ${MAX_ATTACHMENT_FILES} supporting files.` },
        { status: 400 }
      );
    }
    for (const file of uploadedFiles) {
      if (file.size > MAX_ATTACHMENT_BYTES) {
        return NextResponse.json(
          { error: `"${file.name}" exceeds the 10 MB per-file upload limit.` },
          { status: 400 }
        );
      }
    }

    const officerName = cleanString(body.officerName, 160);
    const designation = cleanString(body.designation, 160);
    const subsidiaryId = cleanOptional(body.subsidiaryId, 60);
    const departmentId = cleanOptional(body.departmentId, 60);
    let subsidiaryName = cleanOptional(body.subsidiaryName, 160);
    let departmentName = cleanOptional(body.departmentName, 160);
    const unitLabel = cleanOptional(body.unitLabel, 180);
    const location = cleanOptional(body.location, 160);
    const periodCovered = cleanString(body.periodCovered, 120) || "January 2026 – December 2026";
    const submissionDate = cleanString(body.submissionDate, 20) || new Date().toISOString().slice(0, 10);
    const submittedTo =
      cleanString(body.submittedTo, 180) || "Office of the Director of Administration";

    if (!officerName) {
      return NextResponse.json({ error: "Name of Officer is required." }, { status: 400 });
    }
    if (!designation) {
      return NextResponse.json({ error: "Designation is required." }, { status: 400 });
    }
    if (!subsidiaryId && !subsidiaryName) {
      return NextResponse.json(
        { error: "Please select the Directorate / Subsidiary." },
        { status: 400 }
      );
    }

    const executiveSummary = cleanString(body.executiveSummary);
    if (!executiveSummary) {
      return NextResponse.json(
        { error: "Section 1 (Executive Summary) is required." },
        { status: 400 }
      );
    }

    const keyActivities = Array.isArray(body.keyActivities)
      ? body.keyActivities
          .map((row: any) => ({
            activity: cleanString(row?.activity),
            expectedOutcome: cleanString(row?.expectedOutcome),
            status: cleanProgressStatus(row?.status),
            remarks: cleanString(row?.remarks)
          }))
          .filter((row: any) => row.activity || row.expectedOutcome || row.remarks)
      : [];

    if (keyActivities.length === 0) {
      return NextResponse.json(
        { error: "Section 2 requires at least one Key Activity / Assignment." },
        { status: 400 }
      );
    }

    const achievements = Array.isArray(body.achievements)
      ? body.achievements
          .map((row: any) => ({
            target: cleanString(row?.target),
            achievement: cleanString(row?.achievement),
            evidence: cleanString(row?.evidence),
            remarks: cleanString(row?.remarks)
          }))
          .filter((row: any) => row.target || row.achievement || row.evidence || row.remarks)
      : [];

    if (achievements.length === 0) {
      return NextResponse.json(
        { error: "Section 3 requires at least one Achievement / Performance entry." },
        { status: 400 }
      );
    }

    const hasSupervisedStaff = body.hasSupervisedStaff !== false;
    const staffPerformanceSummary = cleanOptional(body.staffPerformanceSummary);
    const staffIssues = cleanOptional(body.staffIssues);

    const operationsActivities = Array.isArray(body.operationsActivities)
      ? body.operationsActivities
          .map((row: any) => ({
            area: cleanString(row?.area, 180),
            activitiesProgress: cleanString(row?.activitiesProgress),
            outstandingIssues: cleanString(row?.outstandingIssues)
          }))
          .filter((row: any) => row.area)
      : [];

    const financialResources = Array.isArray(body.financialResources)
      ? body.financialResources
          .map((row: any) => ({
            description: cleanString(row?.description),
            amountQuantity: cleanString(row?.amountQuantity),
            remarks: cleanString(row?.remarks)
          }))
          .filter((row: any) => row.description || row.amountQuantity || row.remarks)
      : [];

    const financialNotes = cleanOptional(body.financialNotes);

    const challenges = Array.isArray(body.challenges)
      ? body.challenges
          .map((row: any) => ({
            challenge: cleanString(row?.challenge),
            effectOnOperations: cleanString(row?.effectOnOperations),
            actionTaken: cleanString(row?.actionTaken),
            supportRequired: cleanString(row?.supportRequired)
          }))
          .filter(
            (row: any) =>
              row.challenge || row.effectOnOperations || row.actionTaken || row.supportRequired
          )
      : [];

    const complianceDirectives = Array.isArray(body.complianceDirectives)
      ? body.complianceDirectives
          .map((row: any) => ({
            directive: cleanString(row?.directive),
            dateIssued: cleanString(row?.dateIssued, 40),
            actionTaken: cleanString(row?.actionTaken),
            status: cleanProgressStatus(row?.status),
            remarks: cleanString(row?.remarks)
          }))
          .filter((row: any) => row.directive || row.actionTaken || row.remarks)
      : [];

    const recommendations = Array.isArray(body.recommendations)
      ? body.recommendations
          .map((row: any) => ({
            gap: cleanString(row?.gap),
            recommendation: cleanString(row?.recommendation),
            expectedOutcome: cleanString(row?.expectedOutcome)
          }))
          .filter((row: any) => row.gap || row.recommendation || row.expectedOutcome)
      : [];

    const nextPeriodPlan = Array.isArray(body.nextPeriodPlan)
      ? body.nextPeriodPlan
          .map((row: any) => ({
            activity: cleanString(row?.activity),
            expectedResult: cleanString(row?.expectedResult),
            timeline: cleanString(row?.timeline, 120),
            responsiblePerson: cleanString(row?.responsiblePerson, 160)
          }))
          .filter(
            (row: any) =>
              row.activity || row.expectedResult || row.timeline || row.responsiblePerson
          )
      : [];

    const managementSupport = Array.isArray(body.managementSupport)
      ? body.managementSupport
          .map((row: any) => ({
            matter: cleanString(row?.matter),
            reason: cleanString(row?.reason),
            decisionRequired: cleanString(row?.decisionRequired)
          }))
          .filter((row: any) => row.matter || row.reason || row.decisionRequired)
      : [];

    const conclusion = cleanString(body.conclusion);
    if (!conclusion) {
      return NextResponse.json({ error: "Section 12 (Conclusion) is required." }, { status: 400 });
    }

    if (body.declarationConfirmed !== true) {
      return NextResponse.json(
        { error: "Please confirm the Declaration and Sign-Off before submitting." },
        { status: 400 }
      );
    }

    const declarantName = cleanString(body.declarantName, 160) || officerName;
    const declarantDesignation = cleanString(body.declarantDesignation, 160) || designation;
    const declarantDate = cleanString(body.declarantDate, 20) || submissionDate;

    const admin = getSupabaseAdmin();
    const submittedByUserId = await resolveOptionalUserId(request);

    // Resolve canonical subsidiary & department names if IDs supplied
    if (subsidiaryId && !subsidiaryName) {
      const { data: subRow } = await admin
        .from("subsidiaries")
        .select("name")
        .eq("id", subsidiaryId)
        .maybeSingle();
      if (subRow?.name) subsidiaryName = subRow.name;
    }
    if (departmentId && !departmentName) {
      const { data: deptRow } = await admin
        .from("departments")
        .select("name")
        .eq("id", departmentId)
        .maybeSingle();
      if (deptRow?.name) departmentName = deptRow.name;
    }

    const reportYear = 2026;
    const referenceCode = generateAnnualReportReference(reportYear);
    const viewPin = generateViewPin();

    // Upload optional Section 6 supporting attachments
    const attachments: ReportAttachment[] = [];
    for (const file of uploadedFiles) {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const storagePath = `${referenceCode}/${Date.now()}-${safeName}`;
      const bytes = Buffer.from(await file.arrayBuffer());
      const { error: uploadError } = await admin.storage.from(BUCKET).upload(storagePath, bytes, {
        contentType: file.type || "application/octet-stream",
        upsert: false
      });
      if (uploadError) {
        return NextResponse.json(
          {
            error: uploadError.message.includes("Bucket not found")
              ? "The storage bucket annual-report-attachments is not created yet. Run supabase/migrations/202612090002_annual_reports.sql in Supabase SQL Editor."
              : `Could not upload "${file.name}": ${uploadError.message}`
          },
          { status: 400 }
        );
      }
      attachments.push({
        name: file.name,
        path: storagePath,
        size: file.size,
        contentType: file.type || "application/octet-stream",
        uploadedAt: new Date().toISOString()
      });
    }

    const insertRow = {
      reference_code: referenceCode,
      view_pin: viewPin,
      report_year: reportYear,
      reporting_period: "Annual",
      period_covered: periodCovered,
      status: "submitted",
      submitted_by_user_id: submittedByUserId,
      staff_id: cleanOptional(body.staffId, 60),
      is_unlisted_officer: Boolean(body.isUnlistedOfficer),
      officer_name: officerName,
      designation,
      subsidiary_id: subsidiaryId,
      department_id: departmentId,
      subsidiary_name: subsidiaryName,
      department_name: departmentName,
      unit_label: unitLabel,
      location,
      submission_date: submissionDate,
      submitted_to: submittedTo,
      executive_summary: executiveSummary,
      key_activities: keyActivities,
      achievements,
      has_supervised_staff: hasSupervisedStaff,
      staff_performance_summary: staffPerformanceSummary,
      staff_issues: staffIssues,
      operations_activities: operationsActivities,
      financial_resources: financialResources,
      financial_notes: financialNotes,
      attachments,
      challenges,
      compliance_directives: complianceDirectives,
      recommendations,
      next_period_plan: nextPeriodPlan,
      management_support: managementSupport,
      conclusion,
      declaration_confirmed: true,
      declarant_name: declarantName,
      declarant_designation: declarantDesignation,
      declarant_date: declarantDate
    };

    const { data, error } = await admin
      .from("annual_reports")
      .insert(insertRow)
      .select("*")
      .single();

    if (error) {
      if (isMissingTableError(error)) {
        return NextResponse.json(
          {
            error:
              "The annual_reports table is not in the database yet. Ask Administration to run supabase/migrations/202612090002_annual_reports.sql in Supabase SQL Editor."
          },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const hydrated: AnnualReportRecord = {
      ...(data as AnnualReportRecord),
      attachments: await attachSignedUrls(admin, (data as AnnualReportRecord).attachments)
    };

    return NextResponse.json(
      {
        report: hydrated,
        referenceCode,
        viewPin
      },
      { status: 201 }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not submit annual report." },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  const caller = await requireCaller(request);
  if (!isCaller(caller)) {
    return NextResponse.json({ error: caller.error }, { status: caller.status });
  }

  try {
    const admin = getSupabaseAdmin();
    const isExecutiveViewer = EXECUTIVE_VIEW_ROLES.has(caller.role);

    let query = admin
      .from("annual_reports")
      .select("*")
      .order("created_at", { ascending: false });

    if (caller.role === "executive_director" && caller.subsidiaryId) {
      query = query.or(
        `subsidiary_id.eq.${caller.subsidiaryId},submitted_by_user_id.eq.${caller.userId}`
      );
    } else if (!isExecutiveViewer) {
      query = query.eq("submitted_by_user_id", caller.userId);
    }

    const { data, error } = await query;

    if (error) {
      if (isMissingTableError(error)) {
        return NextResponse.json({
          reports: [],
          canReview: isExecutiveViewer,
          isExecutiveViewer,
          migrationNeeded: true
        });
      }
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const hydrated = await Promise.all(
      ((data ?? []) as AnnualReportRecord[]).map(async (row) => {
        // Hide view_pin from non-owner listings so PINs stay private to submitter
        const safeRow: AnnualReportRecord = {
          ...row,
          view_pin: row.submitted_by_user_id === caller.userId ? row.view_pin : undefined,
          attachments: await attachSignedUrls(admin, row.attachments)
        };
        return safeRow;
      })
    );

    return NextResponse.json({
      reports: hydrated,
      canReview: isExecutiveViewer,
      isExecutiveViewer,
      canDelete: DELETE_ROLES.has(caller.role)
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not load annual reports." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const caller = await requireCaller(request);
  if (!isCaller(caller)) {
    return NextResponse.json({ error: caller.error }, { status: caller.status });
  }
  if (!EXECUTIVE_VIEW_ROLES.has(caller.role)) {
    return NextResponse.json(
      { error: "Only Administration or Executive Leadership can review annual reports." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const id = cleanString(body.id, 60);
    if (!id) return NextResponse.json({ error: "Report id is required." }, { status: 400 });

    const admin = getSupabaseAdmin();
    const { data: existing, error: fetchError } = await admin
      .from("annual_reports")
      .select("id, subsidiary_id")
      .eq("id", id)
      .maybeSingle();

    if (fetchError || !existing) {
      return NextResponse.json({ error: "Annual report not found." }, { status: 404 });
    }

    if (
      caller.role === "executive_director" &&
      caller.subsidiaryId &&
      existing.subsidiary_id !== caller.subsidiaryId
    ) {
      return NextResponse.json(
        { error: "You can only review annual reports within your subsidiary." },
        { status: 403 }
      );
    }

    const status =
      body.status === "submitted" || body.status === "reviewed" || body.status === "archived"
        ? body.status
        : "reviewed";

    const review = body.adminReview ?? {};
    const adminReview = {
      reviewedByName: cleanString(review.reviewedByName, 160),
      observations: cleanString(review.observations),
      actionRequired: cleanString(review.actionRequired),
      reviewDate: cleanString(review.reviewDate, 20) || new Date().toISOString().slice(0, 10)
    };

    const { data, error } = await admin
      .from("annual_reports")
      .update({
        status,
        admin_review: adminReview,
        reviewed_by: caller.userId,
        reviewed_at: new Date().toISOString()
      })
      .eq("id", id)
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    const hydrated: AnnualReportRecord = {
      ...(data as AnnualReportRecord),
      view_pin: undefined,
      attachments: await attachSignedUrls(admin, (data as AnnualReportRecord).attachments)
    };

    return NextResponse.json({ report: hydrated });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not save review." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const caller = await requireCaller(request);
  if (!isCaller(caller)) {
    return NextResponse.json({ error: caller.error }, { status: caller.status });
  }
  if (!DELETE_ROLES.has(caller.role)) {
    return NextResponse.json(
      { error: "Only Chairman, Managing Director, or Director of Administration can delete annual reports." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const id = cleanString(body.id, 60);
    if (!id) return NextResponse.json({ error: "Report id is required." }, { status: 400 });

    const admin = getSupabaseAdmin();
    const { data: existing } = await admin
      .from("annual_reports")
      .select("attachments")
      .eq("id", id)
      .maybeSingle();

    const paths = Array.isArray(existing?.attachments)
      ? existing.attachments.map((f: any) => f?.path).filter(Boolean)
      : [];
    if (paths.length > 0) {
      await admin.storage.from(BUCKET).remove(paths);
    }

    const { error } = await admin.from("annual_reports").delete().eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    return NextResponse.json({ deleted: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not delete annual report." },
      { status: 500 }
    );
  }
}
