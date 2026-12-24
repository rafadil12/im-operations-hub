import { NextRequest, NextResponse } from "next/server";

import { PERMISSIONS, requireAnyPermission } from "@/lib/auth";
import { query } from "@/lib/db";
import { computeOrganizationOverviewMetrics } from "@/lib/organization/overviewMetrics";
import type { OrganizationAttendanceRow, OrganizationEmployeeRow } from "@/lib/organization/types";

const LEAVE_REQUEST_TABLE = "attendance_leave_permissions_request";
const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

export const runtime = "nodejs";

function jsonError(message: string, status = 400) {
  return NextResponse.json({ success: false, error: message }, { status });
}

function monthRange() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const start = `${year}-${String(month).padStart(2, "0")}-01`;
  const endDay = new Date(year, month, 0).getDate();
  const end = `${year}-${String(month).padStart(2, "0")}-${String(endDay).padStart(2, "0")}`;
  return { start, end };
}

function parseRangeParams(sp: URLSearchParams): {
  start: string;
  end: string;
  explicit: boolean;
} | null {
  const startRaw = sp.get("start");
  const endRaw = sp.get("end");

  if (!startRaw && !endRaw) {
    return { ...monthRange(), explicit: false };
  }

  if (!startRaw || !endRaw || !DATE_ONLY_RE.test(startRaw) || !DATE_ONLY_RE.test(endRaw)) {
    return null;
  }

  if (startRaw > endRaw) {
    return null;
  }

  return { start: startRaw, end: endRaw, explicit: true };
}

export async function GET(request: NextRequest) {
  const gate = await requireAnyPermission([
    PERMISSIONS.organizationOverviewView,
    PERMISSIONS.overviewView,
  ]);

  if (gate instanceof NextResponse) {
    return gate;
  }

  try {
    const parsedRange = parseRangeParams(request.nextUrl.searchParams);
    if (!parsedRange) {
      return jsonError("Invalid date range.", 400);
    }

    const { start, end, explicit } = parsedRange;

    const [employeeRows, attendanceRows] = await Promise.all([
      query<OrganizationEmployeeRow[]>(
        `
        SELECT
          u.id AS user_id,
          u.employee_no,
          u.name_en,
          u.name_cn,
          d.name_en AS division_name_en,
          eo.position_id,
          p.name_en AS position_name_en,
          p.name_cn AS position_name_cn,
          p.level AS position_level,
          eo.manager_id,
          eo.employment_status,
          eo.include_in_schedule,
          eo.include_in_attendance,
          eo.show_in_org_chart,
          eo.show_in_directory,
          EXISTS (
            SELECT 1
            FROM employee_organization child_eo
            WHERE child_eo.manager_id = u.id
          ) AS is_manager
        FROM users u
        LEFT JOIN employee_organization eo
          ON eo.user_id = u.id
        LEFT JOIN divisions d
          ON d.id = u.division_id
        LEFT JOIN positions p
          ON p.id = eo.position_id
        WHERE u.employee_no IS NOT NULL
          AND u.employee_no <> 'SUPERADMIN'
        ORDER BY COALESCE(u.name_en, u.name_cn, u.employee_no) ASC
        `
      ),
      query<OrganizationAttendanceRow[]>(
        `
        SELECT
          ad.employee_no,
          ad.attendance_date,
          CASE
            WHEN ad.source = 'LEAVE' AND lr.request_type = 'ALPA' THEN 'A'
            WHEN ad.source = 'LEAVE' THEN COALESCE(lr.request_type, 'OFF')
            ELSE ad.attendance_value
          END AS attendance_value
        FROM attendance_daily ad
        LEFT JOIN ${LEAVE_REQUEST_TABLE} lr
          ON lr.id = ad.leave_request_id
        WHERE ad.attendance_date >= ?
          AND ad.attendance_date <= ?
        `,
        [start, end]
      ),
    ]);

    const metrics = computeOrganizationOverviewMetrics({
      employees: employeeRows,
      attendanceRows,
      ...(explicit ? { startDate: start, endDate: end } : {}),
    });

    return NextResponse.json({ success: true, data: metrics });
  } catch (error) {
    console.error("GET /api/organization/overview failed", error);
    return jsonError("Failed to load organization overview.", 500);
  }
}
