import { NextResponse } from "next/server";
import { PERMISSIONS, requireAnyPermission } from "@/lib/auth";
import { jsonError } from "@/lib/report/apiHelpers";
import { loadReportAreas } from "@/lib/report/lineStore";

export const runtime = "nodejs";

export async function GET() {
  const gate = await requireAnyPermission([
    PERMISSIONS.reportOverviewView,
    PERMISSIONS.reportLineRead,
  ]);
  if (gate instanceof NextResponse) return gate;

  try {
    const areas = await loadReportAreas();
    return NextResponse.json({ success: true, data: areas });
  } catch (error) {
    console.error("GET /api/report/areas ERROR:", error);
    return jsonError("Failed to load report areas.", 500);
  }
}
