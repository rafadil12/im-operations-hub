import { formatDateOnly, parseDateOnly } from "@/lib/dateRange";
import { computeOrganizationOverviewMetrics } from "@/lib/organization/overviewMetrics";
import type {
  OrganizationAttendanceRow,
  OrganizationEmployeeRow,
} from "@/lib/organization/types";
import { computeReportOverviewMetrics } from "@/lib/report/overviewMetrics";
import { getWeekNumberForDate } from "@/lib/report/weekCalendar";
import { calculateSafetyMetrics } from "@/lib/safety/mapToOverview";
import type { SafetyRow } from "@/lib/safety/types";
import { LOW_STOCK_SQL } from "@/lib/sparepart/categories";
import { computeTrainingOverviewMetrics } from "@/lib/training/overviewMetrics";
import {
  build6MonthBuckets,
  buildMonthlyWeekBuckets,
  buildRecapAlerts,
  computeMomPct,
  dailyRecapClock,
  dailyRecapTimeZone,
  isReportDeadlineNear,
  isReportOverdue,
  monthBoundsForYm,
  monthWindowForDate,
  previousDateKey,
  previousYearMonth,
  scheduledRecapModeForDate,
  shiftDateKey,
  type DailyRecapClock,
} from "./helpers";
import type {
  DailyRecapBarPoint,
  DailyRecapData,
  DailyRecapDivisionAttendance,
  DailyRecapMode,
  DailyRecapTrainingDivision,
} from "./types";

export {
  build6MonthBuckets,
  buildMonthlyWeekBuckets,
  buildRecapAlerts,
  computeMomPct,
  dailyRecapClock,
  dailyRecapTimeZone,
  isReportDeadlineNear,
  isReportOverdue,
  monthBoundsForYm,
  monthWindowForDate,
  previousDateKey,
  previousYearMonth,
  scheduledRecapModeForDate,
  shiftDateKey,
  type DailyRecapClock,
};

const LEAVE_REQUEST_TABLE = "attendance_leave_permissions_request";
const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;
const YEAR_MONTH_RE = /^\d{4}-\d{2}$/;

function isItsmClosed(status: string | null): boolean {
  const s = (status ?? "").trim();
  const lower = s.toLowerCase();
  return s === "已关闭" || s === "已解决" || lower === "closed" || lower === "resolved";
}

function isItsmCancelled(status: string | null): boolean {
  const s = (status ?? "").trim();
  const lower = s.toLowerCase();
  return s === "已取消" || lower === "cancelled" || lower === "canceled";
}

function divisionCnLabel(nameEn: string): string {
  const lower = nameEn.trim().toLowerCase();
  if (lower.includes("intelligent logistics")) return "智能物流";
  if (lower === "it" || lower.includes("information technology")) return "IT";
  if (lower === "mes") return "MES";
  return nameEn;
}

type QueryFn = <T>(sql: string, params?: unknown[]) => Promise<T>;
type StatusCountRow = { status: string | null; count: number };
type DayCountRow = { day_key: string; count: number };
type MonthCountRow = { month_key: string; count: number };
type TotalCountRow = { total: number };
type NamedCountRow = { name_en: string | null; name_cn: string | null; count: number };
type SparepartMoveRow = { in_qty: number; out_qty: number };
type SparepartDayMoveRow = { day_key: string; in_qty: number; out_qty: number };
type SparepartMonthMoveRow = { month_key: string; in_qty: number; out_qty: number };
type SparepartSummaryRow = {
  total_items: number;
  low_stock: number;
  zero_stock: number;
};
type SafetyDbRow = SafetyRow & { period_type?: string | null };

