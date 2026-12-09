import { NextRequest, NextResponse } from "next/server";
import { isCaller, requireCaller } from "@/lib/ims/require-user";
import { getSupabaseAdmin } from "@/lib/supabase/client";
import {
  CORE_PERFORMANCE_AREAS,
  MANAGEMENT_CORE_AREAS,
  computeAverageRating,
  generateAppraisalReference,
  type AdminReviewData,
  type AppraisalType,
  type CoreRatingsMap,
  type RatingCode
} from "@/lib/ims/appraisal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const READER_ROLES = new Set([
  "chairman",
  "managing_director",
  "executive_director",
  "general_manager",
  "director_of_administration",
  "human_resources"
]);

const REVIEWER_ROLES = new Set(["director_of_administration", "human_resources"]);
const VALID_RATINGS = new Set<RatingCode>(["5", "4", "3", "2", "1", "NO"]);
const VALID_MGMT_OVERALL = new Set<RatingCode>(["5", "4", "3", "2", "1"]);
const VALID_EMPLOYMENT = new Set(["permanent", "contract", "temporary", "casual", "intern_nysc", "other"]);
const VALID_POSITION_CATEGORIES = new Set(["general_manager", "manager", "administrator", "principal", "other"]);
const VALID_CLARITY = new Set(["yes", "partly", "no"]);

function cleanText(value: unknown, maxLen = 4000): string | null {
  const text = String(value ?? "").trim();
  if (!text) return null;
  return text.slice(0, maxLen);
}

function cleanDate(value: unknown): string | null {
  const text = String(value ?? "").trim();
  if (!text) return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null;
}

function isMissingTableError(message: string) {
  return (
    message.includes("staff_appraisals") &&
    (message.includes("does not exist") || message.includes("schema cache") || message.includes("Could not find"))
  );
}

