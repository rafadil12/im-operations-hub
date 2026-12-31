import { NextResponse } from "next/server";
import { accountHasPermission, PERMISSIONS } from "@/lib/auth/access";
import type { AuthAccountPublic } from "@/lib/auth/types";
import { query } from "@/lib/db";
import { loadOrganizationMembers } from "./approvalChain";
import type { OrganizationMember } from "./approvalRules";
import { visibleLeaveEmployeeNos, type LeaveViewer } from "./leaveAccess";
import {
  annualLeaveDays,
  countedAnnualLeaveDays,
  leavePeriod,
  roundLeaveDays,
  usedAnnualLeaveDays,
  type LeaveUsage,
} from "./leaveBalance";

const LEAVE_REQUEST_TABLE = "attendance_leave_permissions_request";

export type LeaveScope = {
  scope: "all" | "limited";
  employeeNos: string[] | null;
  viewerEmployeeNo: string | null;
  people: { employeeNo: string; nameEn: string | null; nameCn: string | null }[] | null;
};

type UsageRow = {
  request_date: string;
  start_time: string | null;
  end_time: string | null;
  schedule_type: string | null;
};

function todayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function viewerFromAccount(
  account: AuthAccountPublic,
  member: OrganizationMember | undefined,
): LeaveViewer {
  return {
    canManageAll: accountHasPermission(account, PERMISSIONS.organizationLeaveManage),
    employeeNo: account.employeeId,
    userId: Number(account.id),
    positionNameEn: member?.positionNameEn ?? null,
    positionLevel: member?.positionLevel ?? null,
    divisionId: member?.divisionId ?? null,
  };
}

export async function resolveLeaveScope(account: AuthAccountPublic | null): Promise<LeaveScope> {
  if (!account) {
    return { scope: "limited", employeeNos: [], viewerEmployeeNo: null, people: [] };
  }

  const members = await loadOrganizationMembers();
  const member = members.find(
    (row) => row.userId === account.id || row.employeeNo === account.employeeId,
  );
  const visible = visibleLeaveEmployeeNos(viewerFromAccount(account, member), members);

  if (visible === "all") {
    return {
      scope: "all",
      employeeNos: null,
      viewerEmployeeNo: account.employeeId,
      people: null,
    };
  }

  const allowed = new Set(visible);
  return {
    scope: "limited",
    employeeNos: visible,
    viewerEmployeeNo: account.employeeId,
    people: members
      .filter((row) => allowed.has(row.employeeNo))
      .map((row) => ({
        employeeNo: row.employeeNo,
        nameEn: row.nameEn,
        nameCn: row.nameCn,
      })),
  };
}

export function canTargetEmployee(scope: LeaveScope, employeeNo: string): boolean {
  if (scope.scope === "all") return true;
  return scope.employeeNos?.includes(employeeNo) ?? false;
}

export function leaveEmployeeScopeSql(
  alias: string,
  employeeNos: string[] | null,
): { sql: string; params: string[] } {
  if (employeeNos == null) return { sql: "1 = 1", params: [] };
  if (employeeNos.length === 0) return { sql: "1 = 0", params: [] };
  const placeholders = employeeNos.map(() => "?").join(", ");
  return { sql: `${alias}.employee_no IN (${placeholders})`, params: [...employeeNos] };
}

async function loadJoinDate(employeeNo: string): Promise<string | null> {
  const rows = await query<{ join_date: string | null }[]>(
    `
      SELECT eo.join_date
      FROM users u
      INNER JOIN employee_organization eo
        ON eo.user_id = u.id
      WHERE u.employee_no = ?
      LIMIT 1
    `,
    [employeeNo],
  );
  const joinDate = rows[0]?.join_date;
  return joinDate ? String(joinDate).slice(0, 10) : null;
}

function mapUsageRows(rows: UsageRow[]): LeaveUsage[] {
  return rows.map((row) => {
    const requestDate = String(row.request_date).slice(0, 10);
    return {
      requestDate,
      days: countedAnnualLeaveDays(row.start_time, row.end_time, row.schedule_type, requestDate),
    };
  });
}