async function loadItsmRecap(
  query: QueryFn,
  mode: DailyRecapMode,
  year: number,
  month: number,
  monthStart: string,
  prevMonthLabel: string,
  recapDate: string
) {
  const createdSql = `STR_TO_DATE(created_date, '%d/%m/%Y %h:%i %p')`;
  const sixMonthRange = build6MonthBuckets(year, month, new Map());

  const [mtdStatuses, trendRows, activeOpenRows] = await Promise.all([
    query<StatusCountRow[]>(
      `SELECT status, COUNT(*) AS count
       FROM itsm_requests
       WHERE ${createdSql} >= ? AND ${createdSql} < DATE_ADD(?, INTERVAL 1 DAY)
       GROUP BY status`,
      [monthStart, recapDate]
    ),
    mode === "monthly"
      ? query<MonthCountRow[]>(
          `SELECT DATE_FORMAT(${createdSql}, '%Y-%m') AS month_key, COUNT(*) AS count
           FROM itsm_requests
           WHERE ${createdSql} >= ? AND ${createdSql} < DATE_ADD(?, INTERVAL 1 DAY)
           GROUP BY DATE_FORMAT(${createdSql}, '%Y-%m')`,
          [sixMonthRange.startDate, recapDate]
        )
      : query<DayCountRow[]>(
          `SELECT DATE_FORMAT(${createdSql}, '%Y-%m-%d') AS day_key, COUNT(*) AS count
           FROM itsm_requests
           WHERE ${createdSql} >= ? AND ${createdSql} < DATE_ADD(?, INTERVAL 1 DAY)
           GROUP BY DATE_FORMAT(${createdSql}, '%Y-%m-%d')`,
          [monthStart, recapDate]
        ),
    query<StatusCountRow[]>(
      `SELECT status, COUNT(*) AS count
       FROM itsm_requests
       GROUP BY status`
    ),
  ]);

  let mtdTotal = 0;
  let mtdClosed = 0;
  for (const row of mtdStatuses) {
    const count = Number(row.count ?? 0);
    mtdTotal += count;
    if (isItsmClosed(row.status)) mtdClosed += count;
  }

  let activeOpenTotal = 0;
  for (const row of activeOpenRows) {
    const count = Number(row.count ?? 0);
    if (!isItsmClosed(row.status) && !isItsmCancelled(row.status)) {
      activeOpenTotal += count;
    }
  }

  if (mode === "monthly") {
    const monthMap = new Map(
      (trendRows as MonthCountRow[]).map((r) => [
        String(r.month_key).slice(0, 7),
        Number(r.count ?? 0),
      ])
    );
    const prevTotal = monthMap.get(prevMonthLabel) ?? 0;
    return {
      mtdTotal,
      mtdClosed,
      dayTotal: 0,
      activeOpenTotal,
      momPct: computeMomPct(mtdTotal, prevTotal),
      trendMonthly: build6MonthBuckets(year, month, monthMap).points,
    };
  }

  const dailyMap = new Map(
    (trendRows as DayCountRow[]).map((r) => [
      String(r.day_key).slice(0, 10),
      Number(r.count ?? 0),
    ])
  );
  return {
    mtdTotal,
    mtdClosed,
    dayTotal: dailyMap.get(recapDate) ?? 0,
    activeOpenTotal,
    momPct: null,
    trendMonthly: buildMonthlyWeekBuckets(recapDate, dailyMap),
  };
}

async function loadDailyOpRecap(
  query: QueryFn,
  mode: DailyRecapMode,
  year: number,
  month: number,
  monthStart: string,
  prevMonthLabel: string,
  recapDate: string
) {
  const mtdStartDt = `${monthStart} 00:00:00`;
  const endDt = `${recapDate} 23:59:59`;
  const sixMonthRange = build6MonthBuckets(year, month, new Map());

  const [byStatus, trendRows, activePendingRows] = await Promise.all([
    query<NamedCountRow[]>(
      `SELECT st.name_en, st.name_cn, COUNT(*) AS count
       FROM daily_operation_record m
       LEFT JOIN daily_operation_status st ON m.status_id = st.id
       WHERE m.deleted_at IS NULL AND m.start_time BETWEEN ? AND ?
       GROUP BY st.id, st.name_en, st.name_cn`,
      [mtdStartDt, endDt]
    ),
    mode === "monthly"
      ? query<MonthCountRow[]>(
          `SELECT DATE_FORMAT(m.start_time, '%Y-%m') AS month_key, COUNT(*) AS count
           FROM daily_operation_record m
           WHERE m.deleted_at IS NULL AND m.start_time BETWEEN ? AND ?
           GROUP BY DATE_FORMAT(m.start_time, '%Y-%m')`,
          [`${sixMonthRange.startDate} 00:00:00`, endDt]
        )
      : query<DayCountRow[]>(
          `SELECT DATE_FORMAT(m.start_time, '%Y-%m-%d') AS day_key, COUNT(*) AS count
           FROM daily_operation_record m
           WHERE m.deleted_at IS NULL AND m.start_time BETWEEN ? AND ?
           GROUP BY DATE_FORMAT(m.start_time, '%Y-%m-%d')`,
          [mtdStartDt, endDt]
        ),
    query<TotalCountRow[]>(
      `SELECT COUNT(*) AS total
       FROM daily_operation_record m
       LEFT JOIN daily_operation_status st ON m.status_id = st.id
       WHERE m.deleted_at IS NULL
         AND LOWER(TRIM(COALESCE(st.name_en, ''))) IN ('pending', 'processing', 'in progress', 'open')`
    ),
  ]);

  let mtdTotal = 0;
  let mtdCompleted = 0;
  for (const row of byStatus) {
    const count = Number(row.count ?? 0);
    mtdTotal += count;
    const statusLower = (row.name_en ?? "").trim().toLowerCase();
    if (statusLower === "completed" || statusLower === "closed" || statusLower === "done") {
      mtdCompleted += count;
    }
  }

  const activePendingTotal = Number(activePendingRows[0]?.total ?? 0);

  if (mode === "monthly") {
    const monthMap = new Map(
      (trendRows as MonthCountRow[]).map((r) => [
        String(r.month_key).slice(0, 7),
        Number(r.count ?? 0),
      ])
    );
    const prevTotal = monthMap.get(prevMonthLabel) ?? 0;
    return {
      mtdTotal,
      mtdCompleted,
      dayTotal: 0,
      activePendingTotal,
      momPct: computeMomPct(mtdTotal, prevTotal),
      trendMonthly: build6MonthBuckets(year, month, monthMap).points,
    };
  }

  const dailyMap = new Map(
    (trendRows as DayCountRow[]).map((r) => [
      String(r.day_key).slice(0, 10),
      Number(r.count ?? 0),
    ])
  );
  return {
    mtdTotal,
    mtdCompleted,
    dayTotal: dailyMap.get(recapDate) ?? 0,
    activePendingTotal,
    momPct: null,
    trendMonthly: buildMonthlyWeekBuckets(recapDate, dailyMap),
  };
}

