import { NextRequest, NextResponse } from "next/server";
import { PERMISSIONS, requirePermission } from "@/lib/auth";
import { loadDailyAttendance, parseMonthParams } from "@/lib/organization/dailyAttendance";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const gate = await requirePermission(PERMISSIONS.organizationAttendanceRead);
  if (gate instanceof NextResponse) return gate;

  try {
    const { searchParams } = new URL(request.url);
    const employeeNo = searchParams.get("employeeNo")?.trim() || null;

    const period = parseMonthParams(searchParams);
    if ("error" in period) {
      return NextResponse.json({ success: false, error: period.error }, { status: 400 });
    }
    const { year, month, startDate } = period;

    const data = await loadDailyAttendance(startDate, employeeNo);

    return NextResponse.json(
      { success: true, year, month, data },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
          Pragma: "no-cache",
          Expires: "0",
        },
      },
    );
  } catch (error) {
    console.error("GET /api/organization/attendance/daily failed:", error);

    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to load daily attendance.",
      },
      { status: 500 },
    );
  }
}
