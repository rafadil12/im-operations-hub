import { NextRequest, NextResponse } from "next/server";
import { PERMISSIONS, requirePermission } from "@/lib/auth";
import { query, withTransaction } from "@/lib/db";
import { offDayEvent, recordOrganization } from "@/lib/logs-center/organizationRemark";
import { suppressLogsCenter } from "@/lib/logs-center/record";
import {
  guardCalendarChange,
  ownCalendarOnlyResponse,
  resolveCalendarOwner,
} from "@/lib/organization/calendarGuard";

export const dynamic = "force-dynamic";

type EmployeeResolveInput = {
  employeeOrganizationId?: number;
  employeeNo?: string;
};

async function resolveEmployeeOrganizationId(
  input: EmployeeResolveInput,
): Promise<number | null> {
  if (
    input.employeeOrganizationId !== undefined &&
    Number.isInteger(input.employeeOrganizationId)
  ) {
    const rows = await query<{ id: number }[]>(
      `
        SELECT id
        FROM employee_organization
        WHERE id = ?
        LIMIT 1
      `,
      [input.employeeOrganizationId],
    );

    return rows.length > 0 ? rows[0].id : null;
  }

  const employeeNo = input.employeeNo?.trim();

  if (!employeeNo) {
    return null;
  }

  const rows = await query<{ id: number }[]>(
    `
      SELECT eo.id
      FROM employee_organization eo
      INNER JOIN users u
        ON u.id = eo.user_id
      WHERE u.employee_no = ?
      LIMIT 1
    `,
    [employeeNo],
  );

  return rows.length > 0 ? rows[0].id : null;
}

/** Resolves the signed-in employee's organization row for calendar writes. */
async function resolveOwnCalendar(
  sessionEmployeeNo: string | null | undefined,
  body: EmployeeResolveInput,
): Promise<{ employeeNo: string; employeeOrganizationId: number } | NextResponse> {
  const employeeNo = resolveCalendarOwner(sessionEmployeeNo, body.employeeNo);
  if (!employeeNo) return ownCalendarOnlyResponse();

  const employeeOrganizationId = await resolveEmployeeOrganizationId({ employeeNo });
  if (
    body.employeeOrganizationId !== undefined &&
    Number(body.employeeOrganizationId) !== Number(employeeOrganizationId)
  ) {
    return ownCalendarOnlyResponse();
  }
  if (!employeeOrganizationId) {
    return NextResponse.json(
      { success: false, error: "Employee could not be resolved." },
      { status: 404 },
    );
  }
  return { employeeNo, employeeOrganizationId };
}

/* =========================================================
   GET
   /api/organization/shift-management/off-days

   Examples:
   GET /api/.../off-days
   GET /api/.../off-days?employeeNo=62000779
   GET /api/.../off-days?employeeOrganizationId=12
========================================================= */