async function loadSparepartRecap(
  query: QueryFn,
  mode: DailyRecapMode,
  year: number,
  month: number,
  monthStart: string,
  prevMonthLabel: string,
  recapDate: string
) {
  const mtdStartDt = `${monthStart} 00:00:00`;
  const dayStartDt = `${recapDate} 00:00:00`;
  const endDt = `${recapDate} 23:59:59`;
  const sixMonthRange = build6MonthBuckets(year, month, new Map());

  const [mtdMoveRows, dayMoveRows, trendMoveRows, summaryRows] = await Promise.all([
    query<SparepartMoveRow[]>(
      `SELECT
         COALESCE(SUM(CASE
           WHEN d.movement_type = '101' THEN li.qty
           WHEN d.movement_type = '102' THEN -li.qty
           ELSE 0 END), 0) AS in_qty,
         COALESCE(SUM(CASE
           WHEN d.movement_type = '201' THEN li.qty
           WHEN d.movement_type = '202' THEN -li.qty
           ELSE 0 END), 0) AS out_qty
       FROM sparepart_mat_docs d
       JOIN sparepart_mat_doc_items li ON li.doc_id = d.id
       WHERE d.posting_date >= ? AND d.posting_date <= ?`,
      [mtdStartDt, endDt]
    ),
    query<SparepartMoveRow[]>(
      `SELECT
         COALESCE(SUM(CASE
           WHEN d.movement_type = '101' THEN li.qty
           WHEN d.movement_type = '102' THEN -li.qty
           ELSE 0 END), 0) AS in_qty,
         COALESCE(SUM(CASE
           WHEN d.movement_type = '201' THEN li.qty
           WHEN d.movement_type = '202' THEN -li.qty
           ELSE 0 END), 0) AS out_qty
       FROM sparepart_mat_docs d
       JOIN sparepart_mat_doc_items li ON li.doc_id = d.id
       WHERE d.posting_date >= ? AND d.posting_date <= ?`,
      [dayStartDt, endDt]
    ),
    mode === "monthly"
      ? query<SparepartMonthMoveRow[]>(
          `SELECT
             DATE_FORMAT(d.posting_date, '%Y-%m') AS month_key,
             COALESCE(SUM(CASE
               WHEN d.movement_type = '101' THEN li.qty
               WHEN d.movement_type = '102' THEN -li.qty
               ELSE 0 END), 0) AS in_qty,
             COALESCE(SUM(CASE
               WHEN d.movement_type = '201' THEN li.qty
               WHEN d.movement_type = '202' THEN -li.qty
               ELSE 0 END), 0) AS out_qty
           FROM sparepart_mat_docs d
           JOIN sparepart_mat_doc_items li ON li.doc_id = d.id
           WHERE d.posting_date >= ? AND d.posting_date <= ?
             AND d.movement_type IN ('101', '102', '201', '202')
           GROUP BY DATE_FORMAT(d.posting_date, '%Y-%m')`,
          [`${sixMonthRange.startDate} 00:00:00`, endDt]
        )
      : query<SparepartDayMoveRow[]>(
          `SELECT
             DATE_FORMAT(d.posting_date, '%Y-%m-%d') AS day_key,
             COALESCE(SUM(CASE
               WHEN d.movement_type = '101' THEN li.qty
               WHEN d.movement_type = '102' THEN -li.qty
               ELSE 0 END), 0) AS in_qty,
             COALESCE(SUM(CASE
               WHEN d.movement_type = '201' THEN li.qty
               WHEN d.movement_type = '202' THEN -li.qty
               ELSE 0 END), 0) AS out_qty
           FROM sparepart_mat_docs d
           JOIN sparepart_mat_doc_items li ON li.doc_id = d.id
           WHERE d.posting_date >= ? AND d.posting_date <= ?
             AND d.movement_type IN ('101', '102', '201', '202')
           GROUP BY DATE_FORMAT(d.posting_date, '%Y-%m-%d')`,
          [mtdStartDt, endDt]
        ),
    query<SparepartSummaryRow[]>(
      `SELECT
         COUNT(*) AS total_items,
         SUM(CASE WHEN ${LOW_STOCK_SQL} THEN 1 ELSE 0 END) AS low_stock,
         SUM(CASE WHEN i.is_active = 1 AND i.min_stock > 0 AND i.stock_current <= 0 THEN 1 ELSE 0 END) AS zero_stock
       FROM sparepart_items i
       WHERE i.deleted_at IS NULL`
    ),
  ]);

  const mtd = mtdMoveRows[0];
  const day = dayMoveRows[0];
  const summary = summaryRows[0];
  const mtdInQty = Math.max(0, Number(mtd?.in_qty ?? 0));
  const mtdOutQty = Math.max(0, Number(mtd?.out_qty ?? 0));

  if (mode === "monthly") {
    const outMap = new Map(
      (trendMoveRows as SparepartMonthMoveRow[]).map((r) => [
        String(r.month_key).slice(0, 7),
        Math.max(0, Number(r.out_qty ?? 0)),
      ])
    );
    const inMap = new Map(
      (trendMoveRows as SparepartMonthMoveRow[]).map((r) => [
        String(r.month_key).slice(0, 7),
        Math.max(0, Number(r.in_qty ?? 0)),
      ])
    );
    const prevOut = outMap.get(prevMonthLabel) ?? 0;
    const outPoints = build6MonthBuckets(year, month, outMap).points;
    const inPoints = build6MonthBuckets(year, month, inMap).points;
    const trendMonthly: DailyRecapBarPoint[] = outPoints.map((pt, idx) => ({
      ...pt,
      secondaryValue: inPoints[idx]?.value ?? 0,
    }));

    return {
      mtdInQty,
      mtdOutQty,
      dayInQty: 0,
      dayOutQty: 0,
      totalItems: Number(summary?.total_items ?? 0),
      lowStockCount: Number(summary?.low_stock ?? 0),
      zeroStockCount: Number(summary?.zero_stock ?? 0),
      momOutPct: computeMomPct(mtdOutQty, prevOut),
      trendMonthly,
    };
  }

  const outMap = new Map(
    (trendMoveRows as SparepartDayMoveRow[]).map((r) => [
      String(r.day_key).slice(0, 10),
      Math.max(0, Number(r.out_qty ?? 0)),
    ])
  );
  const inMap = new Map(
    (trendMoveRows as SparepartDayMoveRow[]).map((r) => [
      String(r.day_key).slice(0, 10),
      Math.max(0, Number(r.in_qty ?? 0)),
    ])
  );
  const outPoints = buildMonthlyWeekBuckets(recapDate, outMap);
  const inPoints = buildMonthlyWeekBuckets(recapDate, inMap);
  const trendMonthly: DailyRecapBarPoint[] = outPoints.map((pt, idx) => ({
    ...pt,
    secondaryValue: inPoints[idx]?.value ?? 0,
  }));

  return {
    mtdInQty,
    mtdOutQty,
    dayInQty: Math.max(0, Number(day?.in_qty ?? 0)),
    dayOutQty: Math.max(0, Number(day?.out_qty ?? 0)),
    totalItems: Number(summary?.total_items ?? 0),
    lowStockCount: Number(summary?.low_stock ?? 0),
    zeroStockCount: Number(summary?.zero_stock ?? 0),
    momOutPct: null,
    trendMonthly,
  };
}

