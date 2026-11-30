import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import {
  isProtectedAccountEmployeeNo,
  PERMISSIONS,
  requireAnyPermission,
} from "@/lib/auth";
import { query } from "@/lib/db";
import type { PeopleResponse, PeopleRow } from "@/lib/user-management/types";

function nullableString(value: unknown): string | null {
  return value == null ? null : String(value);
}

function nullableNumber(value: unknown): number | null {
  return value == null ? null : Number(value);
}

export async function GET() {
  const gate = await requireAnyPermission([
    PERMISSIONS.settingsAccess,
    PERMISSIONS.adminRolesManage,
    PERMISSIONS.adminAccountsManage,
    PERMISSIONS.organizationEmployeeRead,
    PERMISSIONS.organizationPositionManage,
    PERMISSIONS.dailyMasterManage,
  ]);
  if (gate instanceof NextResponse) return gate;
  if (!gate.account) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  try {
    // One row per person who has a login account and/or an employee record.
    // PIC lives on system_users.is_daily_operation_pic (division = users.division_id).
    const rows = await query<RowDataPacket[]>(
      `SELECT
         u.id AS user_id,
         u.employee_no,
         u.name_en,
         u.name_cn,
         u.division_id,
         d.name_en AS division_name_en,
         d.name_cn AS division_name_cn,
         su.id AS system_user_id,
         su.is_active AS account_is_active,
         su.role_id,
         su.is_daily_operation_pic,
         r.name AS role_name,
         eo.user_id AS employee_user_id,
         eo.position_id,
         p.name_en AS position_name_en,
         p.name_cn AS position_name_cn,
         eo.employment_status,
         eo.employment_type,
         eo.include_in_schedule,
         eo.include_in_attendance,
         eo.show_in_org_chart,
         eo.show_in_directory
       FROM users u
       LEFT JOIN divisions d ON d.id = u.division_id
       LEFT JOIN system_users su ON su.user_id = u.id
       LEFT JOIN access_roles r ON r.id = su.role_id
       LEFT JOIN employee_organization eo ON eo.user_id = u.id
       LEFT JOIN positions p ON p.id = eo.position_id
       WHERE su.id IS NOT NULL OR eo.user_id IS NOT NULL
       ORDER BY u.employee_no, u.id`
    );

    const callerIsSuperAdmin = isProtectedAccountEmployeeNo(gate.account.employeeId);

    const people: PeopleRow[] = rows
      .filter(
        (r) =>
          callerIsSuperAdmin || !isProtectedAccountEmployeeNo(nullableString(r.employee_no))
      )
      .map((r) => {
        const isPic = r.system_user_id != null && Number(r.is_daily_operation_pic) === 1;
        return {
          userId: Number(r.user_id),
          employeeNo: nullableString(r.employee_no),
          nameEn: nullableString(r.name_en),
          nameCn: nullableString(r.name_cn),
          divisionId: nullableNumber(r.division_id),
          divisionNameEn: nullableString(r.division_name_en),
          divisionNameCn: nullableString(r.division_name_cn),
          account:
            r.system_user_id != null
              ? {
                  systemUserId: Number(r.system_user_id),
                  roleId: nullableNumber(r.role_id),
                  roleName: nullableString(r.role_name),
                  isActive: Boolean(r.account_is_active),
                }
              : null,
          employee:
            r.employee_user_id != null
              ? {
                  positionId: nullableNumber(r.position_id),
                  positionNameEn: nullableString(r.position_name_en),
                  positionNameCn: nullableString(r.position_name_cn),
                  employmentStatus: nullableString(r.employment_status),
                  employmentType: nullableString(r.employment_type),
                  includeInSchedule: Boolean(r.include_in_schedule),
                  includeInAttendance: Boolean(r.include_in_attendance),
                  showInOrgChart: Boolean(r.show_in_org_chart),
                  showInDirectory: Boolean(r.show_in_directory),
                }
              : null,
          pic: {
            isPic,
            divisionId: isPic ? nullableNumber(r.division_id) : null,
            divisionNameEn: isPic ? nullableString(r.division_name_en) : null,
            divisionNameCn: isPic ? nullableString(r.division_name_cn) : null,
          },
        };
      });

    const divisions = await query<RowDataPacket[]>(
      "SELECT id, name_en, name_cn FROM divisions ORDER BY name_en"
    );

    const body: PeopleResponse = {
      rows: people,
      divisions: divisions.map((d) => ({
        id: Number(d.id),
        nameEn: nullableString(d.name_en),
        nameCn: nullableString(d.name_cn),
      })),
    };
    return NextResponse.json(body);
  } catch (error) {
    console.error("GET /api/user-management/people failed", error);
    return NextResponse.json({ error: "Failed to load people." }, { status: 500 });
  }
}