export async function GET(request: NextRequest) {
  const gate = await requirePermission(PERMISSIONS.organizationShiftRead);
  if (gate instanceof NextResponse) return gate;

  try {
    const { searchParams } = new URL(request.url);

    const employeeNo =
      searchParams.get("employeeNo")?.trim() || undefined;

    const employeeOrganizationIdParam =
      searchParams.get("employeeOrganizationId");

    const employeeOrganizationId =
      employeeOrganizationIdParam &&
      Number.isInteger(Number(employeeOrganizationIdParam))
        ? Number(employeeOrganizationIdParam)
        : undefined;

    if (employeeNo || employeeOrganizationId !== undefined) {
      const resolvedId = await resolveEmployeeOrganizationId({
        employeeOrganizationId,
        employeeNo,
      });

      if (!resolvedId) {
        return NextResponse.json({
          success: true,
          data: [],
        });
      }

      const rows = await query(
        `
          SELECT
            pod.id,
            pod.employee_organization_id,
            u.employee_no,
            u.name_en,
            u.name_cn,
            pod.off_date,
            pod.shift_code,
            pod.is_fixed,
            pod.created_by,
            pod.fixed_at,
            pod.created_at,
            pod.updated_at
          FROM personal_off_days pod
          INNER JOIN employee_organization eo
            ON eo.id = pod.employee_organization_id
          INNER JOIN users u
            ON u.id = eo.user_id
          WHERE pod.employee_organization_id = ?
          ORDER BY pod.off_date ASC
        `,
        [resolvedId],
      );

      return NextResponse.json({
        success: true,
        data: rows,
      });
    }

    const rows = await query(
      `
        SELECT
          pod.id,
          pod.employee_organization_id,
          u.employee_no,
          u.name_en,
          u.name_cn,
          pod.off_date,
          pod.shift_code,
          pod.is_fixed,
          pod.created_by,
          pod.fixed_at,
          pod.created_at,
          pod.updated_at
        FROM personal_off_days pod
        INNER JOIN employee_organization eo
          ON eo.id = pod.employee_organization_id
        INNER JOIN users u
          ON u.id = eo.user_id
        ORDER BY
          pod.off_date ASC,
          u.employee_no ASC
      `,
    );

    return NextResponse.json({
      success: true,
      data: rows,
    });
  } catch (error) {
    console.error(
      "GET /api/organization/shift-management/off-days failed:",
      error,
    );

    return NextResponse.json(
      {
        success: false,
        error: "Failed to load personal OFF days.",
      },
      { status: 500 },
    );
  }
}

/* =========================================================
   POST
   Save / Fix OFF days

   Body:
   {
     employeeNo: "62000779",
     dates: ["2026-08-28", "2026-08-30"],
     fixed: true
   }
========================================================= */

const ALLOWED_CALENDAR_CODES = new Set(["OFF", "1", "4"]);

export async function POST(request: NextRequest) {
  const gate = await requirePermission(PERMISSIONS.organizationShiftCalendarSelf);
  if (gate instanceof NextResponse) return gate;

  try {
    const body = (await request.json()) as {
      employeeOrganizationId?: number;
      employeeNo?: string;
      dates?: string[];
      shiftCode?: string;
      fixed?: boolean;
    };

    const shiftCode = String(body.shiftCode ?? "OFF").trim().toUpperCase();
    if (!ALLOWED_CALENDAR_CODES.has(shiftCode)) {
      return NextResponse.json(
        { success: false, error: "shiftCode must be OFF, 1, or 4." },
        { status: 400 },
      );
    }

    const own = await resolveOwnCalendar(gate.account?.employeeId, body);
    if (own instanceof NextResponse) return own;
    const { employeeNo, employeeOrganizationId } = own;

    if (!Array.isArray(body.dates) || body.dates.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: "dates must be a non-empty array.",
        },
        { status: 400 },
      );
    }

    const isFixed = body.fixed !== false;

    const blocked = await guardCalendarChange(
      employeeNo,
      body.dates,
      shiftCode as "OFF" | "1" | "4",
    );
    if (blocked) return blocked;

    await suppressLogsCenter(() => withTransaction(async (connection) => {
      for (const date of body.dates!) {
        await connection.query(
          `
            INSERT INTO personal_off_days (
              employee_organization_id,
              off_date,
              shift_code,
              is_fixed,
              created_by,
              fixed_at
            )
            VALUES (?, ?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE
              shift_code = VALUES(shift_code),
              is_fixed = VALUES(is_fixed),
              created_by = VALUES(created_by),
              fixed_at = VALUES(fixed_at),
              updated_at = CURRENT_TIMESTAMP
          `,
          [
            employeeOrganizationId,
            date,
            shiftCode,
            isFixed ? 1 : 0,
            null,
            isFixed ? new Date() : null,
          ],
        );
      }
    }));

    // A saved choice must show on the schedule immediately when that month
    // already has generated rows. Otherwise Table and Calendar disagree until
    // the next Generate Schedule.
    if (shiftCode === "OFF" || shiftCode === "1" || shiftCode === "4") {
      for (const date of body.dates) {
        await query(
          `
            UPDATE shift_schedules
            SET
              schedule_type = ?,
              shift_code = ?,
              rotation_rule_id = NULL,
              updated_at = CURRENT_TIMESTAMP
            WHERE employee_no = ?
              AND schedule_date = ?
          `,
          [shiftCode, shiftCode === "OFF" ? null : shiftCode, employeeNo, date],
        );
      }
    }

    const rows = await query(
      `
        SELECT
          pod.id,
          pod.employee_organization_id,
          u.employee_no,
          u.name_en,
          u.name_cn,
          pod.off_date,
          pod.shift_code,
          pod.is_fixed,
          pod.created_by,
          pod.fixed_at,
          pod.created_at,
          pod.updated_at
        FROM personal_off_days pod
        INNER JOIN employee_organization eo
          ON eo.id = pod.employee_organization_id
        INNER JOIN users u
          ON u.id = eo.user_id
        WHERE pod.employee_organization_id = ?
        ORDER BY pod.off_date ASC
      `,
      [employeeOrganizationId],
    );

    const savedPerson = (
      rows as {
        employee_no?: string;
        name_en?: string | null;
        name_cn?: string | null;
      }[]
    )[0];
    await recordOrganization(
      offDayEvent({
        action: "create",
        employeeNo,
        nameEn: savedPerson?.name_en,
        nameCn: savedPerson?.name_cn,
        dates: body.dates ?? [],
      }),
    );

    return NextResponse.json({
      success: true,
      data: rows,
    });
  } catch (error) {
    console.error(
      "POST /api/organization/shift-management/off-days failed:",
      error,
    );

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Failed to save personal OFF days.",
      },
      { status: 500 },
    );
  }
}