async function loadOrganizationRecap(
  query: QueryFn,
  mode: DailyRecapMode,
  year: number,
  month: number,
  monthStart: string,
  prevMonth: { monthStart: string; monthEnd: string; monthLabel: string },
  recapDate: string
) {
  const sixMonthRange = build6MonthBuckets(year, month, new Map());
  const queryStart = mode === "monthly" ? sixMonthRange.startDate : monthStart;

  const [employeeRows, attendanceRows] = await Promise.all([
    query<OrganizationEmployeeRow[]>(
      `SELECT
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
       LEFT JOIN employee_organization eo ON eo.user_id = u.id
       LEFT JOIN divisions d ON d.id = u.division_id
       LEFT JOIN positions p ON p.id = eo.position_id
       WHERE u.employee_no IS NOT NULL
         AND u.employee_no <> 'SUPERADMIN'
       ORDER BY COALESCE(u.name_en, u.name_cn, u.employee_no) ASC`
    ),
    query<OrganizationAttendanceRow[]>(
      `SELECT
         ad.employee_no,
         DATE_FORMAT(ad.attendance_date, '%Y-%m-%d') AS attendance_date,
         CASE
           WHEN ad.source = 'LEAVE' AND lr.request_type = 'ALPA' THEN 'A'
           WHEN ad.source = 'LEAVE' THEN COALESCE(lr.request_type, 'OFF')
           ELSE ad.attendance_value
         END AS attendance_value
       FROM attendance_daily ad
       LEFT JOIN ${LEAVE_REQUEST_TABLE} lr ON lr.id = ad.leave_request_id
       WHERE ad.attendance_date >= ? AND ad.attendance_date <= ?`,
      [queryStart, recapDate]
    ),
  ]);

  const mtdRows = attendanceRows.filter(
    (r) => String(r.attendance_date).slice(0, 10) >= monthStart
  );
  const mtdMetrics = computeOrganizationOverviewMetrics({
    employees: employeeRows,
    attendanceRows: mtdRows,
    startDate: monthStart,
    endDate: recapDate,
  });

  const dayRows = mtdRows.filter(
    (r) => String(r.attendance_date).slice(0, 10) === recapDate
  );
  const dayMetrics = computeOrganizationOverviewMetrics({
    employees: employeeRows,
    attendanceRows: dayRows,
    startDate: recapDate,
    endDate: recapDate,
  });

  let momRateDelta: number | null = null;
  let trend6m: DailyRecapBarPoint[] = [];

  if (mode === "monthly") {
    const rateByMonth = new Map<string, number>();
    const scoredByMonth = new Map<string, number>();

    for (const pt of sixMonthRange.points) {
      const bounds = monthBoundsForYm(pt.key);
      const monthRows = attendanceRows.filter((r) => {
        const d = String(r.attendance_date).slice(0, 10);
        return d >= bounds.monthStart && d <= bounds.monthEnd;
      });
      const m = computeOrganizationOverviewMetrics({
        employees: employeeRows,
        attendanceRows: monthRows,
        startDate: bounds.monthStart,
        endDate: bounds.monthEnd,
      });
      const scored = m.presentCount + m.onLeaveCount + m.absentCount;
      scoredByMonth.set(pt.key, scored);
      rateByMonth.set(pt.key, scored > 0 ? m.attendanceRate : 0);
    }

    trend6m = build6MonthBuckets(year, month, rateByMonth).points;

    const prevScored = scoredByMonth.get(prevMonth.monthLabel) ?? 0;
    const curScored =
      mtdMetrics.presentCount + mtdMetrics.onLeaveCount + mtdMetrics.absentCount;
    if (prevScored > 0 && curScored > 0) {
      const prevRate = rateByMonth.get(prevMonth.monthLabel) ?? 0;
      momRateDelta = Math.round((mtdMetrics.attendanceRate - prevRate) * 10) / 10;
    }
  }

  const divisions: DailyRecapDivisionAttendance[] = mtdMetrics.departmentPerformance.map(
    (item) => {
      const leave = item.leave + item.mc + item.upl;
      return {
        nameEn: item.department,
        nameCn: divisionCnLabel(item.department),
        attendanceRate: item.attendanceRate,
        employees: item.employees,
        present: item.present,
        leave,
        absent: item.absent,
        scored: item.present + leave + item.absent,
      };
    }
  );

  return {
    totalPersonnel: mtdMetrics.totalPersonel,
    attendanceRate: mtdMetrics.attendanceRate,
    momRateDelta,
    presentCount: mtdMetrics.presentCount,
    leaveCount: mtdMetrics.onLeaveCount,
    absentCount: mtdMetrics.absentCount,
    dayAbsentCount: dayMetrics.absentCount,
    scoredCount:
      mtdMetrics.presentCount + mtdMetrics.onLeaveCount + mtdMetrics.absentCount,
    divisions,
    trend6m,
  };
}

