import { NextRequest, NextResponse } from "next/server";
import { PERMISSIONS, requirePermission } from "@/lib/auth";
import {
  buildReminderForTarget,
  type CalendarReminderTarget,
  loadMissingCalendarEmployees,
  nextMonthTarget,
  postCalendarReminder,
  reminderWebhookUrl,
} from "@/lib/organization/calendarReminderService";

export const dynamic = "force-dynamic";

function resolveTargetMonth(searchParams: URLSearchParams): CalendarReminderTarget {
  const year = Number(searchParams.get("year"));
  const month = Number(searchParams.get("month"));
  if (Number.isInteger(year) && Number.isInteger(month) && month >= 1 && month <= 12) {
    const label = `${year}-${String(month).padStart(2, "0")}`;
    return { year, month, label, start: `${label}-01` };
  }
  return nextMonthTarget();
}

/** Dry-run preview of who has not filled next month's calendar yet. */
export async function GET(request: NextRequest) {
  const gate = await requirePermission(PERMISSIONS.organizationShiftReminderSend);
  if (gate instanceof NextResponse) return gate;

  try {
    const target = resolveTargetMonth(request.nextUrl.searchParams);
    const missing = await loadMissingCalendarEmployees(target.start);
    const message = buildReminderForTarget(target, missing);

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
  const gate = await requirePermission(PERMISSIONS.organizationShiftReminderSend);
  if (gate instanceof NextResponse) return gate;

  const webhookUrl = reminderWebhookUrl();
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
    const missing = await loadMissingCalendarEmployees(target.start);
    const message = buildReminderForTarget(target, missing);

    await postCalendarReminder(webhookUrl, message);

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
