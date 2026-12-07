import { NextRequest, NextResponse } from "next/server";
import { PERMISSIONS, requirePermission } from "@/lib/auth";
import { execute, query, withTransaction } from "@/lib/db";
import {
  leaveCancelEvent,
  leaveEditEvent,
  leaveOaEvent,
  leaveStatusEvent,
  leaveSubmitEvent,
  recordOrganization,
  type LeaveSnapshot,
} from "@/lib/logs-center/organizationRemark";
import { suppressLogsCenter } from "@/lib/logs-center/record";
import { renderAttendanceLeaveCard } from "@/lib/attendanceLeaveWeComImage";
import { sendPermissionWeComImage } from "@/lib/wecomNotification";
import {
  isSupervisorPosition,
  loadLeaveApproversByEmployeeNo,
  loadOrganizationMembers,
  resolveLeaveApproverUserId,
} from "@/lib/organization/approvalChain";
import {
  annualLeaveBalance,
  annualLeaveBalanceSummary,
  assertAnnualLeaveAllowed,
  canTargetEmployee,
  leaveEmployeeScopeSql,
  leaveForbiddenResponse,
  resolveLeaveScope,
  todayIso,
} from "@/lib/organization/leaveBalanceService";

export const dynamic = "force-dynamic";

type LeaveType = "AL" | "MC" | "UPL" | "OT" | "ALPA" | "NO_ATTENDANCE";
type NoAttendanceType = "NO_CHECK_IN" | "NO_CHECK_OUT" | "NO_CHECK_IN_OUT";
type LeaveStatus = "Pending" | "Approved" | "Rejected";

type LeaveSource = "pending" | "final" | "history";

type LeaveRequestRow = {
  id: number;
  source: LeaveSource;
  employee_no: string;
  request_date: string;
  request_type: LeaveType;
  start_time: string | null;
  end_time: string | null;
  reason: string | null;
  status: LeaveStatus;
  oa_number: string | null;
  no_attendance_type: NoAttendanceType | null;
  created_by: string | null;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
};

type EmployeeOrganizationRow = {
  user_id: number;
  employee_no: string;
  manager_id: number | null;
  manager_employee_no: string | null;
  manager_name_en: string | null;
  manager_name_cn: string | null;
  employment_status: string | null;
};

type LeaveWeComEvent = "submitted" | "approved" | "rejected";

async function notifyLeaveRequest(
  event: LeaveWeComEvent,
  request: LeaveRequestRow,
  extras?: { rejectionReason?: string | null },
) {
  try {
    const employeeRows = await query<{ name_en: string | null; name_cn: string | null }[]>(
      `
        SELECT name_en, name_cn
        FROM users
        WHERE employee_no = ?
        LIMIT 1
      `,
      [request.employee_no],
    );
    const employee = employeeRows[0];
    let approvedBy = request.approved_by;
    if (request.approved_by) {
      const approverRows = await query<{ name_en: string | null; name_cn: string | null }[]>(
        `
          SELECT name_en, name_cn
          FROM users
          WHERE employee_no = ?
          LIMIT 1
        `,
        [request.approved_by],
      );
      const approver = approverRows[0];
      const approverNames = [approver?.name_cn?.trim(), approver?.name_en?.trim()].filter(Boolean);
      if (approverNames.length) {
        approvedBy = `${approverNames.join(" / ")} (${request.approved_by})`;
      }
    }

    const image = await renderAttendanceLeaveCard({
      event,
      employeeNo: request.employee_no,
      employeeNameEn: employee?.name_en ?? null,
      employeeNameCn: employee?.name_cn ?? null,
      requestType: request.request_type,
      requestDate: String(request.request_date).slice(0, 10),
      startTime: request.start_time,
      endTime: request.end_time,
      noAttendanceType: request.no_attendance_type,
      reason: request.reason,
      approvedBy,
      rejectionReason: extras?.rejectionReason ?? null,
    });
    await sendPermissionWeComImage(image);
  } catch (error) {
    console.error(`Failed to send WeCom notification for leave request ${request.id}:`, error);
  }
}

function isValidDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isLeaveType(value: unknown): value is LeaveType {
  return (
    value === "AL" ||
    value === "MC" ||
    value === "UPL" ||
    value === "OT" ||
    value === "ALPA" ||
    value === "NO_ATTENDANCE"
  );
}

function isNoAttendanceType(value: unknown): value is NoAttendanceType {
  return (
    value === "NO_CHECK_IN" ||
    value === "NO_CHECK_OUT" ||
    value === "NO_CHECK_IN_OUT"
  );
}

function parseOaNumber(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed || null;
}

function isLeaveStatus(value: unknown): value is LeaveStatus {
  return value === "Pending" || value === "Approved" || value === "Rejected";
}