async function loadSafetyRecap(
  query: QueryFn,
  mode: DailyRecapMode,
  year: number,
  month: number,
  prevMonthLabel: string,
  recapDate: string
) {
  const currentLabel = `${year}-${String(month).padStart(2, "0")}`;

  if (mode === "monthly") {
    const sixMonthRange = build6MonthBuckets(year, month, new Map());
    const [startY, startM] = sixMonthRange.startDate.split("-").map(Number);
    const startYmInt = startY * 100 + startM;
    const endYmInt = year * 100 + month;

    const allRows = await query<SafetyDbRow[]>(
      `SELECT
         id,
         year,
         month,
         period_type,
         week,
         activity_type,
         status,
         submission_date
       FROM safety_submissions
       WHERE (year * 100 + month) BETWEEN ? AND ?
         AND period_type IN ('weekly', 'monthly')`,
      [startYmInt, endYmInt]
    );

    const scoreByMonth = new Map<string, number>();
    const hasRowsByMonth = new Map<string, boolean>();
    for (const pt of sixMonthRange.points) {
      const [py, pm] = pt.key.split("-").map(Number);
      const mRows = allRows.filter((r) => Number(r.year) === py && Number(r.month) === pm);
      hasRowsByMonth.set(pt.key, mRows.length > 0);
      if (mRows.length > 0) {
        const m = calculateSafetyMetrics(
          mRows.filter((r) => r.period_type === "weekly"),
          mRows.filter((r) => r.period_type === "monthly"),
          "en"
        );
        scoreByMonth.set(pt.key, m.safetyScore);
      } else {
        scoreByMonth.set(pt.key, 0);
      }
    }

    const curRows = allRows.filter(
      (r) => Number(r.year) === year && Number(r.month) === month
    );
    const curMetrics = calculateSafetyMetrics(
      curRows.filter((r) => r.period_type === "weekly"),
      curRows.filter((r) => r.period_type === "monthly"),
      "en"
    );
    const caseFoundCount = curRows.filter(
      (r) => String(r.status ?? "").toLowerCase() === "case_found"
    ).length;

    const momScoreDelta =
      hasRowsByMonth.get(prevMonthLabel) && curRows.length > 0
        ? Math.round(
            (curMetrics.safetyScore - (scoreByMonth.get(prevMonthLabel) ?? 0)) * 10
          ) / 10
        : null;

    return {
      monthLabel: currentLabel,
      isPreviousMonth: false,
      safetyScore: curMetrics.safetyScore,
      overallCompletion: curMetrics.overallCompletion,
      closureRate: curMetrics.closureRate,
      trainingRate: curMetrics.trainingRate,
      caseFoundCount,
      momScoreDelta,
      trend6m: build6MonthBuckets(year, month, scoreByMonth).points,
    };
  }

  const queryMonth = async (y: number, m: number) =>
    query<SafetyDbRow[]>(
      `SELECT
         id,
         year,
         month,
         period_type,
         week,
         activity_type,
         status,
         submission_date
       FROM safety_submissions
       WHERE year = ? AND month = ? AND period_type IN ('weekly', 'monthly')`,
      [y, m]
    );

  const cur = monthWindowForDate(recapDate);
  let rows = await queryMonth(cur.year, cur.month);
  let monthLabel = cur.monthLabel;
  let isPreviousMonth = false;

  if (rows.length === 0) {
    const prev = previousYearMonth(cur.year, cur.month);
    const prevRows = await queryMonth(prev.year, prev.month);
    if (prevRows.length > 0) {
      rows = prevRows;
      monthLabel = prev.monthLabel;
      isPreviousMonth = true;
    }
  }

  const metrics = calculateSafetyMetrics(
    rows.filter((r) => r.period_type === "weekly"),
    rows.filter((r) => r.period_type === "monthly"),
    "en"
  );
  const caseFoundCount = rows.filter(
    (r) => String(r.status ?? "").toLowerCase() === "case_found"
  ).length;

  return {
    monthLabel,
    isPreviousMonth,
    safetyScore: metrics.safetyScore,
    overallCompletion: metrics.overallCompletion,
    closureRate: metrics.closureRate,
    trainingRate: metrics.trainingRate,
    caseFoundCount,
    momScoreDelta: null,
    trend6m: [],
  };
}