/* =========================================================
   DELETE
   Menghapus OFF manual pada bulan mendatang, termasuk yang fixed (Clear month).
========================================================= */

export async function DELETE(request: NextRequest) {
  const gate = await requirePermission(PERMISSIONS.organizationShiftCalendarSelf);
  if (gate instanceof NextResponse) return gate;

  try {
    const body = (await request.json()) as {
      employeeOrganizationId?: number;
      employeeNo?: string;
      dates?: string[];
      date?: string;
    };

    const own = await resolveOwnCalendar(gate.account?.employeeId, body);
    if (own instanceof NextResponse) return own;
    const { employeeNo, employeeOrganizationId } = own;

    const dates = body.dates ?? (body.date ? [body.date] : []);

    if (!Array.isArray(dates) || dates.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: "date or dates is required.",
        },
        { status: 400 },
      );
    }

    const blocked = await guardCalendarChange(employeeNo, dates, null);
    if (blocked) return blocked;

    const people = await query<
      {
        employee_no: string;
        name_en: string | null;
        name_cn: string | null;
      }[]
    >(
      `
        SELECT
          u.employee_no,
          u.name_en,
          u.name_cn
        FROM employee_organization eo
        INNER JOIN users u
          ON u.id = eo.user_id
        WHERE eo.id = ?
        LIMIT 1
      `,
      [employeeOrganizationId],
    );

    for (const date of dates) {
      await query(
        `
          DELETE FROM personal_off_days
          WHERE employee_organization_id = ?
            AND off_date = ?
        `,
        [employeeOrganizationId, date],
      );
    }

    await recordOrganization(
      offDayEvent({
        action: "delete",
        employeeNo,
        nameEn: people[0]?.name_en,
        nameCn: people[0]?.name_cn,
        dates,
      }),
    );

    return NextResponse.json({
      success: true,
    });
  } catch (error) {
    console.error(
      "DELETE /api/organization/shift-management/off-days failed:",
      error,
    );

    return NextResponse.json(
      {
        success: false,
        error: "Failed to delete personal OFF days.",
      },
      { status: 500 },
    );
  }
}