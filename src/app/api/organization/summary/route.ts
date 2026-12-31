import { NextRequest, NextResponse } from "next/server";
import { PERMISSIONS, requirePermission } from "@/lib/auth";
import { query } from "@/lib/db";
import { loadDailyAttendance, parseMonthParams } from "@/lib/organization/dailyAttendance";

export const dynamic = "force-dynamic";

const LEAVE_REQUEST_TABLE = "attendance_leave_permissions_request";

/**
 * GET /api/organization/summary?year=2026&month=12
 * Everything the Summary page needs, for all employees.
 * Leave reasons and approver details are never included.
 */
export async function GET(request: NextRequest) {
  const gate = await requirePermission(PERMISSIONS.organizationOverviewView);
  if (gate instanceof NextResponse) return gate;

  const period = parseMonthParams(request.nextUrl.searchParams);
  if ("error" in period) {
    return NextResponse.json({ success: false, error: period.error }, { status: 400 });
  }
  const { year, month, startDate } = period;
  const range = [startDate, startDate];

  try {
    const [employees, attendance, leaves, schedules] = await Promise.all([
      query(
        `SELECT
           u.id,
           u.employee_no,
           u.name_en,
           u.name_cn,
           d.name_en AS division_name_en,
           d.name_cn AS division_name_cn,
           eo.employment_status
         FROM users u
         INNER JOIN employee_organization eo ON eo.user_id = u.id
         LEFT JOIN divisions d ON d.id = u.division_id
         WHERE u.employee_no IS NOT NULL
           AND u.employee_no <> 'SUPERADMIN'
           AND eo.employment_status = 'Active'
         ORDER BY COALESCE(u.name_en, u.name_cn, u.employee_no) ASC`,
      ),
      loadDailyAttendance(startDate),
      query(
        `SELECT
           r.id,
           r.employee_no,
           u.name_en AS employee_name_en,
           u.name_cn AS employee_name_cn,
           r.request_date,
           r.request_type,
           r.start_time,
           r.end_time,
           r.status
         FROM ${LEAVE_REQUEST_TABLE} r
         INNER JOIN users u ON u.employee_no = r.employee_no
         WHERE r.request_date >= ?
           AND r.request_date < DATE_ADD(?, INTERVAL 1 MONTH)
         ORDER BY r.request_date DESC, r.created_at DESC, r.id DESC`,
        range,
      ),
      query(
        `SELECT id, employee_no, schedule_date, schedule_type
         FROM shift_schedules
         WHERE schedule_date >= ?
           AND schedule_date < DATE_ADD(?, INTERVAL 1 MONTH)
         ORDER BY employee_no ASC, schedule_date ASC, id ASC`,
        range,
      ),
    ]);

    return NextResponse.json(
      {
        success: true,
        year,
        month,
        data: {
          employees,
          attendance: attendance.map((row) => ({
            id: row.id,
            employee_no: row.employee_no,
            attendance_date: row.attendance_date,
            attendance_value: row.attendance_value,
            planned_hours: row.planned_hours,
            source: row.source,
            leave_request_id: row.leave_request_id,
          })),
          leaves,
          schedules,
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("GET /api/organization/summary failed:", error);
    return NextResponse.json(
      { success: false, error: "Failed to load organization summary." },
      { status: 500 },
    );
  }
}