async function loadReportRecap(
  mode: DailyRecapMode,
  year: number,
  month: number,
  monthLabel: string,
  prevMonthLabel: string,
  recapDate: string
) {
  const {
    loadReportAreas,
    loadReportLinesForOverview,
    loadReportSubmissions,
    loadReportWeeks,
  } = await import("@/lib/report/lineStore");

  const refDate = parseDateOnly(recapDate);
  const currentYear = refDate.getFullYear();
  const currentWeekNumber = getWeekNumberForDate(refDate);

  const prevDate = parseDateOnly(shiftDateKey(recapDate, -7));
  const prevYear = prevDate.getFullYear();
  const prevWeekNumber = getWeekNumberForDate(prevDate);

  const sixMonthRange = build6MonthBuckets(year, month, new Map());
  const sixMonthStartYear = Number(sixMonthRange.startDate.slice(0, 4));
  const yearsToLoad = Array.from(
    new Set(
      mode === "monthly"
        ? [currentYear, sixMonthStartYear]
        : [currentYear, prevYear]
    )
  );

  const [areas, linesByYear, submissionsByYear, weeksByYear] = await Promise.all([
    loadReportAreas(),
    Promise.all(yearsToLoad.map((y) => loadReportLinesForOverview(y))),
    Promise.all(yearsToLoad.map((y) => loadReportSubmissions({ year: y }))),
    Promise.all(yearsToLoad.map((y) => loadReportWeeks(y))),
  ]);

  const rows = linesByYear.flat();
  const submissions = submissionsByYear.flat();
  const weeks = weeksByYear.flat();

  const computeForWeek = (y: number, wn: number, asOf: Date) => {
    const selectedWeek = weeks.find((w) => w.year === y && w.weekNumber === wn) ?? null;
    const metrics = computeReportOverviewMetrics({
      year: y,
      weekNumber: wn,
      areas,
      rows,
      submissions,
      weekId: selectedWeek?.id ?? null,
      weeks: weeks.map((w) => ({ id: w.id, year: w.year, weekNumber: w.weekNumber })),
      asOf,
    });
    const submittedAreaIds = new Set(
      selectedWeek
        ? submissions
            .filter((s) => s.weekId === selectedWeek.id && s.status === "submitted")
            .map((s) => s.areaId)
        : []
    );
    const pendingAreas = areas
      .filter((area) => !submittedAreaIds.has(area.id))
      .map((area) => ({ nameEn: area.nameEn, nameCn: area.nameCn }));
    return { metrics, pendingAreas };
  };

  const current = computeForWeek(currentYear, currentWeekNumber, refDate);

  if (mode === "monthly") {
    const rateByMonth = new Map<string, number>();
    const hasMonthData = new Map<string, boolean>();

    const calcRate = (submitted: number, expected: number) =>
      expected > 0 ? Math.round((submitted / expected) * 1000) / 10 : 0;

    for (const pt of sixMonthRange.points) {
      const bounds = monthBoundsForYm(pt.key);
      const endDate = parseDateOnly(bounds.monthEnd);
      const wn = getWeekNumberForDate(endDate);
      const computed = computeForWeek(bounds.year, wn, endDate);
      const cm = computed.metrics.currentMonth;
      const submittedAreas = cm.byArea.reduce((sum, a) => sum + a.submittedWeeks, 0);
      hasMonthData.set(pt.key, cm.expectedCount > 0 && (cm.submittedCount > 0 || submittedAreas > 0));
      rateByMonth.set(pt.key, Math.round(calcRate(cm.submittedCount, cm.expectedCount)));
    }

    const cm = current.metrics.currentMonth;
    const submissionRate = calcRate(cm.submittedCount, cm.expectedCount);
    const submittedAreaCount = cm.byArea.reduce((sum, a) => sum + a.submittedWeeks, 0);
    const expectedAreaCount = cm.expectedCount * areas.length;
    const prevRate = rateByMonth.get(prevMonthLabel) ?? 0;
    const momSubmissionDelta =
      hasMonthData.get(prevMonthLabel) && cm.expectedCount > 0
        ? Math.round((submissionRate - prevRate) * 10) / 10
        : null;

    return {
      currentWeekLabel: current.metrics.weekLabel,
      report: {
        weekLabel: monthLabel,
        isPreviousWeek: false,
        submittedCount: cm.submittedCount,
        expectedCount: cm.expectedCount,
        submittedAreaCount,
        expectedAreaCount,
        unit: "weeks" as const,
        submissionRate,
        onTimeRate: submissionRate,
        momSubmissionDelta,
        trend6m: build6MonthBuckets(year, month, rateByMonth).points,
        pendingAreas: [],
      },
    };
  }

  let chosen = current;
  let isPreviousWeek = false;
  if (current.metrics.submittedCount === 0 && !isReportDeadlineNear(recapDate)) {
    const previous = computeForWeek(prevYear, prevWeekNumber, prevDate);
    if (previous.metrics.submittedCount > 0) {
      chosen = previous;
      isPreviousWeek = true;
    }
  }

  const dailySubmissionRate =
    chosen.metrics.expectedCount > 0
      ? Math.round((chosen.metrics.submittedCount / chosen.metrics.expectedCount) * 1000) / 10
      : 0;

  return {
    currentWeekLabel: current.metrics.weekLabel,
    report: {
      weekLabel: chosen.metrics.weekLabel,
      isPreviousWeek,
      submittedCount: chosen.metrics.submittedCount,
      expectedCount: chosen.metrics.expectedCount,
      submittedAreaCount: chosen.metrics.submittedCount,
      expectedAreaCount: chosen.metrics.expectedCount,
      unit: "areas" as const,
      submissionRate: dailySubmissionRate,
      onTimeRate: chosen.metrics.onTimeRate.value,
      momSubmissionDelta: null,
      trend6m: [],
      pendingAreas: chosen.pendingAreas,
    },
  };
}