function isMissingManagementColumnError(message: string) {
  return (
    (message.includes("appraisal_type") ||
      message.includes("position_category") ||
      message.includes("management_summary")) &&
    (message.includes("does not exist") || message.includes("schema cache") || message.includes("Could not find"))
  );
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const admin = getSupabaseAdmin();

    const appraisalType: AppraisalType =
      String(body.appraisalType ?? "staff").trim() === "management" ? "management" : "staff";
    const isManagement = appraisalType === "management";

    const employeeName = cleanText(body.employeeName, 160);
    const positionCategoryRaw = String(body.positionCategory ?? "").trim();
    const positionCategory = VALID_POSITION_CATEGORIES.has(positionCategoryRaw) ? positionCategoryRaw : null;
    const jobTitle = cleanText(body.jobTitle, 160);
    const supervisorName = cleanText(body.supervisorName, 160);
    const overallRating = String(body.overallRating ?? "").trim() as RatingCode;

    if (!employeeName) {
      return NextResponse.json(
        { error: isManagement ? "Appraisee full name is required." : "Employee full name is required." },
        { status: 400 }
      );
    }
    if (isManagement && !positionCategory) {
      return NextResponse.json({ error: "Position category is required." }, { status: 400 });
    }
    if (!jobTitle) {
      return NextResponse.json({ error: "Job title / position is required." }, { status: 400 });
    }
    if (!supervisorName) {
      return NextResponse.json(
        {
          error: isManagement
            ? "Director of Administration / Appraiser name is required."
            : "Immediate supervisor / appraiser name is required."
        },
        { status: 400 }
      );
    }
    if (isManagement ? !VALID_MGMT_OVERALL.has(overallRating) : !VALID_RATINGS.has(overallRating)) {
      return NextResponse.json({ error: "Please select an overall performance rating." }, { status: 400 });
    }

    const employmentTypeRaw = String(body.employmentType ?? "permanent").trim();
    const employmentType = VALID_EMPLOYMENT.has(employmentTypeRaw) ? employmentTypeRaw : "permanent";
    const reviewYear = Number.isInteger(Number(body.reviewYear)) ? Number(body.reviewYear) : 2026;
    const meetingDate = cleanDate(body.meetingDate) ?? new Date().toISOString().slice(0, 10);

    // Resolve subsidiary & department names cleanly
    const subsidiaryId = cleanText(body.subsidiaryId, 64);
    const departmentId = cleanText(body.departmentId, 64);
    let subsidiaryName = cleanText(body.subsidiaryName, 160);
    let departmentName = cleanText(body.departmentName, 160);

    if (departmentId) {
      const { data: dept } = await admin
        .from("departments")
        .select("id, name, subsidiary_id, subsidiaries(id, name)")
        .eq("id", departmentId)
        .maybeSingle();
      if (dept) {
        departmentName = dept.name;
        const sub = Array.isArray((dept as any).subsidiaries)
          ? (dept as any).subsidiaries[0]
          : (dept as any).subsidiaries;
        if (sub?.name) subsidiaryName = sub.name;
      }
    } else if (subsidiaryId && !subsidiaryName) {
      const { data: sub } = await admin
        .from("subsidiaries")
        .select("id, name")
        .eq("id", subsidiaryId)
        .maybeSingle();
      if (sub?.name) subsidiaryName = sub.name;
    }

    // Validate staffId if provided
    let staffId = cleanText(body.staffId, 64);
    let isUnlistedStaff = Boolean(body.isUnlistedStaff) || !staffId;
    if (staffId) {
      const { data: staffRow } = await admin.from("staff").select("id").eq("id", staffId).maybeSingle();
      if (!staffRow) {
        staffId = null;
        isUnlistedStaff = true;
      } else {
        isUnlistedStaff = false;
      }
    }

    // Sanitize core performance ratings (14 for staff, 10 for management)
    const activeAreas = isManagement ? MANAGEMENT_CORE_AREAS : CORE_PERFORMANCE_AREAS;
    const rawCore = body.coreRatings && typeof body.coreRatings === "object" ? body.coreRatings : {};
    const coreRatings: CoreRatingsMap = {};
    let ratedCount = 0;
    for (const area of activeAreas) {
      const entry = rawCore[area.key];
      if (!entry || typeof entry !== "object") continue;
      const rating = String(entry.rating ?? "").trim() as RatingCode;
      if (!VALID_RATINGS.has(rating)) continue;
      ratedCount += 1;
      const comment = cleanText(entry.comment, 1000);
      coreRatings[area.key] = comment ? { rating, comment } : { rating };
    }

    if (ratedCount === 0) {
      return NextResponse.json(
        {
          error: isManagement
            ? "Please rate the core management performance areas in Section 3 before submitting."
            : "Please rate at least one performance area in Section D before submitting."
        },
        { status: 400 }
      );
    }

    const averageRating = computeAverageRating(coreRatings, activeAreas);

    const overallReason = cleanText(body.overallReason, 2000);
    if (!overallReason) {
      return NextResponse.json(
        {
          error: isManagement
            ? "Administration's overall comment is required in Section 6."
            : "Key reason for overall rating is required in Section I."
        },
        { status: 400 }
      );
    }

    // Sanitize 2027 development plan / commitments (up to 3)
    const developmentPlan = Array.isArray(body.developmentPlan)
      ? body.developmentPlan
          .slice(0, 3)
          .map((item: any) => ({
            objective: cleanText(item?.objective, 500) ?? "",
            action: cleanText(item?.action, 500) ?? "",
            responsible: cleanText(item?.responsible, 160) ?? "",
            dueDate: cleanText(item?.dueDate, 80) ?? "",
            verification: cleanText(item?.verification, 500) ?? ""
          }))
          .filter((item: any) => item.objective || item.action || item.responsible || item.dueDate || item.verification)
      : [];

    let objectives: any[] = [];
    let achievements = {
      significant: "",
      unitContribution: "",
      initiative: "",
      positiveFeedback: ""
    };
    let gaps = {
      belowExpectations: "",
      challenges: "",
      supportRequired: "",
      referralMatters: ""
    };
    let strengthsDevelopment = {
      strengths: "",
      skillsToStrengthen: "",
      developmentAction: ""
    };
    let managementSummary: Record<string, string> = {};

    if (isManagement) {
      managementSummary = {
        keyAchievements: cleanText(body.managementSummary?.keyAchievements, 2000) ?? "",
        majorChallenges: cleanText(body.managementSummary?.majorChallenges, 2000) ?? "",
        areasForImprovement: cleanText(body.managementSummary?.areasForImprovement, 2000) ?? "",
        strengthsDemonstrated: cleanText(body.managementSummary?.strengthsDemonstrated, 2000) ?? "",
        leadershipGaps: cleanText(body.managementSummary?.leadershipGaps, 2000) ?? ""
      };
      if (
        !managementSummary.keyAchievements ||
        !managementSummary.majorChallenges ||
        !managementSummary.areasForImprovement ||
        !managementSummary.strengthsDemonstrated ||
        !managementSummary.leadershipGaps
      ) {
        return NextResponse.json(
          { error: "Please complete all 5 fields in Section 4 (Performance Summary)." },
          { status: 400 }
        );
      }
    } else {
      // Staff appraisal strict validation (DOA requirements)
      objectives = Array.isArray(body.objectives)
        ? body.objectives
            .slice(0, 5)
            .map((item: any) => ({
              objective: cleanText(item?.objective, 500) ?? "",
              expected: cleanText(item?.expected, 500) ?? "",
              actual: cleanText(item?.actual, 500) ?? "",
              rating: VALID_RATINGS.has(String(item?.rating ?? "").trim() as RatingCode)
                ? (String(item.rating).trim() as RatingCode)
                : ""
            }))
            .filter((item: any) => item.objective || item.expected || item.actual)
        : [];

      if (objectives.length === 0 || !objectives[0].objective) {
        return NextResponse.json(
          { error: "Please enter at least one role-specific objective in Section E." },
          { status: 400 }
        );
      }
      const unratedObjectiveIndex = objectives.findIndex((item: any) => !item.rating);
      if (unratedObjectiveIndex !== -1) {
        return NextResponse.json(
          { error: `Please select a rating for Objective ${unratedObjectiveIndex + 1} in Section E.` },
          { status: 400 }
        );
      }

      achievements = {
        significant: cleanText(body.achievements?.significant, 2000) ?? "",
        unitContribution: cleanText(body.achievements?.unitContribution, 2000) ?? "",
        initiative: cleanText(body.achievements?.initiative, 2000) ?? "",
        positiveFeedback: cleanText(body.achievements?.positiveFeedback, 2000) ?? ""
      };
      if (!achievements.significant || !achievements.unitContribution || !achievements.initiative) {
        return NextResponse.json(
          { error: "Please complete all required fields in Section F (Achievements and Contributions)." },
          { status: 400 }
        );
      }

      gaps = {
        belowExpectations: cleanText(body.gaps?.belowExpectations, 2000) ?? "",
        challenges: cleanText(body.gaps?.challenges, 2000) ?? "",
        supportRequired: cleanText(body.gaps?.supportRequired, 2000) ?? "",
        referralMatters: cleanText(body.gaps?.referralMatters, 2000) ?? ""
      };
      if (!gaps.belowExpectations || !gaps.challenges || !gaps.supportRequired) {
        return NextResponse.json(
          { error: "Please complete all required fields in Section G (Performance Gaps and Challenges)." },
          { status: 400 }
        );
      }

      strengthsDevelopment = {
        strengths: cleanText(body.strengthsDevelopment?.strengths, 2000) ?? "",
        skillsToStrengthen: cleanText(body.strengthsDevelopment?.skillsToStrengthen, 2000) ?? "",
        developmentAction: cleanText(body.strengthsDevelopment?.developmentAction, 2000) ?? ""
      };
      if (
        !strengthsDevelopment.strengths ||
        !strengthsDevelopment.skillsToStrengthen ||
        !strengthsDevelopment.developmentAction
      ) {
        return NextResponse.json(
          { error: "Please complete all required fields in Section H (Strengths and Development Needs)." },
          { status: 400 }
        );
      }
    }

    const dutiesClearRaw = String(body.dutiesClear ?? "").trim();
    const resourcesRaw = String(body.resourcesAdequate ?? "").trim();
    const referenceCode = generateAppraisalReference(reviewYear, appraisalType);

    const record: Record<string, unknown> = {
      reference_code: referenceCode,
      appraisal_type: appraisalType,
      position_category: positionCategory,
      management_summary: managementSummary,
      review_year: reviewYear,
      status: "submitted",
      staff_id: staffId,
      is_unlisted_staff: isUnlistedStaff,
      employee_name: employeeName,
      employee_number: cleanText(body.employeeNumber, 80),
      job_title: jobTitle,
      subsidiary_id: subsidiaryId,
      department_id: departmentId,
      subsidiary_name: subsidiaryName,
      department_name: departmentName,
      work_location: cleanText(body.workLocation, 160),
      employment_type: employmentType,
      employment_type_other: employmentType === "other" ? cleanText(body.employmentTypeOther, 120) : null,
      commencement_date: cleanDate(body.commencementDate),
      supervisor_name: supervisorName,
      supervisor_position: cleanText(body.supervisorPosition, 160),
      review_period:
        cleanText(body.reviewPeriod, 160) ??
        (isManagement ? "2026 / Full year" : "1 January – 31 December 2026"),
      meeting_date: meetingDate,
      role_purpose: cleanText(body.rolePurpose, 1500),
      key_duties: cleanText(body.keyDuties, 2000),
      reports_to: cleanText(body.reportsTo, 160),
      work_expectations: cleanText(body.workExpectations, 2000),
      duties_clear: VALID_CLARITY.has(dutiesClearRaw) ? dutiesClearRaw : null,
      duties_clear_note: cleanText(body.dutiesClearNote, 1000),
      resources_adequate: VALID_CLARITY.has(resourcesRaw) ? resourcesRaw : null,
      resources_adequate_note: cleanText(body.resourcesAdequateNote, 1000),
      core_ratings: coreRatings,
      average_rating: averageRating,
      objectives,
      achievements,
      gaps,
      strengths_development: strengthsDevelopment,
      overall_rating: overallRating,
      overall_reason: overallReason,
      most_important_contribution: cleanText(body.mostImportantContribution, 1500),
      most_important_improvement: cleanText(body.mostImportantImprovement, 1500),
      recommended_actions: Array.isArray(body.recommendedActions)
        ? body.recommendedActions.map((x: unknown) => String(x).trim()).filter(Boolean).slice(0, 10)
        : [],
      recommended_action_other: cleanText(body.recommendedActionOther, 300),
      development_plan: developmentPlan,
      employee_self: {
        achievement: cleanText(body.employeeSelf?.achievement, 2000) ?? "",
        challenges: cleanText(body.employeeSelf?.challenges, 2000) ?? "",
        supportNeeded: cleanText(body.employeeSelf?.supportNeeded, 2000) ?? "",
        priorities2027: cleanText(body.employeeSelf?.priorities2027, 2000) ?? ""
      },
      appraiser_recommendations: Array.isArray(body.appraiserRecommendations)
        ? body.appraiserRecommendations.map((x: unknown) => String(x).trim()).filter(Boolean).slice(0, 10)
        : [],
      appraiser_recommendation_other: cleanText(body.appraiserRecommendationOther, 300),
      employee_disagreement: cleanText(body.employeeDisagreement, 2000),
      employee_ack_name: cleanText(body.employeeAckName, 160),
      employee_ack_date: cleanDate(body.employeeAckDate),
      supervisor_ack_name: cleanText(body.supervisorAckName, 160) ?? supervisorName,
      supervisor_ack_date: cleanDate(body.supervisorAckDate) ?? meetingDate,
      head_of_unit_name: cleanText(body.headOfUnitName, 160),
      head_of_unit_date: cleanDate(body.headOfUnitDate),
      discussion_confirmed: Boolean(body.discussionConfirmed)
    };

    const { data, error } = await admin
      .from("staff_appraisals")
      .insert(record)
      .select("*")
      .single();

    if (error) {
      if (isMissingTableError(error.message)) {
        return NextResponse.json(
          {
            error:
              "The staff_appraisals table is not in the database yet. Ask Administration to run supabase/migrations/202612080001_staff_appraisals.sql in Supabase."
          },
          { status: 503 }
        );
      }
      if (isMissingManagementColumnError(error.message)) {
        return NextResponse.json(
          {
            error:
              "Run supabase/migrations/202612090001_management_appraisals.sql in Supabase SQL Editor to enable Management & Administrator Appraisals."
          },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({
      appraisal: data,
      reference_code: data.reference_code,
      message: isManagement
        ? "Thank you. The 2026 Management & Administrator Appraisal has been submitted securely to the Office of Administration."
        : "Thank you. Your 2026 Staff Performance Appraisal has been submitted securely to the Office of Administration."
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not submit appraisal" },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  const caller = await requireCaller(request);
  if (!isCaller(caller)) return NextResponse.json({ error: caller.error }, { status: caller.status });
  if (!READER_ROLES.has(caller.role)) {
    return NextResponse.json({ error: "Not allowed to view staff appraisals" }, { status: 403 });
  }

  try {
    const admin = getSupabaseAdmin();
    let scopedSubsidiaryId: string | null = null;
    if (caller.role === "executive_director") {
      scopedSubsidiaryId = caller.subsidiaryId;
      if (!scopedSubsidiaryId && caller.departmentId) {
        const { data: dept } = await admin
          .from("departments")
          .select("subsidiary_id")
          .eq("id", caller.departmentId)
          .maybeSingle();
        scopedSubsidiaryId = (dept?.subsidiary_id as string | null) ?? null;
      }
    }

    const status = request.nextUrl.searchParams.get("status");
    const yearParam = request.nextUrl.searchParams.get("year");
    const typeParam = request.nextUrl.searchParams.get("type");

    let query = admin
      .from("staff_appraisals")
      .select("*")
      .order("created_at", { ascending: false });

    if (scopedSubsidiaryId) query = query.eq("subsidiary_id", scopedSubsidiaryId);
    if (status && status !== "all") query = query.eq("status", status);
    if (yearParam && /^\d{4}$/.test(yearParam)) query = query.eq("review_year", Number(yearParam));

    const { data, error } = await query;
    if (error) {
      if (isMissingTableError(error.message)) {
        return NextResponse.json({
          appraisals: [],
          canReview: REVIEWER_ROLES.has(caller.role),
          needsMigration: true
        });
      }
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    let rows = (data ?? []).map((row: any) => ({
      ...row,
      appraisal_type: row.appraisal_type ?? "staff"
    }));

    // General Managers only view staff appraisals, not Management & Administrator appraisals
    if (caller.role === "general_manager") {
      rows = rows.filter((row: any) => row.appraisal_type === "staff");
    }

    if (typeParam === "staff" || typeParam === "management") {
      rows = rows.filter((row: any) => row.appraisal_type === typeParam);
    }

    return NextResponse.json({
      appraisals: rows,
      canReview: REVIEWER_ROLES.has(caller.role),
      canSeeManagement: caller.role !== "general_manager",
      needsMigration: false
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not load appraisals" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const caller = await requireCaller(request);
  if (!isCaller(caller)) return NextResponse.json({ error: caller.error }, { status: caller.status });
  if (!REVIEWER_ROLES.has(caller.role)) {
    return NextResponse.json(
      { error: "Only Human Resources or the Director of Administration can complete Administration Review." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const appraisalId = cleanText(body.appraisalId, 64);
    if (!appraisalId) return NextResponse.json({ error: "appraisalId is required" }, { status: 400 });

    const admin = getSupabaseAdmin();
    const updates: Record<string, unknown> = {};

    if (body.status && ["submitted", "admin_reviewed", "archived"].includes(String(body.status))) {
      updates.status = String(body.status);
    }

    if (body.adminReview && typeof body.adminReview === "object") {
      const incoming = body.adminReview as AdminReviewData;
      const yn = (v: unknown) => (v === "yes" || v === "no" ? v : "");
      updates.admin_review = {
        allSectionsComplete: yn(incoming.allSectionsComplete),
        roleChecked: yn(incoming.roleChecked),
        evidenceProvided: yn(incoming.evidenceProvided),
        employeeCommentsRecorded: yn(incoming.employeeCommentsRecorded),
        developmentActionsIdentified: yn(incoming.developmentActionsIdentified),
        furtherAction: cleanText(incoming.furtherAction, 1500) ?? "",
        dateReceived: cleanDate(incoming.dateReceived) ?? new Date().toISOString().slice(0, 10),
        reviewerName: cleanText(incoming.reviewerName, 160) ?? "",
        notes: cleanText(incoming.notes, 2000) ?? ""
      };
      updates.reviewed_by = caller.userId;
      updates.reviewed_at = new Date().toISOString();
      if (!updates.status) updates.status = "admin_reviewed";
    }

    if ("staffId" in body) {
      const nextStaffId = cleanText(body.staffId, 64);
      if (nextStaffId) {
        const { data: staffRow } = await admin
          .from("staff")
          .select("id, staff_number")
          .eq("id", nextStaffId)
          .maybeSingle();
        if (!staffRow) return NextResponse.json({ error: "Selected staff record not found" }, { status: 404 });
        updates.staff_id = staffRow.id;
        updates.is_unlisted_staff = false;
        if (staffRow.staff_number) updates.employee_number = staffRow.staff_number;
      } else {
        updates.staff_id = null;
        updates.is_unlisted_staff = true;
      }
    }

    const { data, error } = await admin
      .from("staff_appraisals")
      .update(updates)
      .eq("id", appraisalId)
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ appraisal: data });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not update appraisal" },
      { status: 500 }
    );
  }
}
