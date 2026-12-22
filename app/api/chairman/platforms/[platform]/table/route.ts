import { NextRequest, NextResponse } from "next/server";
import { isCaller, requireCaller } from "@/lib/ims/require-user";
import { fetchPlatformTableRows, getPlatformDefinition } from "@/lib/ims/external-platforms";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: { platform: string } }
) {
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

  const def = getPlatformDefinition(context.params.platform);
  if (!def) {
    return NextResponse.json({ error: "Unknown platform" }, { status: 400 });
  }

  const tableName = request.nextUrl.searchParams.get("table")?.trim() ?? "";
  if (!tableName) {
    return NextResponse.json({ error: "Missing table parameter" }, { status: 400 });
  }

  const limit = Number(request.nextUrl.searchParams.get("limit") ?? 25);
  const offset = Number(request.nextUrl.searchParams.get("offset") ?? 0);
  const search = request.nextUrl.searchParams.get("search") ?? "";

  try {
    const result = await fetchPlatformTableRows({
      platformId: def.id,
      tableName,
      limit,
      offset,
      search
    });
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load table records";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