async function loadTrainingRecap(
  mode: DailyRecapMode,
  year: number,
  month: number,
  monthStart: string,
  monthLabel: string,
  prevMonthLabel: string,
  recapDate: string
) {
  const { loadTrainingDivisions, loadTrainingSessions } = await import(
    "@/lib/training/sessionStore"
  );

  const sixMonthRange = build6MonthBuckets(year, month, new Map());
  const sevenDayStart = shiftDateKey(recapDate, -6);
  const dailyQueryStart = sevenDayStart < monthStart ? sevenDayStart : monthStart;
  const queryStart = mode === "monthly" ? sixMonthRange.startDate : dailyQueryStart;

  const [allSessions, divisions] = await Promise.all([
    loadTrainingSessions({ startDate: queryStart, endDate: recapDate }),
    loadTrainingDivisions(),
  ]);

  const currentSessions = allSessions.filter((s) => s.sessionDate >= monthStart);
  const last7DaysSessions = allSessions.filter(
    (s) => s.sessionDate >= sevenDayStart && s.sessionDate <= recapDate
  ).length;
  const metrics = computeTrainingOverviewMetrics({
    sessions: currentSessions,
    divisions,
    startDate: monthStart,
    endDate: recapDate,
  });

  let trend6m: DailyRecapBarPoint[] = [];
  let momPct: number | null = null;

  if (mode === "monthly") {
    const countByMonth = new Map<string, number>();
    for (const s of allSessions) {
      const ym = s.sessionDate.slice(0, 7);
      countByMonth.set(ym, (countByMonth.get(ym) ?? 0) + 1);
    }
    trend6m = build6MonthBuckets(year, month, countByMonth).points;
    momPct = computeMomPct(metrics.totalSessions, countByMonth.get(prevMonthLabel) ?? 0);
  }

  const daySessions = currentSessions.filter((s) => s.sessionDate === recapDate).length;
  const byDivision: DailyRecapTrainingDivision[] = metrics.byDivision
    .filter((d) => d.sessions > 0)
    .map((d) => ({
      nameEn: d.nameEn,
      nameCn: d.nameCn || divisionCnLabel(d.nameEn),
      sessions: d.sessions,
    }));

  return {
    monthLabel,
    mtdSessions: metrics.totalSessions,
    mtdParticipants: metrics.totalParticipants,
    mtdUniqueParticipants: metrics.uniqueParticipants,
    daySessions,
    last7DaysSessions,
    momPct,
    trend6m,
    byDivision,
  };
}