async function loadUsageSplit(
  employeeNo: string,
  start: string,
  end: string,
  excludePendingId?: number,
): Promise<{ pending: LeaveUsage[]; approved: LeaveUsage[] }> {
  const [pendingRows, approvedRows] = await Promise.all([
    query<UsageRow[]>(
      `
        SELECT
          r.request_date,
          r.start_time,
          r.end_time,
          (
            SELECT MAX(ss.schedule_type)
            FROM shift_schedules ss
            WHERE ss.employee_no = r.employee_no
              AND ss.schedule_date = r.request_date
          ) AS schedule_type
        FROM ${LEAVE_REQUEST_TABLE} r
        WHERE r.employee_no = ?
          AND r.request_type = 'AL'
          AND r.status = 'Pending'
          AND r.request_date >= ?
          AND r.request_date <= ?
          AND (? = 0 OR r.id <> ?)
      `,
      [employeeNo, start, end, excludePendingId ?? 0, excludePendingId ?? 0],
    ),
    query<UsageRow[]>(
      `
        SELECT
          r.request_date,
          r.start_time,
          r.end_time,
          (
            SELECT MAX(ss.schedule_type)
            FROM shift_schedules ss
            WHERE ss.employee_no = r.employee_no
              AND ss.schedule_date = r.request_date
          ) AS schedule_type
        FROM ${LEAVE_REQUEST_TABLE} r
        WHERE r.employee_no = ?
          AND r.request_type = 'AL'
          AND r.status = 'Approved'
          AND r.request_date >= ?
          AND r.request_date <= ?
      `,
      [employeeNo, start, end],
    ),
  ]);

  return {
    pending: mapUsageRows(pendingRows),
    approved: mapUsageRows(approvedRows),
  };
}

export type AnnualLeaveBalanceSummary = {
  remaining: number;
  quota: number;
  used: number;
  pending: number;
  periodStart: string | null;
  periodEnd: string | null;
};

export async function annualLeaveBalanceSummary(
  employeeNo: string,
  requestDate: string,
  excludePendingId?: number,
): Promise<AnnualLeaveBalanceSummary> {
  const joinDate = await loadJoinDate(employeeNo);
  const period = leavePeriod(joinDate, requestDate);
  if (!period) {
    return {
      remaining: 0,
      quota: 0,
      used: 0,
      pending: 0,
      periodStart: null,
      periodEnd: null,
    };
  }

  const { pending, approved } = await loadUsageSplit(
    employeeNo,
    period.start,
    period.end,
    excludePendingId,
  );
  const used = usedAnnualLeaveDays(period, approved);
  const pendingDays = usedAnnualLeaveDays(period, pending);

  return {
    remaining: roundLeaveDays(period.quota - used - pendingDays),
    quota: period.quota,
    used,
    pending: pendingDays,
    periodStart: period.start,
    periodEnd: period.end,
  };
}

export async function annualLeaveBalance(
  employeeNo: string,
  requestDate: string,
  excludePendingId?: number,
): Promise<number> {
  const summary = await annualLeaveBalanceSummary(employeeNo, requestDate, excludePendingId);
  return summary.remaining;
}

export async function assertAnnualLeaveAllowed(input: {
  employeeNo: string;
  requestDate: string;
  startTime: string;
  endTime: string;
  excludePendingId?: number;
}): Promise<NextResponse | null> {
  const scheduleRows = await query<{ schedule_type: string | null }[]>(
    `
      SELECT schedule_type
      FROM shift_schedules
      WHERE employee_no = ? AND schedule_date = ?
      ORDER BY id DESC
      LIMIT 1
    `,
    [input.employeeNo, input.requestDate],
  );
  const scheduleType = scheduleRows[0]?.schedule_type ?? null;
  const requested = annualLeaveDays(
    input.startTime,
    input.endTime,
    scheduleType,
    input.requestDate,
  );
  if (requested == null) {
    return NextResponse.json(
      {
        success: false,
        code: "leave-time-not-allowed",
        error:
          "Annual leave time must match a valid shift window (e.g. 08:00-12:00, 08:00-11:30, 13:00-17:00, 08:00-17:00, 08:00-20:00, 20:00-00:00, 00:00-08:00, 20:00-08:00).",
      },
      { status: 400 },
    );
  }

  const balance = await annualLeaveBalance(
    input.employeeNo,
    input.requestDate,
    input.excludePendingId,
  );
  if (requested > balance + 1e-9) {
    return NextResponse.json(
      {
        success: false,
        code: "insufficient-leave-balance",
        error: "Annual leave balance is not enough.",
        remaining: roundLeaveDays(balance),
        requested,
      },
      { status: 409 },
    );
  }

  return null;
}

export function leaveForbiddenResponse(
  error = "You cannot submit leave for this employee.",
): NextResponse {
  return NextResponse.json(
    {
      success: false,
      code: "leave-forbidden",
      error,
    },
    { status: 403 },
  );
}

export { todayIso };
