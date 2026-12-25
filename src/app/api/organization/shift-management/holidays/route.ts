import { NextRequest, NextResponse } from "next/server";
import { PERMISSIONS, requireAnyPermission, requirePermission } from "@/lib/auth";
import { execute, query } from "@/lib/db";
import { isValidHolidayDate } from "@/lib/organization/publicHolidays";

export const dynamic = "force-dynamic";

type HolidayDbRow = {
  id: number;
  holiday_date: string;
  name_en: string | null;
  name_cn: string | null;
  updated_by: number | null;
};

/**
 * GET ?year=2027&month=1 (month optional: whole year when omitted).
 * Readable by shift viewers and attendance viewers (Daily Attendance uses it).
 */
export async function GET(request: NextRequest) {
  const gate = await requireAnyPermission([
    PERMISSIONS.organizationShiftRead,
    PERMISSIONS.organizationShiftCalendarSelf,
    PERMISSIONS.organizationAttendanceRead,
  ]);
  if (gate instanceof NextResponse) return gate;

  const year = Number(request.nextUrl.searchParams.get("year"));
  const month = Number(request.nextUrl.searchParams.get("month"));

  try {
    const params: (string | number)[] = [];
    let where = "";
    if (Number.isInteger(year) && year > 0) {
      if (Number.isInteger(month) && month >= 1 && month <= 12) {
        const label = `${year}-${String(month).padStart(2, "0")}`;
        where = "WHERE holiday_date >= ? AND holiday_date < DATE_ADD(?, INTERVAL 1 MONTH)";
        params.push(`${label}-01`, `${label}-01`);
      } else {
        where = "WHERE YEAR(holiday_date) = ?";
        params.push(year);
      }
    }

    const rows = await query<HolidayDbRow[]>(
      `
        SELECT id, holiday_date, name_en, name_cn, updated_by
        FROM public_holidays
        ${where}
        ORDER BY holiday_date ASC
      `,
      params,
    );

    return NextResponse.json(
      { success: true, data: rows },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("GET /api/organization/shift-management/holidays failed:", error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Failed to load holidays." },
      { status: 500 },
    );
  }
}

/** POST { date, nameEn, nameCn? } — add or rename a holiday (one row per date). */
export async function POST(request: NextRequest) {
  const gate = await requirePermission(PERMISSIONS.organizationShiftHolidayManage);
  if (gate instanceof NextResponse) return gate;

  try {
    const body = (await request.json()) as {
      date?: unknown;
      previousDate?: unknown;
      nameEn?: unknown;
      nameCn?: unknown;
    };
    const date = String(body.date ?? "").trim();
    const previousDate = String(body.previousDate ?? "").trim();
    const nameEn = String(body.nameEn ?? "").trim();
    const nameCn = String(body.nameCn ?? "").trim() || null;

    if (!isValidHolidayDate(date)) {
      return NextResponse.json(
        { success: false, error: "date must be a valid YYYY-MM-DD." },
        { status: 400 },
      );
    }
    if (previousDate && !isValidHolidayDate(previousDate)) {
      return NextResponse.json(
        { success: false, error: "previousDate must be a valid YYYY-MM-DD." },
        { status: 400 },
      );
    }
    if (!nameEn) {
      return NextResponse.json(
        { success: false, error: "nameEn is required." },
        { status: 400 },
      );
    }

    if (previousDate && previousDate !== date) {
      await execute("DELETE FROM public_holidays WHERE holiday_date = ?", [previousDate]);
    }

    await execute(
      `
        INSERT INTO public_holidays (holiday_date, name_en, name_cn, updated_by)
        VALUES (?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          name_en = VALUES(name_en),
          name_cn = VALUES(name_cn),
          updated_by = VALUES(updated_by),
          updated_at = CURRENT_TIMESTAMP
      `,
      [date, nameEn, nameCn, gate.account?.id ?? null],
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("POST /api/organization/shift-management/holidays failed:", error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Failed to save holiday." },
      { status: 500 },
    );
  }
}

/** DELETE ?date=YYYY-MM-DD */
export async function DELETE(request: NextRequest) {
  const gate = await requirePermission(PERMISSIONS.organizationShiftHolidayManage);
  if (gate instanceof NextResponse) return gate;

  const date = String(request.nextUrl.searchParams.get("date") ?? "").trim();
  if (!isValidHolidayDate(date)) {
    return NextResponse.json(
      { success: false, error: "date must be a valid YYYY-MM-DD." },
      { status: 400 },
    );
  }

  try {
    await execute("DELETE FROM public_holidays WHERE holiday_date = ?", [date]);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/organization/shift-management/holidays failed:", error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Failed to delete holiday." },
      { status: 500 },
    );
  }
}