export async function loadDailyRecap(options?: {
  mode?: DailyRecapMode;
  recapDate?: string;
  /** Optional YYYY-MM target month when mode === "monthly" */
  month?: string;
  now?: Date;
}): Promise<DailyRecapData> {
  const { query } = await import("@/lib/db");
  const clock = dailyRecapClock(options?.now ?? new Date());
  const mode: DailyRecapMode = options?.mode ?? "daily";

  let recapDate: string;
  if (mode === "monthly" && options?.month && YEAR_MONTH_RE.test(options.month.trim())) {
    recapDate = monthBoundsForYm(options.month.trim()).monthEnd;
  } else if (options?.recapDate && DATE_ONLY_RE.test(options.recapDate.trim())) {
    recapDate = options.recapDate.trim();
    if (mode === "monthly") {
      recapDate = monthWindowForDate(recapDate).monthEnd;
    }
  } else {
    const yesterday = previousDateKey(clock.date);
    recapDate =
      mode === "monthly" ? monthWindowForDate(yesterday).monthEnd : yesterday;
  }

  const { year, month, monthStart, monthLabel, isMonthClosing } =
    monthWindowForDate(recapDate);
  const prevMonth = previousYearMonth(year, month);

  const [itsm, dailyOperation, sparepart, organization, safety, reportResult, training] =
    await Promise.all([
      loadItsmRecap(query, mode, year, month, monthStart, prevMonth.monthLabel, recapDate),
      loadDailyOpRecap(
        query,
        mode,
        year,
        month,
        monthStart,
        prevMonth.monthLabel,
        recapDate
      ),
      loadSparepartRecap(
        query,
        mode,
        year,
        month,
        monthStart,
        prevMonth.monthLabel,
        recapDate
      ),
      loadOrganizationRecap(query, mode, year, month, monthStart, prevMonth, recapDate),
      loadSafetyRecap(query, mode, year, month, prevMonth.monthLabel, recapDate),
      loadReportRecap(mode, year, month, monthLabel, prevMonth.monthLabel, recapDate),
      loadTrainingRecap(
        mode,
        year,
        month,
        monthStart,
        monthLabel,
        prevMonth.monthLabel,
        recapDate
      ),
    ]);

  const alerts = buildRecapAlerts({
    mode,
    recapDate,
    itsm,
    dailyOperation,
    sparepart,
    organization,
    safety,
    report: reportResult.report,
    training,
  });

  return {
    mode,
    recapDate,
    monthStart,
    monthLabel,
    prevMonthLabel: prevMonth.monthLabel,
    isMonthClosing,
    sentDate: clock.date,
    generatedAt: clock.formatted,
    weekLabel: reportResult.currentWeekLabel,
    alerts,
    itsm,
    dailyOperation,
    sparepart,
    organization,
    safety,
    report: reportResult.report,
    training,
  };
}

/** Convenience helper for testing date keys in local calendar. */
export function resolveDefaultRecapDate(now = new Date()): string {
  const clock = dailyRecapClock(now);
  return previousDateKey(clock.date || formatDateOnly(now));
}