function normalizeTime(value: unknown): string | null {
  if (value === undefined || value === null) return null;

  const raw = String(value).trim();

  if (!raw) return null;

  // Accept HH:mm and HH:mm:ss without relying on a fragile escaped regex.
  const parts = raw.split(":");
  if (parts.length < 2 || parts.length > 3) return null;

  const hour = Number(parts[0]);
  const minute = Number(parts[1]);
  const second = parts.length === 3 ? Number(parts[2]) : 0;

  if (
    !Number.isInteger(hour) ||
    hour < 0 ||
    hour > 23 ||
    !Number.isInteger(minute) ||
    minute < 0 ||
    minute > 59 ||
    !Number.isInteger(second) ||
    second < 0 ||
    second > 59
  ) {
    return null;
  }

  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function timeToMinutes(value: string): number {
  const normalized = normalizeTime(value);

  if (!normalized) return Number.NaN;

  const [hour, minute] = normalized.split(":").map(Number);
  return hour * 60 + minute;
}

function isValidRequestTime(
  startTime: string,
  endTime: string,
): boolean {
  const startMinutes = timeToMinutes(startTime);
  const endMinutes = timeToMinutes(endTime);

  if (!Number.isFinite(startMinutes) || !Number.isFinite(endMinutes)) {
    return false;
  }

  // Same time is never allowed.
  if (startMinutes === endMinutes) {
    return false;
  }

  // Normal same-day request.
  if (endMinutes > startMinutes) {
    return true;
  }

  // Overnight request is allowed only when it starts at 18:00 or later.
  return startMinutes >= 18 * 60;
}

async function leaveNames(employeeNo: string) {
  const rows = await query<{ name_en: string | null; name_cn: string | null }[]>(
    `
      SELECT name_en, name_cn
      FROM users
      WHERE employee_no = ?
      LIMIT 1
    `,
    [employeeNo],
  );
  return {
    nameEn: rows[0]?.name_en ?? "",
    nameCn: rows[0]?.name_cn ?? "",
  };
}

function leaveRemark(row: {
  employee_no: string;
  request_date: string | Date;
  request_type: string;
  start_time: string | null;
  end_time: string | null;
  no_attendance_type?: string | null;
  reason?: string | null;
}, names: { nameEn: string; nameCn: string }): LeaveSnapshot {
  return {
    employeeNo: row.employee_no,
    nameEn: names.nameEn,
    nameCn: names.nameCn,
    date: String(row.request_date),
    type: row.request_type,
    startTime: row.start_time,
    endTime: row.end_time,
    noAttendanceType: row.no_attendance_type,
    reason: row.reason,
  };
}

async function syncSingleAttendanceDaily(params: {
  employeeNo: string;
  attendanceDate: string;
  leaveRequestId: number;
  requestType: LeaveType;
}) {
  const {
    employeeNo,
    attendanceDate,
    leaveRequestId,
    requestType,
  } = params;

  // OT and NO_ATTENDANCE do not overwrite attendance_daily.
  if (requestType === "OT" || requestType === "NO_ATTENDANCE") {
    return;
  }

  const [requestRows, scheduleRows] = await Promise.all([
    query<{ request_type: string; start_time: string | null; end_time: string | null }[]>(
      `SELECT request_type, start_time, end_time FROM attendance_leave_requests WHERE id = ? LIMIT 1`,
      [leaveRequestId],
    ),
    query<{ schedule_type: string }[]>(
      `SELECT schedule_type FROM shift_schedules WHERE employee_no = ? AND schedule_date = ? ORDER BY id DESC LIMIT 1`,
      [employeeNo, attendanceDate],
    ),
  ]);
  const scheduleType = scheduleRows[0]?.schedule_type;
  const shiftHours = scheduleType === "D" || scheduleType === "N" ? 10.5
    : scheduleType === "1" ? 8
      : scheduleType === "4" ? 4 : 0;
  const timeMinutes = (value: string | null) => {
    if (!value) return null;
    const [hours, minutes] = value.slice(0, 5).split(":").map(Number);
    return Number.isFinite(hours) && Number.isFinite(minutes) ? hours * 60 + minutes : null;
  };
  const start = timeMinutes(requestRows[0]?.start_time ?? null);
  let end = timeMinutes(requestRows[0]?.end_time ?? null);
  if (start != null && end != null && end < start) end += 24 * 60;
  const lunchOverlap = start != null && end != null
    ? Math.max(0, Math.min(end, 13 * 60) - Math.max(start, 12 * 60))
    : 0;
  const normalMinutes = start != null && end != null
    ? Math.max(0, Math.min(end, 17 * 60) - Math.max(start, 8 * 60) - lunchOverlap)
    : 0;
  const overtimeMinutes = start != null && end != null
    ? Math.max(0, end - Math.max(start, 17 * 60 + 45))
    : 0;
  const leaveHours = requestRows[0]?.request_type === "UPL"
    ? normalMinutes / 60 + Math.ceil(overtimeMinutes / 30) / 2
    : start != null && end != null
      ? Math.max(0, end - start - lunchOverlap) / 60
      : 0;
  const plannedHours = Math.max(0, shiftHours - leaveHours);
  const attendanceValue = plannedHours > 0
    ? (shiftHours === 10.5 ? "10.5" : shiftHours === 8 ? "8" : shiftHours === 4 ? "4" : "OFF")
    : "OFF";

  await suppressLogsCenter(() =>
    execute(
      `
      INSERT INTO attendance_daily (
        employee_no,
        attendance_date,
        attendance_value,
        planned_hours,
        source,
        leave_request_id
      )
      VALUES (?, ?, ?, ?, 'LEAVE', ?)
      ON DUPLICATE KEY UPDATE
        attendance_value = VALUES(attendance_value),
        planned_hours = VALUES(planned_hours),
        source = 'LEAVE',
        leave_request_id = VALUES(leave_request_id),
        updated_at = CURRENT_TIMESTAMP
    `,
      [employeeNo, attendanceDate, attendanceValue, plannedHours, leaveRequestId],
    ),
  );
}

/* =========================================================
   GET
   /api/organization/attendance/leave

   Optional:
   ?employeeNo=62000085
   ?date=2026-08-28
   ?status=Pending
   ?year=2026
   ?month=8
   ========================================================= */

export async function GET(request: NextRequest) {
  const gate = await requirePermission(PERMISSIONS.organizationAttendanceRead);
  if (gate instanceof NextResponse) return gate;

  try {
    const { searchParams } = new URL(request.url);
    const leaveScope = await resolveLeaveScope(gate.account);

    if (searchParams.get("view") === "balance") {
      const balanceEmployeeNo = searchParams.get("employeeNo")?.trim() || "";
      const balanceDate = searchParams.get("date")?.trim() || todayIso();
      const excludePendingId = Number(searchParams.get("excludePendingId") || 0);

      if (!balanceEmployeeNo || !isValidDate(balanceDate)) {
        return NextResponse.json(
          { success: false, error: "employeeNo and date are required." },
          { status: 400 },
        );
      }

      if (!canTargetEmployee(leaveScope, balanceEmployeeNo)) {
        return leaveForbiddenResponse();
      }

      const balance = await annualLeaveBalance(
        balanceEmployeeNo,
        balanceDate,
        Number.isInteger(excludePendingId) && excludePendingId > 0 ? excludePendingId : undefined,
      );

      return NextResponse.json(
        { success: true, balance, employeeNo: balanceEmployeeNo, date: balanceDate },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const employeeNo = searchParams.get("employeeNo")?.trim() || null;
    const date = searchParams.get("date")?.trim() || null;
    const status = searchParams.get("status")?.trim() || null;

    const yearParam = searchParams.get("year");
    const monthParam = searchParams.get("month");

    const year = yearParam ? Number(yearParam) : null;
    const month = monthParam ? Number(monthParam) : null;

    if (date && !isValidDate(date)) {
      return NextResponse.json(
        { success: false, error: "date must be in YYYY-MM-DD format." },
        { status: 400 },
      );
    }

    if (
      year !== null &&
      (!Number.isInteger(year) || year < 2000 || year > 2100)
    ) {
      return NextResponse.json(
        { success: false, error: "year must be a valid year." },
        { status: 400 },
      );
    }

    if (
      month !== null &&
      (!Number.isInteger(month) || month < 1 || month > 12)
    ) {
      return NextResponse.json(
        { success: false, error: "month must be between 1 and 12." },
        { status: 400 },
      );
    }

    if (status && !isLeaveStatus(status)) {
      return NextResponse.json(
        {
          success: false,
          error: "status must be Pending, Approved, or Rejected.",
        },
        { status: 400 },
      );
    }

    const commonConditions: string[] = ["1 = 1"];
    const commonParams: Array<string | number> = [];
    const scopeFilter = leaveEmployeeScopeSql("__ALIAS__", leaveScope.employeeNos);
    commonConditions.push(scopeFilter.sql);
    commonParams.push(...scopeFilter.params);

    if (employeeNo) {
      commonConditions.push("__ALIAS__.employee_no = ?");
      commonParams.push(employeeNo);
    }

    if (date) {
      commonConditions.push("__ALIAS__.request_date = ?");
      commonParams.push(date);
    }

    if (year !== null && month !== null) {
      const startDate = `${year}-${String(month).padStart(2, "0")}-01`;
      commonConditions.push(
        "__ALIAS__.request_date >= ? AND __ALIAS__.request_date < DATE_ADD(?, INTERVAL 1 MONTH)",
      );
      commonParams.push(startDate, startDate);
    } else if (year !== null) {
      const startDate = `${year}-01-01`;
      commonConditions.push(
        "__ALIAS__.request_date >= ? AND __ALIAS__.request_date < DATE_ADD(?, INTERVAL 1 YEAR)",
      );
      commonParams.push(startDate, startDate);
    }

    const finalConditions = commonConditions.map((condition) =>
      condition.replaceAll("__ALIAS__", "r"),
    );
    const finalParams = [...commonParams];

    const pendingConditions = commonConditions.map((condition) =>
      condition.replaceAll("__ALIAS__", "p"),
    );
    const pendingParams = [...commonParams];

    const historyConditions = commonConditions.map((condition) =>
      condition.replaceAll("__ALIAS__", "h"),
    );
    const historyParams = [...commonParams];

    if (status) {
      if (status === "Pending") {
        finalConditions.push("1 = 0");
        historyConditions.push("1 = 0");
      } else {
        finalConditions.push("r.status = ?");
        finalParams.push(status);
        historyConditions.push("h.status = ?");
        historyParams.push(status);
      }

      if (status !== "Pending") {
        pendingConditions.push("1 = 0");
      }
    }

    type LeaveApiRow = LeaveRequestRow & {
      employee_name_en: string | null;
      employee_name_cn: string | null;
      department_en: string | null;
      department_cn: string | null;
      manager_id: number | null;
      manager_employee_no: string | null;
      manager_name_en: string | null;
      manager_name_cn: string | null;
    };

    const rows = await query<LeaveApiRow[]>(
      `
        SELECT *
        FROM (
          SELECT
            r.id,
            'final' AS source,
            r.employee_no,
            r.request_date,
            r.request_type,
            r.start_time,
            r.end_time,
            r.reason,
            NULL AS rejection_reason,
            r.status,
            r.oa_number,
            r.no_attendance_type,
            r.created_by,
            r.approved_by,
            r.approved_at,
            r.created_at,
            r.updated_at,

            u.name_en AS employee_name_en,
            u.name_cn AS employee_name_cn,

            eo.manager_id,
            manager.employee_no AS manager_employee_no,
            manager.name_en AS manager_name_en,
            manager.name_cn AS manager_name_cn
          FROM attendance_leave_requests r

          INNER JOIN users u
            ON u.employee_no = r.employee_no

          LEFT JOIN (
            SELECT user_id, MAX(manager_id) AS manager_id
            FROM employee_organization
            GROUP BY user_id
          ) eo
            ON eo.user_id = u.id

          LEFT JOIN users manager
            ON manager.id = eo.manager_id

          WHERE ${finalConditions.join(" AND ")}

          UNION ALL

          SELECT
            p.id,
            'pending' AS source,
            p.employee_no,
            p.request_date,
            p.request_type,
            p.start_time,
            p.end_time,
            p.reason,
            NULL AS rejection_reason,
            'Pending' AS status,
            p.oa_number,
            p.no_attendance_type,
            p.created_by,
            NULL AS approved_by,
            NULL AS approved_at,
            p.created_at,
            p.updated_at,

            u.name_en AS employee_name_en,
            u.name_cn AS employee_name_cn,

            eo.manager_id,
            manager.employee_no AS manager_employee_no,
            manager.name_en AS manager_name_en,
            manager.name_cn AS manager_name_cn
          FROM attendance_leave_pending p

          INNER JOIN users u
            ON u.employee_no = p.employee_no

          LEFT JOIN (
            SELECT user_id, MAX(manager_id) AS manager_id
            FROM employee_organization
            GROUP BY user_id
          ) eo
            ON eo.user_id = u.id

         LEFT JOIN users manager
          ON manager.id = eo.manager_id

          WHERE ${pendingConditions.join(" AND ")}

          UNION ALL

          SELECT
            h.id,
            'history' AS source,
            h.employee_no,
            h.request_date,
            h.request_type,
            h.start_time,
            h.end_time,
            h.reason,
            h.rejection_reason,
            h.status,
            h.oa_number,
            h.no_attendance_type,
            h.created_by,
            h.rejected_by AS approved_by,
            h.rejected_at AS approved_at,
            h.created_at,
            h.created_at AS updated_at,

            u.name_en AS employee_name_en,
            u.name_cn AS employee_name_cn,

            eo.manager_id,
            manager.employee_no AS manager_employee_no,
            manager.name_en AS manager_name_en,
            manager.name_cn AS manager_name_cn
          FROM attendance_leave_history h

          INNER JOIN users u
            ON u.employee_no = h.employee_no

          LEFT JOIN (
            SELECT user_id, MAX(manager_id) AS manager_id
            FROM employee_organization
            GROUP BY user_id
          ) eo
            ON eo.user_id = u.id

          LEFT JOIN users manager
            ON manager.id = eo.manager_id

          WHERE ${historyConditions.join(" AND ")}
        ) AS requests
        ORDER BY
          requests.request_date DESC,
          requests.created_at DESC,
          requests.id DESC
      `,
      [...finalParams, ...pendingParams, ...historyParams],
    );

    const approvalManagers = await loadLeaveApproversByEmployeeNo();
    const data = rows.map((row) => {
      const manager = approvalManagers.get(row.employee_no) ?? null;
      return {
        ...row,
        manager_id: manager?.userId ?? null,
        manager_employee_no: manager?.employeeNo ?? null,
        manager_name_en: manager?.nameEn ?? null,
        manager_name_cn: manager?.nameCn ?? null,
      };
    });

    const viewerAlBalance = leaveScope.viewerEmployeeNo
      ? await annualLeaveBalanceSummary(leaveScope.viewerEmployeeNo, todayIso())
      : null;

    return NextResponse.json(
      {
        success: true,
        data,
        scope: leaveScope.scope,
        employeeNos: leaveScope.employeeNos,
        people: leaveScope.people,
        viewerBalance: viewerAlBalance?.remaining ?? null,
        viewerAlBalance,
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
          Pragma: "no-cache",
          Expires: "0",
        },
      },
    );
  } catch (error) {
    console.error("GET /api/organization/attendance/leave failed:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Failed to load leave requests.",
      },
      { status: 500 },
    );
  }
}

/* =========================================================
   POST
   Create a Pending leave / permission request.

   IMPORTANT:
   Pending requests are stored ONLY in attendance_leave_pending.
   They are moved to attendance_leave_requests only after
   Approve / Reject.
   ========================================================= */

export async function POST(request: NextRequest) {
  const gate = await requirePermission(PERMISSIONS.organizationAttendanceManage);
  if (gate instanceof NextResponse) return gate;

  try {
    const body = (await request.json()) as {
      employeeNo?: unknown;
      date?: unknown;
      requestType?: unknown;
      oaNumber?: unknown;
      noAttendanceType?: unknown;
      startTime?: unknown;
      endTime?: unknown;
      reason?: unknown;
      createdBy?: unknown;
    };

    const employeeNo = String(body.employeeNo ?? "").trim();
    const date = String(body.date ?? "").trim();
    const requestType = String(body.requestType ?? "").trim();
    const oaNumber = parseOaNumber(body.oaNumber);
    const noAttendanceTypeRaw = body.noAttendanceType;
    const noAttendanceType =
      noAttendanceTypeRaw === undefined || noAttendanceTypeRaw === null
        ? null
        : String(noAttendanceTypeRaw).trim();
    const startTime = normalizeTime(body.startTime);
    const endTime = normalizeTime(body.endTime);
    const reason = String(body.reason ?? "").trim();
    const createdBy = String(body.createdBy ?? "").trim();

    if (!employeeNo) {
      return NextResponse.json(
        { success: false, error: "employeeNo is required." },
        { status: 400 },
      );
    }

    if (!isValidDate(date)) {
      return NextResponse.json(
        { success: false, error: "date must be in YYYY-MM-DD format." },
        { status: 400 },
      );
    }

    if (!isLeaveType(requestType)) {
      return NextResponse.json(
        {
          success: false,
          error:
            "requestType must be AL, MC, UPL, OT, ALPA, or NO_ATTENDANCE.",
        },
        { status: 400 },
      );
    }

    if (requestType === "NO_ATTENDANCE") {
      if (!isNoAttendanceType(noAttendanceType)) {
        return NextResponse.json(
          {
            success: false,
            error:
              "noAttendanceType must be NO_CHECK_IN, NO_CHECK_OUT, or NO_CHECK_IN_OUT when requestType is NO_ATTENDANCE.",
          },
          { status: 400 },
        );
      }
    } else if (noAttendanceType) {
      return NextResponse.json(
        {
          success: false,
          error: "noAttendanceType is only allowed for NO_ATTENDANCE requests.",
        },
        { status: 400 },
      );
    }

    if (requestType !== "NO_ATTENDANCE") {
      if (!startTime) {
        return NextResponse.json(
          {
            success: false,
            error: "startTime must be in HH:mm format.",
          },
          { status: 400 },
        );
      }

      if (!endTime) {
        return NextResponse.json(
          {
            success: false,
            error: "endTime must be in HH:mm format.",
          },
          { status: 400 },
        );
      }

      if (!isValidRequestTime(startTime, endTime)) {
        return NextResponse.json(
          {
            success: false,
            error:
              "Invalid time range. Same time is not allowed, and overnight requests must start at 18:00 or later.",
          },
          { status: 400 },
        );
      }
    }

    if (!reason) {
      return NextResponse.json(
        { success: false, error: "reason is required." },
        { status: 400 },
      );
    }

    const employeeRows = await query<EmployeeOrganizationRow[]>(
      `
        SELECT
          u.id AS user_id,
          u.employee_no,
          eo.manager_id,
          manager.employee_no AS manager_employee_no,
          manager.name_en AS manager_name_en,
          manager.name_cn AS manager_name_cn,
          eo.employment_status

        FROM users u

        LEFT JOIN employee_organization eo
          ON eo.user_id = u.id

        LEFT JOIN users manager
          ON manager.id = eo.manager_id

        WHERE u.employee_no = ?
          AND u.employee_no <> 'SUPERADMIN'
        LIMIT 1
      `,
      [employeeNo],
    );

    if (!employeeRows.length) {
      return NextResponse.json(
        {
          success: false,
          error: `Employee ${employeeNo} was not found.`,
        },
        { status: 404 },
      );
    }

    const employee = employeeRows[0];

    if (employee.employment_status && employee.employment_status !== "Active") {
      return NextResponse.json(
        {
          success: false,
          error: `Employee ${employeeNo} is not Active.`,
        },
        { status: 409 },
      );
    }

    const createScope = await resolveLeaveScope(gate.account);
    if (!canTargetEmployee(createScope, employeeNo)) {
      return leaveForbiddenResponse();
    }

    if (requestType === "AL") {
      if (!startTime || !endTime) {
        return NextResponse.json(
          { success: false, error: "startTime must be in HH:mm format." },
          { status: 400 },
        );
      }
      const denied = await assertAnnualLeaveAllowed({
        employeeNo,
        requestDate: date,
        startTime,
        endTime,
      });
      if (denied) return denied;
    }

    const duplicatePending = await query<{ id: number }[]>(
      `
        SELECT id
        FROM attendance_leave_pending
        WHERE employee_no = ?
          AND request_date = ?
        LIMIT 1
      `,
      [employeeNo, date],
    );

    if (duplicatePending.length) {
      return NextResponse.json(
        {
          success: false,
          error:
            "A Pending leave / permission request already exists for this employee and date.",
        },
        { status: 409 },
      );
    }

    await suppressLogsCenter(() =>
      execute(
      `
        INSERT INTO attendance_leave_pending (
          employee_no,
          request_date,
          request_type,
          oa_number,
          no_attendance_type,
          start_time,
          end_time,
          reason,
          created_by
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        employeeNo,
        date,
        requestType,
        oaNumber,
        requestType === "NO_ATTENDANCE" ? noAttendanceType : null,
        requestType === "NO_ATTENDANCE" ? null : startTime,
        requestType === "NO_ATTENDANCE" ? null : endTime,
        reason,
        createdBy || employeeNo,
      ],
      ),
    );

    const savedRows = await query<LeaveRequestRow[]>(
      `
        SELECT
          id,
          employee_no,
          request_date,
          request_type,
          start_time,
          end_time,
          reason,
          'Pending' AS status,
          oa_number,
          no_attendance_type,
          created_by,
          NULL AS approved_by,
          NULL AS approved_at,
          created_at,
          updated_at
        FROM attendance_leave_pending
        WHERE employee_no = ?
          AND request_date = ?
        ORDER BY id DESC
        LIMIT 1
      `,
      [employeeNo, date],
    );

    const saved = savedRows[0];

    if (!saved) {
      return NextResponse.json(
        {
          success: false,
          error: "Pending leave request was inserted but could not be read back.",
        },
        { status: 500 },
      );
    }

    const names = await leaveNames(saved.employee_no);
    await recordOrganization(leaveSubmitEvent(leaveRemark(saved, names)));
    await notifyLeaveRequest("submitted", saved);

    return NextResponse.json(
      {
        success: true,
        message: "Leave / permission request created and is Pending approval.",
        data: {
          ...saved,
          source: "pending" as const,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("POST /api/organization/attendance/leave failed:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Failed to create leave request.",
      },
      { status: 500 },
    );
  }
}

/* =========================================================
   PATCH
   - Edit Pending request
   - Approve / Reject Pending request
   - Update OA Number on Approved final request
   ========================================================= */

export async function PATCH(request: NextRequest) {
  const gate = await requirePermission(PERMISSIONS.organizationAttendanceManage);
  if (gate instanceof NextResponse) return gate;

  try {
    const body = (await request.json()) as {
      id?: unknown;
      source?: unknown;
      status?: unknown;
      approvedBy?: unknown;
      oaNumber?: unknown;
      rejectionReason?: unknown;

      employeeNo?: unknown;
      date?: unknown;
      requestType?: unknown;
      noAttendanceType?: unknown;
      startTime?: unknown;
      endTime?: unknown;
      reason?: unknown;
      updatedBy?: unknown;
    };

    const id = Number(body.id);
    const source = String(body.source ?? "").trim();
    const status = String(body.status ?? "").trim();
    const approvedBy = String(body.approvedBy ?? "").trim();
    const rejectionReason = String(body.rejectionReason ?? "").trim();

    const hasOaNumber = Object.prototype.hasOwnProperty.call(body, "oaNumber");
    const oaNumber =
      body.oaNumber === null || body.oaNumber === undefined
        ? ""
        : String(body.oaNumber).trim();

    const hasEditFields =
      Object.prototype.hasOwnProperty.call(body, "employeeNo") ||
      Object.prototype.hasOwnProperty.call(body, "date") ||
      Object.prototype.hasOwnProperty.call(body, "requestType") ||
      Object.prototype.hasOwnProperty.call(body, "noAttendanceType") ||
      Object.prototype.hasOwnProperty.call(body, "startTime") ||
      Object.prototype.hasOwnProperty.call(body, "endTime") ||
      Object.prototype.hasOwnProperty.call(body, "reason");

    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json(
        {
          success: false,
          error: "id must be a valid request id.",
        },
        { status: 400 },
      );
    }

    /* ---------------------------------------------------------
       1. EDIT PENDING
       --------------------------------------------------------- */
    if (hasEditFields) {
      if (source !== "pending") {
        return NextResponse.json(
          {
            success: false,
            error: "Only Pending requests can be edited.",
          },
          { status: 409 },
        );
      }

      if (status || approvedBy || hasOaNumber) {
        return NextResponse.json(
          {
            success: false,
            error:
              "Pending edit must only contain source, id, and leave request fields.",
          },
          { status: 400 },
        );
      }

      const employeeNo = String(body.employeeNo ?? "").trim();
      const date = String(body.date ?? "").trim();
      const requestType = String(body.requestType ?? "").trim();
      const noAttendanceTypeRaw = body.noAttendanceType;
      const noAttendanceType =
        noAttendanceTypeRaw === undefined || noAttendanceTypeRaw === null
          ? null
          : String(noAttendanceTypeRaw).trim();
      const startTime = normalizeTime(body.startTime);
      const endTime = normalizeTime(body.endTime);
      const reason = String(body.reason ?? "").trim();

      if (!employeeNo) {
        return NextResponse.json(
          { success: false, error: "employeeNo is required." },
          { status: 400 },
        );
      }

      if (!isValidDate(date)) {
        return NextResponse.json(
          { success: false, error: "date must be in YYYY-MM-DD format." },
          { status: 400 },
        );
      }

      if (!isLeaveType(requestType)) {
        return NextResponse.json(
          {
            success: false,
            error:
              "requestType must be AL, MC, UPL, OT, ALPA, or NO_ATTENDANCE.",
          },
          { status: 400 },
        );
      }

      if (requestType === "NO_ATTENDANCE") {
        if (!isNoAttendanceType(noAttendanceType)) {
          return NextResponse.json(
            {
              success: false,
              error:
                "noAttendanceType must be NO_CHECK_IN, NO_CHECK_OUT, or NO_CHECK_IN_OUT when requestType is NO_ATTENDANCE.",
            },
            { status: 400 },
          );
        }
      } else if (noAttendanceType) {
        return NextResponse.json(
          {
            success: false,
            error: "noAttendanceType is only allowed for NO_ATTENDANCE requests.",
          },
          { status: 400 },
        );
      }

      if (requestType !== "NO_ATTENDANCE") {
        if (!startTime || !endTime) {
          return NextResponse.json(
            {
              success: false,
              error: "startTime and endTime must be in HH:mm format.",
            },
            { status: 400 },
          );
        }

        if (!isValidRequestTime(startTime, endTime)) {
          return NextResponse.json(
            {
              success: false,
              error:
                "Invalid time range. Same time is not allowed, and overnight requests must start at 18:00 or later.",
            },
            { status: 400 },
          );
        }
      }

      if (!reason) {
        return NextResponse.json(
          { success: false, error: "reason is required." },
          { status: 400 },
        );
      }

      const employeeRows = await query<EmployeeOrganizationRow[]>(
        `
          SELECT
            u.id AS user_id,
            u.employee_no,
            eo.manager_id,
            manager.employee_no AS manager_employee_no,
            manager.name_en AS manager_name_en,
            manager.name_cn AS manager_name_cn,
            eo.employment_status
          FROM users u
          LEFT JOIN employee_organization eo
            ON eo.user_id = u.id
          LEFT JOIN users manager
            ON manager.id = eo.manager_id
          WHERE u.employee_no = ?
            AND u.employee_no <> 'SUPERADMIN'
          LIMIT 1
        `,
        [employeeNo],
      );

      if (!employeeRows.length) {
        return NextResponse.json(
          {
            success: false,
            error: `Employee ${employeeNo} was not found.`,
          },
          { status: 404 },
        );
      }

      if (
        employeeRows[0].employment_status &&
        employeeRows[0].employment_status !== "Active"
      ) {
        return NextResponse.json(
          {
            success: false,
            error: `Employee ${employeeNo} is not Active.`,
          },
          { status: 409 },
        );
      }

      const existingPendingRows = await query<
        {
          id: number;
          employee_no: string;
          request_date: string;
          request_type: LeaveType;
          start_time: string | null;
          end_time: string | null;
          reason: string | null;
          no_attendance_type: NoAttendanceType | null;
        }[]
      >(
        `
          SELECT
            id,
            employee_no,
            request_date,
            request_type,
            start_time,
            end_time,
            reason,
            no_attendance_type
          FROM attendance_leave_pending
          WHERE id = ?
          LIMIT 1
        `,
        [id],
      );

      if (!existingPendingRows.length) {
        return NextResponse.json(
          {
            success: false,
            error: `Pending leave request ${id} was not found.`,
          },
          { status: 404 },
        );
      }

      const previousPending = existingPendingRows[0];

      const duplicateRows = await query<{ id: number }[]>(
        `
          SELECT id
          FROM attendance_leave_pending
          WHERE employee_no = ?
            AND request_date = ?
            AND id <> ?
          LIMIT 1
        `,
        [employeeNo, date, id],
      );

      if (duplicateRows.length) {
        return NextResponse.json(
          {
            success: false,
            error:
              "Another Pending leave / permission request already exists for this employee and date.",
          },
          { status: 409 },
        );
      }

      const editScope = await resolveLeaveScope(gate.account);
      if (
        !canTargetEmployee(editScope, employeeNo) ||
        !canTargetEmployee(editScope, previousPending.employee_no)
      ) {
        return leaveForbiddenResponse();
      }

      if (requestType === "AL") {
        if (!startTime || !endTime) {
          return NextResponse.json(
            { success: false, error: "startTime must be in HH:mm format." },
            { status: 400 },
          );
        }
        const denied = await assertAnnualLeaveAllowed({
          employeeNo,
          requestDate: date,
          startTime,
          endTime,
          excludePendingId: id,
        });
        if (denied) return denied;
      }

      await suppressLogsCenter(() =>
        execute(
          `
          UPDATE attendance_leave_pending
          SET
            employee_no = ?,
            request_date = ?,
            request_type = ?,
            no_attendance_type = ?,
            start_time = ?,
            end_time = ?,
            reason = ?
          WHERE id = ?
        `,
          [
            employeeNo,
            date,
            requestType,
            requestType === "NO_ATTENDANCE" ? noAttendanceType : null,
            requestType === "NO_ATTENDANCE" ? null : startTime,
            requestType === "NO_ATTENDANCE" ? null : endTime,
            reason,
            id,
          ],
        ),
      );

      const savedRows = await query<LeaveRequestRow[]>(
        `
          SELECT
            id,
            employee_no,
            request_date,
            request_type,
            start_time,
            end_time,
            reason,
            'Pending' AS status,
            oa_number,
            no_attendance_type,
            created_by,
            NULL AS approved_by,
            NULL AS approved_at,
            created_at,
            updated_at
          FROM attendance_leave_pending
          WHERE id = ?
          LIMIT 1
        `,
        [id],
      );

      const saved = savedRows[0];

      if (!saved) {
        return NextResponse.json(
          {
            success: false,
            error: "Pending leave request was updated but could not be read back.",
          },
          { status: 500 },
        );
      }

      const names = await leaveNames(saved.employee_no);
      await recordOrganization(
        leaveEditEvent(
          {
            employeeNo: previousPending.employee_no,
            date: String(previousPending.request_date),
            type: previousPending.request_type,
            startTime: previousPending.start_time,
            endTime: previousPending.end_time,
            noAttendanceType: previousPending.no_attendance_type,
            reason: previousPending.reason,
          },
          leaveRemark(saved, names),
        ),
      );

      return NextResponse.json({
        success: true,
        message: "Pending leave / permission request updated successfully.",
        data: {
          ...saved,
          source: "pending" as const,
        },
      });
    }

    /* ---------------------------------------------------------
       2. OA NUMBER UPDATE ON FINAL APPROVED REQUEST
       --------------------------------------------------------- */
    if (hasOaNumber) {
      if (source && source !== "final") {
        return NextResponse.json(
          {
            success: false,
            error: "OA Number can only be updated for final requests.",
          },
          { status: 400 },
        );
      }

      if (status || approvedBy) {
        return NextResponse.json(
          {
            success: false,
            error: "OA Number update must only contain id, source, and oaNumber.",
          },
          { status: 400 },
        );
      }

      const oaRows = await query<
        {
          id: number;
          status: LeaveStatus;
          employee_no: string;
          request_date: string;
          request_type: LeaveType;
          start_time: string | null;
          end_time: string | null;
          no_attendance_type: NoAttendanceType | null;
          oa_number: string | null;
        }[]
      >(
        `
          SELECT
            id,
            status,
            employee_no,
            request_date,
            request_type,
            start_time,
            end_time,
            no_attendance_type,
            oa_number
          FROM attendance_leave_requests
          WHERE id = ?
          LIMIT 1
        `,
        [id],
      );

      const existingOa = oaRows[0];

      if (!existingOa) {
        return NextResponse.json(
          {
            success: false,
            error: `Leave request ${id} was not found.`,
          },
          { status: 404 },
        );
      }

      if (existingOa.status !== "Approved") {
        return NextResponse.json(
          {
            success: false,
            error:
              "Number OA can only be updated after the request is Approved.",
          },
          { status: 409 },
        );
      }

      if (oaNumber.length > 100) {
        return NextResponse.json(
          {
            success: false,
            error: "Number OA must not exceed 100 characters.",
          },
          { status: 400 },
        );
      }

      await suppressLogsCenter(() =>
        execute(
          `
          UPDATE attendance_leave_requests
          SET oa_number = ?
          WHERE id = ?
            AND status = 'Approved'
        `,
          [oaNumber || null, id],
        ),
      );

      const savedOaRows = await query<LeaveRequestRow[]>(
        `
          SELECT
            id,
            employee_no,
            request_date,
            request_type,
            start_time,
            end_time,
            reason,
            status,
            oa_number,
            no_attendance_type,
            created_by,
            approved_by,
            approved_at,
            created_at,
            updated_at
          FROM attendance_leave_requests
          WHERE id = ?
          LIMIT 1
        `,
        [id],
      );

      const savedOa = savedOaRows[0];

      if (!savedOa) {
        return NextResponse.json(
          {
            success: false,
            error: "OA Number was updated but could not be read back.",
          },
          { status: 500 },
        );
      }

      const names = await leaveNames(savedOa.employee_no);
      await recordOrganization(
        leaveOaEvent(
          leaveRemark(savedOa, names),
          existingOa.oa_number,
          savedOa.oa_number,
        ),
      );

      return NextResponse.json({
        success: true,
        message: "Number OA updated successfully.",
        data: {
          ...savedOa,
          source: "final" as const,
        },
      });
    }

    /* ---------------------------------------------------------
       3. APPROVE / REJECT
       --------------------------------------------------------- */
    if (status !== "Approved" && status !== "Rejected") {
      return NextResponse.json(
        {
          success: false,
          error: "status must be Approved or Rejected.",
        },
        { status: 400 },
      );
    }

    if (!approvedBy) {
      return NextResponse.json(
        {
          success: false,
          error: "approvedBy is required.",
        },
        { status: 400 },
      );
    }

    if (status === "Rejected" && !rejectionReason) {
      return NextResponse.json(
        {
          success: false,
          error: "rejectionReason is required when rejecting a request.",
        },
        { status: 400 },
      );
    }

    if (source && source !== "pending") {
      return NextResponse.json(
        {
          success: false,
          error: "Only Pending requests can be Approved or Rejected.",
        },
        { status: 409 },
      );
    }

    const requestRows = await query<
      {
        id: number;
        employee_no: string;
        request_date: string;
        request_type: LeaveType;
        start_time: string | null;
        end_time: string | null;
        reason: string | null;
        oa_number: string | null;
        no_attendance_type: NoAttendanceType | null;
        created_by: string | null;
        created_at: string;
        updated_at: string;
        employee_user_id: number;
        manager_id: number | null;
        manager_employee_no: string | null;
        manager_name_en: string | null;
        manager_name_cn: string | null;
      }[]
    >(
      `
        SELECT
          p.id,
          p.employee_no,
          p.request_date,
          p.request_type,
          p.start_time,
          p.end_time,
          p.reason,
          p.oa_number,
          p.no_attendance_type,
          p.created_by,
          p.created_at,
          p.updated_at,

          u.id AS employee_user_id,
          eo.manager_id,
          manager.employee_no AS manager_employee_no,
          manager.name_en AS manager_name_en,
          manager.name_cn AS manager_name_cn
        FROM attendance_leave_pending p

        INNER JOIN users u
          ON u.employee_no = p.employee_no

        LEFT JOIN (
          SELECT user_id, MAX(manager_id) AS manager_id
          FROM employee_organization
          GROUP BY user_id
        ) eo
          ON eo.user_id = u.id

        LEFT JOIN users manager
        ON manager.id = eo.manager_id

        WHERE p.id = ?
        LIMIT 1
      `,
      [id],
    );

    const existing = requestRows[0];

    if (!existing) {
      return NextResponse.json(
        {
          success: false,
          error: `Pending leave request ${id} was not found.`,
        },
        { status: 404 },
      );
    }

    /*
     * Approval stops at Supervisor.
     * Technician -> Staff in the same division.
     * Staff -> Supervisor.
     * Only a Supervisor may approve their own request.
     */
    const approverRows = await query<
      {
        id: number;
        employee_no: string;
        employment_status: string | null;
      }[]
    >(
      `
        SELECT
          users.id AS id,
          users.employee_no,
          employee_organization.employment_status
        FROM users
        LEFT JOIN employee_organization
          ON employee_organization.user_id = users.id
        WHERE users.employee_no = ?
          AND users.employee_no <> 'SUPERADMIN'
        LIMIT 1
      `,
      [approvedBy],
    );

    const approver = approverRows[0];

    if (!approver) {
      return NextResponse.json(
        {
          success: false,
          error: "Approver account was not found.",
        },
        { status: 403 },
      );
    }

    if (
      approver.employment_status &&
      approver.employment_status !== "Active"
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Approver account is not Active.",
        },
        { status: 403 },
      );
    }

    const members = await loadOrganizationMembers();
    const requester = members.find((member) => member.userId === existing.employee_user_id);
    const approverMember = members.find((member) => member.userId === approver.id);
    const expectedManagerId = requester
      ? resolveLeaveApproverUserId(requester, members)
      : null;

    const isSelfApproval =
      requester != null &&
      approverMember != null &&
      requester.userId === approverMember.userId &&
      isSupervisorPosition(requester.positionNameEn);

    const isDirectManager =
      requester != null &&
      approverMember != null &&
      requester.userId !== approverMember.userId &&
      expectedManagerId === approverMember.userId;

    if (!isSelfApproval && !isDirectManager) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Only the employee's supervisor can approve or reject this request, " +
            "or a Supervisor may approve their own request.",
        },
        { status: 403 },
      );
    }

    /*
     * Move the request from Pending to the final/history table.
     *
     * We intentionally do not read insertId from conn.execute() here,
     * because the project's db wrapper exposes QueryResult as a union type.
     * After the transaction commits, the final row is read back by the
     * request's employee/date/status and newest id.
     */
    /*
     * APPROVED:
     * Move the Pending request into the final leave table.
     *
     * REJECTED:
     * Do NOT insert into attendance_leave_requests.
     * Just remove the Pending request.
     */
    /*
     * APPROVED:
     * Move the Pending request into attendance_leave_requests.
     *
     * REJECTED:
     * Move the Pending request into attendance_leave_history, then remove it
     * from attendance_leave_pending.
     */
    if (status === "Rejected") {
      await suppressLogsCenter(() => withTransaction(async (conn) => {
        await conn.execute(
          `
            INSERT INTO attendance_leave_history (
              employee_no,
              request_date,
              request_type,
              oa_number,
              no_attendance_type,
              start_time,
              end_time,
              reason,
              rejection_reason,
              created_by,
              status,
              rejected_by,
              rejected_at,
              created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Rejected', ?, CURRENT_TIMESTAMP, ?)
          `,
          [
            existing.employee_no,
            existing.request_date,
            existing.request_type,
            existing.oa_number,
            existing.no_attendance_type,
            existing.start_time,
            existing.end_time,
            existing.reason ?? "",
            rejectionReason,
            existing.created_by ?? existing.employee_no,
            approvedBy,
            existing.created_at,
          ],
        );

        await conn.execute(
          `
            DELETE FROM attendance_leave_pending
            WHERE id = ?
          `,
          [id],
        );
      }));

      const names = await leaveNames(existing.employee_no);
      await recordOrganization(
        leaveStatusEvent(
          leaveRemark(
            {
              ...existing,
              reason: rejectionReason
                ? `${existing.reason ?? ""}${existing.reason ? " | " : ""}Reject: ${rejectionReason}`
                : existing.reason,
            },
            names,
          ),
          "Pending",
          "Rejected",
        ),
      );

      await notifyLeaveRequest(
        "rejected",
        {
          id: existing.id,
          source: "history",
          employee_no: existing.employee_no,
          request_date: existing.request_date,
          request_type: existing.request_type,
          start_time: existing.start_time,
          end_time: existing.end_time,
          reason: existing.reason,
          status: "Rejected",
          oa_number: existing.oa_number,
          no_attendance_type: existing.no_attendance_type,
          created_by: existing.created_by,
          approved_by: approvedBy,
          approved_at: null,
          created_at: existing.created_at,
          updated_at: existing.updated_at,
        },
        { rejectionReason },
      );

      return NextResponse.json({
        success: true,
        message: "Leave / permission request rejected and saved to history successfully.",
        data: null,
        source: "history" as const,
        id,
        status: "Rejected" as const,
      });
    }


    await suppressLogsCenter(() => withTransaction(async (conn) => {
      await conn.execute(
        `
          INSERT INTO attendance_leave_requests (
            employee_no,
            request_date,
            request_type,
            oa_number,
            no_attendance_type,
            start_time,
            end_time,
            reason,
            status,
            created_by,
            approved_by,
            approved_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Approved', ?, ?, CURRENT_TIMESTAMP)
        `,
        [
          existing.employee_no,
          existing.request_date,
          existing.request_type,
          existing.oa_number,
          existing.no_attendance_type,
          existing.start_time,
          existing.end_time,
          existing.reason,
          existing.created_by,
          approvedBy,
        ],
      );

      await conn.execute(
        `
          DELETE FROM attendance_leave_pending
          WHERE id = ?
        `,
        [id],
      );
    }));

    const savedRows = await query<LeaveRequestRow[]>(
      `
        SELECT
          id,
          employee_no,
          request_date,
          request_type,
          start_time,
          end_time,
          reason,
          status,
          oa_number,
          no_attendance_type,
          created_by,
          approved_by,
          approved_at,
          created_at,
          updated_at
        FROM attendance_leave_requests
        WHERE employee_no = ?
          AND request_date = ?
          AND status = 'Approved'
        ORDER BY id DESC
        LIMIT 1
      `,
      [existing.employee_no, existing.request_date],
    );

    const saved = savedRows[0];

    if (!saved) {
      return NextResponse.json(
        {
          success: false,
          error: "Leave request was approved but could not be read back.",
        },
        { status: 500 },
      );
    }

    // Automatically synchronize the approved OA into attendance_daily.
    await syncSingleAttendanceDaily({
      employeeNo: saved.employee_no,
      attendanceDate: String(saved.request_date).slice(0, 10),
      leaveRequestId: saved.id,
      requestType: saved.request_type,
    });

    const names = await leaveNames(saved.employee_no);
    await recordOrganization(
      leaveStatusEvent(leaveRemark(saved, names), "Pending", "Approved"),
    );
    await notifyLeaveRequest("approved", saved);

    return NextResponse.json({
      success: true,
      message:
        "Leave / permission request approved and attendance daily synchronized successfully.",
      data: {
        ...saved,
        source: "final" as const,
      },
    });
  } catch (error) {
    console.error("PATCH /api/organization/attendance/leave failed:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Failed to update leave request.",
      },
      { status: 500 },
    );
  }
}

/* =========================================================
   DELETE
   Only Pending requests can be deleted.
   ========================================================= */

export async function DELETE(request: NextRequest) {
  const gate = await requirePermission(PERMISSIONS.organizationAttendanceManage);
  if (gate instanceof NextResponse) return gate;

  try {
    const body = (await request.json()) as {
      id?: unknown;
      source?: unknown;
    };

    const id = Number(body.id);
    const source = String(body.source ?? "pending").trim();

    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json(
        {
          success: false,
          error: "id must be a valid request id.",
        },
        { status: 400 },
      );
    }

    if (source !== "pending") {
      return NextResponse.json(
        {
          success: false,
          error: "Only Pending requests can be deleted.",
        },
        { status: 409 },
      );
    }

    const existingRows = await query<
      {
        id: number;
        employee_no: string;
        request_date: string;
        request_type: LeaveType;
        start_time: string | null;
        end_time: string | null;
        reason: string | null;
        no_attendance_type: NoAttendanceType | null;
      }[]
    >(
      `
        SELECT
          id,
          employee_no,
          request_date,
          request_type,
          start_time,
          end_time,
          reason,
          no_attendance_type
        FROM attendance_leave_pending
        WHERE id = ?
        LIMIT 1
      `,
      [id],
    );

    const existing = existingRows[0];

    if (!existing) {
      return NextResponse.json(
        {
          success: false,
          error: `Pending leave request ${id} was not found.`,
        },
        { status: 404 },
      );
    }

    await suppressLogsCenter(() =>
      execute(
        `
        DELETE FROM attendance_leave_pending
        WHERE id = ?
      `,
        [id],
      ),
    );

    const names = await leaveNames(existing.employee_no);
    await recordOrganization(leaveCancelEvent(leaveRemark(existing, names)));

    return NextResponse.json({
      success: true,
      message: "Pending leave / permission request deleted successfully.",
      id,
      source: "pending" as const,
    });
  } catch (error) {
    console.error("DELETE /api/organization/attendance/leave failed:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Failed to delete leave request.",
      },
      { status: 500 },
    );
  }
}
