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
         eo.join_date,
         eo.work_location,
         eo.manager_id,
         manager.employee_no AS manager_employee_no,
         manager.name_en AS manager_name_en,
         manager.name_cn AS manager_name_cn,
         eo.include_in_schedule,
         eo.include_in_attendance,
         eo.attendance_end_date,
         eo.status_reason,
         eo.show_in_org_chart,
         eo.show_in_directory
       FROM users u
       LEFT JOIN divisions d ON d.id = u.division_id
       LEFT JOIN system_users su ON su.user_id = u.id
       LEFT JOIN access_roles r ON r.id = su.role_id
       LEFT JOIN employee_organization eo ON eo.user_id = u.id
       LEFT JOIN positions p ON p.id = eo.position_id
       LEFT JOIN users manager ON manager.id = eo.manager_id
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
                  joinDate:
                    r.join_date == null
                      ? null
                      : String(r.join_date).slice(0, 10),
                  workLocation: nullableString(r.work_location),
                  managerId: nullableNumber(r.manager_id),
                  managerEmployeeNo: nullableString(r.manager_employee_no),
                  managerNameEn: nullableString(r.manager_name_en),
                  managerNameCn: nullableString(r.manager_name_cn),
                  includeInSchedule: Boolean(r.include_in_schedule),
                  includeInAttendance: Boolean(r.include_in_attendance),
                  attendanceEndDate:
                    r.attendance_end_date == null
                      ? null
                      : String(r.attendance_end_date).slice(0, 10),
                  statusReason: nullableString(r.status_reason),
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
