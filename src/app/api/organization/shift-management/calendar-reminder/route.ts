import { NextRequest, NextResponse } from "next/server";
import { PERMISSIONS, requirePermission } from "@/lib/auth";
import { query } from "@/lib/db";
import { buildCalendarReminderMessage } from "@/lib/organization/calendarReminder";

export const dynamic = "force-dynamic";

type MissingRow = {
  employee_no: string;
  name_en: string | null;
  name_cn: string | null;
};

function defaultNextMonth(): { year: number; month: number; label: string; start: string } {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const year = next.getFullYear();
  const month = next.getMonth() + 1;
  const label = `${year}-${String(month).padStart(2, "0")}`;
  return { year, month, label, start: `${label}-01` };
}

function resolveTargetMonth(searchParams: URLSearchParams) {
  const year = Number(searchParams.get("year"));
  const month = Number(searchParams.get("month"));
  if (Number.isInteger(year) && Number.isInteger(month) && month >= 1 && month <= 12) {
    const label = `${year}-${String(month).padStart(2, "0")}`;
    return { year, month, label, start: `${label}-01` };
  }
  return defaultNextMonth();
}

async function loadMissingEmployees(monthStart: string): Promise<MissingRow[]> {
  return query<MissingRow[]>(
    `
      SELECT u.employee_no, u.name_en, u.name_cn
      FROM employee_organization eo
      INNER JOIN users u ON u.id = eo.user_id
      WHERE eo.employment_status = 'Active'
        AND eo.include_in_schedule = 1
        AND NOT EXISTS (
          SELECT 1
          FROM personal_off_days pod
          WHERE pod.employee_organization_id = eo.id
            AND pod.off_date >= ?
            AND pod.off_date < DATE_ADD(?, INTERVAL 1 MONTH)
        )
      ORDER BY u.name_en ASC, u.employee_no ASC
    `,
    [monthStart, monthStart],
  );
}

/** Dry-run preview of who has not filled next month's calendar yet. */
export async function GET(request: NextRequest) {
  const gate = await requirePermission(PERMISSIONS.organizationShiftRead);
  if (gate instanceof NextResponse) return gate;

  try {
    const target = resolveTargetMonth(request.nextUrl.searchParams);
    const missing = await loadMissingEmployees(target.start);
    const names = missing.map(
      (row) => row.name_en || row.name_cn || row.employee_no,
    );
    const message = buildCalendarReminderMessage(target.label, names);

    return NextResponse.json(
      {
        success: true,
        targetMonth: target.label,
        missingCount: missing.length,
        missingEmployees: missing,
        message,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to preview calendar reminder:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to preview calendar reminder.",
      },
      { status: 500 },
    );
  }
}

/** Manual trigger to send the reminder to the configured WeCom webhook. */
export async function POST(request: NextRequest) {
  const gate = await requirePermission(PERMISSIONS.organizationShiftScheduleEditCurrent);
  if (gate instanceof NextResponse) return gate;

  const webhookUrl =
    process.env.ATTENDANCE_WECOM_WEBHOOK_URL || process.env.WECOM_WEBHOOK_URL;
  if (!webhookUrl) {
    return NextResponse.json(
      {
        success: false,
        error: "ATTENDANCE_WECOM_WEBHOOK_URL (or WECOM_WEBHOOK_URL) is not configured.",
      },
      { status: 400 },
    );
  }

  try {
    const target = resolveTargetMonth(request.nextUrl.searchParams);
    const missing = await loadMissingEmployees(target.start);
    const names = missing.map(
      (row) => row.name_en || row.name_cn || row.employee_no,
    );
    const message = buildCalendarReminderMessage(target.label, names);

    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        msgtype: "markdown",
        markdown: { content: message },
      }),
    });

    if (!response.ok) {
      return NextResponse.json(
        { success: false, error: `WeCom webhook returned HTTP ${response.status}` },
        { status: 502 },
      );
    }

    return NextResponse.json({
      success: true,
      targetMonth: target.label,
      missingCount: missing.length,
      message,
    });
  } catch (error) {
    console.error("Failed to send calendar reminder:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to send calendar reminder.",
      },
      { status: 500 },
    );
  }
}
