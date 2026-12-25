import { NextRequest, NextResponse } from "next/server";
import { PERMISSIONS, requirePermission } from "@/lib/auth";
import { withTransaction } from "@/lib/db";

const ALLOWED_TYPES = new Set(["D", "N", "1", "4", "OFF"]);

type EditChange = {
  employeeNo: string;
  date: string;
  scheduleType: "D" | "N" | "1" | "4" | "OFF" | null;
};

function getTodayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export async function POST(request: NextRequest) {
  const gate = await requirePermission(
    PERMISSIONS.organizationShiftScheduleEditCurrent,
  );
  if (gate instanceof NextResponse) return gate;

  try {
    const body = (await request.json()) as { changes?: unknown };
    if (!Array.isArray(body.changes) || body.changes.length === 0) {
      return NextResponse.json(
        { success: false, error: "changes must be a non-empty array." },
        { status: 400 },
      );
    }

    const todayIso = getTodayIsoLocal();
    const currentMonthPrefix = todayIso.slice(0, 7);

    const validated: EditChange[] = [];
    for (const raw of body.changes) {
      const item = raw as Record<string, unknown>;
      const employeeNo = String(item.employeeNo ?? "").trim();
      const date = String(item.date ?? "").trim();
      const rawType = item.scheduleType;
      const scheduleType =
        rawType === null || rawType === ""
          ? null
          : String(rawType).trim().toUpperCase();

      if (!employeeNo) {
        return NextResponse.json(
          { success: false, error: "employeeNo is required on every change." },
          { status: 400 },
        );
      }

      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return NextResponse.json(
          { success: false, error: `Invalid date format: ${date}` },
          { status: 400 },
        );
      }

      if (date.slice(0, 7) !== currentMonthPrefix || date <= todayIso) {
        return NextResponse.json(
          {
            success: false,
            error: `Date ${date} is locked. Only dates from tomorrow until the end of the current month can be edited.`,
          },
          { status: 400 },
        );
      }

      if (scheduleType !== null && !ALLOWED_TYPES.has(scheduleType)) {
        return NextResponse.json(
          {
            success: false,
            error: `Invalid scheduleType: ${String(rawType)}. Allowed: D, N, 1, 4, OFF, or null.`,
          },
          { status: 400 },
        );
      }

      validated.push({
        employeeNo,
        date,
        scheduleType: scheduleType as EditChange["scheduleType"],
      });
    }

    await withTransaction(async (connection) => {
      for (const change of validated) {
        if (change.scheduleType === null) {
          await connection.query(
            `
              DELETE FROM shift_schedules
              WHERE employee_no = ?
                AND schedule_date = ?
                AND rotation_rule_id IS NULL
            `,
            [change.employeeNo, change.date],
          );
          continue;
        }

        const shiftCode =
          change.scheduleType === "D"
            ? "D/S"
            : change.scheduleType === "N"
              ? "N/S"
              : null;

        await connection.query(
          `
            INSERT INTO shift_schedules (
              employee_no,
              schedule_date,
              shift_code,
              schedule_type,
              rotation_rule_id
            )
            VALUES (?, ?, ?, ?, NULL)
            ON DUPLICATE KEY UPDATE
              shift_code = VALUES(shift_code),
              schedule_type = VALUES(schedule_type),
              rotation_rule_id = NULL,
              updated_at = CURRENT_TIMESTAMP
          `,
          [change.employeeNo, change.date, shiftCode, change.scheduleType],
        );
      }
    });

    return NextResponse.json({
      success: true,
      updated: validated.length,
    });
  } catch (error) {
    console.error(
      "POST /api/organization/shift-management/edit-current failed:",
      error,
    );
    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Failed to save current-month schedule changes.",
      },
      { status: 500 },
    );
  }
}
