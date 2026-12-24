import { NextRequest, NextResponse } from "next/server";
import { PERMISSIONS, requirePermission } from "@/lib/auth";
import { execute, query } from "@/lib/db";
import { recordOrganization, shiftAssignEvent } from "@/lib/logs-center/organizationRemark";
import { suppressLogsCenter } from "@/lib/logs-center/record";

export const dynamic = "force-dynamic";

type ShiftCode = "D/S" | "N/S";

type AssignmentRow = {
  id: number;
  employee_organization_id: number;
  employee_no: string;
  name_en: string | null;
  name_cn: string | null;
  shift_code: ShiftCode;
  is_excluded: number;
};

async function resolveEmployeeOrganizationId(
  employeeNo: string,
): Promise<number | null> {
  const rows = await query<
    Array<{
      id: number;
    }>
  >(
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

export async function GET() {
  const gate = await requirePermission(PERMISSIONS.organizationShiftRead);
  if (gate instanceof NextResponse) return gate;

  try {
    const rows = await query<AssignmentRow[]>(
      `
        SELECT
          sa.id,
          sa.employee_organization_id,
          u.employee_no,
          u.name_en,
          u.name_cn,
          sa.shift_code,
          sa.is_excluded
        FROM shift_assignments sa
        INNER JOIN employee_organization eo
          ON eo.id = sa.employee_organization_id
        INNER JOIN users u
          ON u.id = eo.user_id
        ORDER BY u.employee_no ASC
      `,
    );

    return NextResponse.json({
      success: true,
      data: rows,
    });
  } catch (error) {
    console.error("GET shift assignments failed:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Failed to load shift assignments.",
      },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const gate = await requirePermission(PERMISSIONS.organizationShiftRotationManage);
  if (gate instanceof NextResponse) return gate;

  try {
    const body = await request.json();

    const employeeNo = String(body.employeeNo ?? "").trim();
    const shift = String(body.shift ?? "") as ShiftCode;
    const excluded = Boolean(body.excluded);

    if (!employeeNo) {
      return NextResponse.json(
        {
          success: false,
          error: "employeeNo is required.",
        },
        { status: 400 },
      );
    }

   if (
  shift !== "D/S" &&
  shift !== "N/S" &&
  shift !== "1" &&
  shift !== "4"
) {
  return NextResponse.json(
    {
      success: false,
      error: "Invalid shift code.",
    },
    { status: 400 },
  );
}

    const employeeOrganizationId =
      await resolveEmployeeOrganizationId(employeeNo);

    if (!employeeOrganizationId) {
      return NextResponse.json(
        {
          success: false,
          error: `Employee ${employeeNo} was not found.`,
        },
        { status: 404 },
      );
    }

    const previousRows = await query<
      {
        shift_code: string | null;
        is_excluded: number | null;
        name_en: string | null;
        name_cn: string | null;
      }[]
    >(
      `
        SELECT
          sa.shift_code,
          sa.is_excluded,
          u.name_en,
          u.name_cn
        FROM employee_organization eo
        INNER JOIN users u
          ON u.id = eo.user_id
        LEFT JOIN shift_assignments sa
          ON sa.employee_organization_id = eo.id
        WHERE eo.id = ?
        LIMIT 1
      `,
      [employeeOrganizationId],
    );
    const previous = previousRows[0];

    await suppressLogsCenter(() =>
      execute(
        `
        INSERT INTO shift_assignments (
          employee_organization_id,
          shift_code,
          is_excluded
        )
        VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE
          shift_code = VALUES(shift_code),
          is_excluded = VALUES(is_excluded),
          updated_at = CURRENT_TIMESTAMP
      `,
        [employeeOrganizationId, shift, excluded ? 1 : 0],
      ),
    );

    await recordOrganization(
      shiftAssignEvent({
        employeeNo,
        nameEn: previous?.name_en,
        nameCn: previous?.name_cn,
        before: previous?.shift_code
          ? { shift: previous.shift_code, excluded: Boolean(previous.is_excluded) }
          : null,
        after: { shift, excluded },
      }),
    );

    const rows = await query<AssignmentRow[]>(
      `
        SELECT
          sa.id,
          sa.employee_organization_id,
          u.employee_no,
          u.name_en,
          u.name_cn,
          sa.shift_code,
          sa.is_excluded
        FROM shift_assignments sa
        INNER JOIN employee_organization eo
          ON eo.id = sa.employee_organization_id
        INNER JOIN users u
          ON u.id = eo.user_id
        WHERE sa.employee_organization_id = ?
        LIMIT 1
      `,
      [employeeOrganizationId],
    );

    return NextResponse.json({
      success: true,
      data: rows[0] ?? null,
    });
  } catch (error) {
    console.error("POST shift assignment failed:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Failed to save shift assignment.",
      },
      { status: 500 },
    );
  }
}