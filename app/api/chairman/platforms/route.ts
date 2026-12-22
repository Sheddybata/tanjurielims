import { NextRequest, NextResponse } from "next/server";
import { isCaller, requireCaller } from "@/lib/ims/require-user";
import {
  fetchAllPlatformOverviews,
  getPlatformDefinition,
  type ExternalPlatformId
} from "@/lib/ims/external-platforms";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const caller = await requireCaller(request);
  if (!isCaller(caller)) {
    return NextResponse.json({ error: caller.error }, { status: caller.status });
  }
  if (caller.role !== "chairman") {
    return NextResponse.json(
      { error: "External platform oversight is restricted to the Board Chairman" },
      { status: 403 }
    );
  }

  const requestedPlatform = request.nextUrl.searchParams.get("platform")?.trim().toLowerCase();
  let filterId: ExternalPlatformId | undefined;
  if (requestedPlatform) {
    const def = getPlatformDefinition(requestedPlatform);
    if (!def) {
      return NextResponse.json({ error: "Unknown platform requested" }, { status: 400 });
    }
    filterId = def.id;
  }

  const platforms = await fetchAllPlatformOverviews(filterId);

  return NextResponse.json({
    checkedAt: new Date().toISOString(),
    platforms
  });
}
