import type {
  DailyRecapAlert,
  DailyRecapBarPoint,
  DailyRecapData,
  DailyRecapMode,
} from "./types";

export type DailyRecapClock = {
  date: string;
  hour: number;
  minute: number;
  formatted: string;
};

const SHORT_MONTHS_EN = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export function dailyRecapTimeZone(): string {
  return (
    process.env.DAILY_RECAP_TIME_ZONE?.trim() ||
    process.env.ATTENDANCE_TIME_ZONE?.trim() ||
    "Asia/Jakarta"
  );
}

export function dailyRecapClock(
  now = new Date(),
  timeZone = dailyRecapTimeZone()
): DailyRecapClock {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const date = `${value.year}-${value.month}-${value.day}`;
  const tzLabel = timeZone === "Asia/Jakarta" ? "WIB" : timeZone;

  return {
    date,
    hour: Number(value.hour),
    minute: Number(value.minute),
    formatted: `${date} ${value.hour}:${value.minute} ${tzLabel}`,
  };
}

/** Shift a YYYY-MM-DD key by `deltaDays` using timezone-safe UTC calendar math. */
export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.slice(0, 10).split("-").map(Number);
  const shifted = new Date(Date.UTC(y, (m ?? 1) - 1, (d ?? 1) + deltaDays));
  const yy = shifted.getUTCFullYear();
  const mm = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(shifted.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

/** Calendar day immediately preceding a YYYY-MM-DD key. */
export function previousDateKey(dateKey: string): string {
  return shiftDateKey(dateKey, -1);
}

/** Month-to-date metadata for a YYYY-MM-DD date key. */
export function monthWindowForDate(dateKey: string): {
  year: number;
  month: number;
  monthStart: string;
  monthEnd: string;
  monthLabel: string;
  isMonthClosing: boolean;
} {
  const [year, month, day] = dateKey.slice(0, 10).split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const mm = String(month).padStart(2, "0");
  return {
    year,
    month,
    monthStart: `${year}-${mm}-01`,
    monthEnd: `${year}-${mm}-${String(lastDay).padStart(2, "0")}`,
    monthLabel: `${year}-${mm}`,
    isMonthClosing: day === lastDay,
  };
}

/** Full calendar month bounds from YYYY-MM. */
export function monthBoundsForYm(ym: string): {
  year: number;
  month: number;
  monthStart: string;
  monthEnd: string;
  monthLabel: string;
} {
  const [year, month] = ym.slice(0, 7).split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const mm = String(month).padStart(2, "0");
  return {
    year,
    month,
    monthStart: `${year}-${mm}-01`,
    monthEnd: `${year}-${mm}-${String(lastDay).padStart(2, "0")}`,
    monthLabel: `${year}-${mm}`,
  };
}

/** Previous calendar year & month (with start/end date keys). */
export function previousYearMonth(year: number, month: number): {
  year: number;
  month: number;
  monthStart: string;
  monthEnd: string;
  monthLabel: string;
} {
  const prevMonth = month === 1 ? 12 : month - 1;
  const prevYear = month === 1 ? year - 1 : year;
  const lastDay = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
  const mm = String(prevMonth).padStart(2, "0");
  return {
    year: prevYear,
    month: prevMonth,
    monthStart: `${prevYear}-${mm}-01`,
    monthEnd: `${prevYear}-${mm}-${String(lastDay).padStart(2, "0")}`,
    monthLabel: `${prevYear}-${mm}`,
  };
}

/**
 * Determine scheduled recap mode for a given calendar send date (YYYY-MM-DD):
 * - Day 1 of month -> "monthly" (closes previous full month automatically)
 * - Day 2..31 -> "daily" (MTD cumulative + W1..W5 weekly breakdown)
 */
export function scheduledRecapModeForDate(sentDateKey: string): DailyRecapMode {
  const day = Number(sentDateKey.slice(8, 10));
  return day === 1 ? "monthly" : "daily";
}

/**
 * Group a month's daily counts (1st -> recapDate) into crisp W1..W5 weekly buckets
 * so the mini chart reflects the entire MTD month and sums cleanly to the MTD total.
 */
export function buildMonthlyWeekBuckets(
  recapDate: string,
  countsByDate: Map<string, number>
): DailyRecapBarPoint[] {
  const [year, month, recapDay] = recapDate.slice(0, 10).split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const mm = String(month).padStart(2, "0");

  const ranges: { key: string; startDay: number; endDay: number }[] = [
    { key: "W1", startDay: 1, endDay: 7 },
    { key: "W2", startDay: 8, endDay: 14 },
    { key: "W3", startDay: 15, endDay: 21 },
    { key: "W4", startDay: 22, endDay: 28 },
  ];
  if (lastDay >= 29) {
    ranges.push({ key: "W5", startDay: 29, endDay: lastDay });
  }

  return ranges.map((bucket) => {
    let total = 0;
    const upper = Math.min(bucket.endDay, recapDay);
    for (let day = bucket.startDay; day <= upper; day += 1) {
      const dateKey = `${year}-${mm}-${String(day).padStart(2, "0")}`;
      total += Number(countsByDate.get(dateKey) ?? 0);
    }
    const sublabel =
      bucket.startDay === bucket.endDay
        ? String(bucket.startDay)
        : `${bucket.startDay}–${bucket.endDay}`;
    return {
      key: bucket.key,
      label: bucket.key,
      sublabel,
      value: Math.max(0, total),
      isCurrent: recapDay >= bucket.startDay && recapDay <= bucket.endDay,
    };
  });
}

/** Build 6 consecutive monthly buckets ending on (year, month) for the Monthly Recap card. */
export function build6MonthBuckets(
  year: number,
  month: number,
  countsByMonth: Map<string, number>
): { startDate: string; endDate: string; points: DailyRecapBarPoint[] } {
  const points: DailyRecapBarPoint[] = [];
  let startDate = "";
  let endDate = "";

  for (let offset = -5; offset <= 0; offset += 1) {
    const d = new Date(Date.UTC(year, month - 1 + offset, 1));
    const yy = d.getUTCFullYear();
    const mm = d.getUTCMonth() + 1;
    const key = `${yy}-${String(mm).padStart(2, "0")}`;
    if (offset === -5) startDate = `${key}-01`;
    if (offset === 0) {
      const lastDay = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
      endDate = `${key}-${String(lastDay).padStart(2, "0")}`;
    }

    points.push({
      key,
      label: SHORT_MONTHS_EN[mm - 1] ?? String(mm),
      sublabel: `${mm}月`,
      value: Math.max(0, Number(countsByMonth.get(key) ?? 0)),
      isCurrent: offset === 0,
    });
  }

  return { startDate, endDate, points };
}

/** Rounded percentage change vs previous month; null when previous is 0. */
export function computeMomPct(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

/**
 * Operational week runs Sat–Fri; recapDate is yesterday.
 * Used to decide when to show current-week progress instead of last completed week (Thu–Sat morning).
 */
export function isReportDeadlineNear(recapDate: string): boolean {
  const [y, m, d] = recapDate.slice(0, 10).split("-").map(Number);
  const dow = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1)).getUTCDay();
  return dow === 3 || dow === 4 || dow === 5;
}

/**
 * Weekly report is due Friday 23:59. On Saturday morning (recapDate = Friday, dow=5),
 * any unsubmitted area is genuinely overdue.
 */
export function isReportOverdue(recapDate: string): boolean {
  const [y, m, d] = recapDate.slice(0, 10).split("-").map(Number);
  const dow = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1)).getUTCDay();
  return dow === 5;
}

export function buildRecapAlerts(
  snapshot: Pick<
    DailyRecapData,
    | "mode"
    | "recapDate"
    | "itsm"
    | "dailyOperation"
    | "sparepart"
    | "organization"
    | "safety"
    | "report"
    | "training"
  >
): DailyRecapAlert[] {
  const alerts: DailyRecapAlert[] = [];
  const dayOfMonth = Number(snapshot.recapDate.slice(8, 10)) || 1;

  // 1. ITSM: real-time active open tickets
  if (snapshot.itsm.activeOpenTotal > 0) {
    alerts.push({
      module: "itsm",
      severity: snapshot.itsm.activeOpenTotal >= 5 ? "danger" : "warning",
      labelEn: "Open ITSM",
      labelCn: "待处理工单",
      value: String(snapshot.itsm.activeOpenTotal),
    });
  }

  // 2. Daily Ops: real-time open/processing records
  if (snapshot.dailyOperation.activePendingTotal > 0) {
    alerts.push({
      module: "daily",
      severity: snapshot.dailyOperation.activePendingTotal >= 5 ? "danger" : "warning",
      labelEn: "Open Ops",
      labelCn: "未闭环运维",
      value: String(snapshot.dailyOperation.activePendingTotal),
    });
  }

  // 3. Sparepart: high-signal critical stock-out (min_stock > 0 AND stock <= 0)
  if (snapshot.sparepart.zeroStockCount > 0) {
    alerts.push({
      module: "sparepart",
      severity: "danger",
      labelEn: "Stock-Out",
      labelCn: "关键缺货",
      value: String(snapshot.sparepart.zeroStockCount),
    });
  }

  // 4. Attendance: Absent (always immediate) + Low Rate (guarded early-month in daily mode)
  const absentCheck =
    snapshot.mode === "monthly"
      ? snapshot.organization.absentCount
      : snapshot.organization.dayAbsentCount;
  if (absentCheck > 0) {
    alerts.push({
      module: "attendance",
      severity: "danger",
      labelEn: "Absent",
      labelCn: snapshot.mode === "monthly" ? "本月缺勤" : "昨日缺勤",
      value: String(absentCheck),
    });
  }

  const enoughAttendanceSample =
    snapshot.mode === "monthly"
      ? snapshot.organization.scoredCount > 0
      : dayOfMonth >= 5 && snapshot.organization.scoredCount >= 30;
  if (enoughAttendanceSample && snapshot.organization.attendanceRate < 90) {
    alerts.push({
      module: "attendance",
      severity: snapshot.organization.attendanceRate < 80 ? "danger" : "warning",
      labelEn: "Attendance",
      labelCn: "出勤偏低",
      value: `${snapshot.organization.attendanceRate.toFixed(1)}%`,
    });
  }

  // 5. Safety: Case Found (always immediate); Low Monthly Score (monthly closing only)
  if (snapshot.safety.caseFoundCount > 0) {
    alerts.push({
      module: "safety",
      severity: "danger",
      labelEn: "Safety Case",
      labelCn: "安全隐患",
      value: String(snapshot.safety.caseFoundCount),
    });
  } else if (
    snapshot.mode === "monthly" &&
    snapshot.safety.safetyScore > 0 &&
    snapshot.safety.safetyScore < 90
  ) {
    alerts.push({
      module: "safety",
      severity: snapshot.safety.safetyScore < 70 ? "danger" : "warning",
      labelEn: "Safety",
      labelCn: "安全评分低",
      value: `${snapshot.safety.safetyScore}%`,
    });
  }

  // 6. Report: Monthly incomplete weeks; Daily only when Friday deadline is actually missed (Sat morning)
  if (snapshot.mode === "monthly") {
    if (
      snapshot.report.expectedCount > 0 &&
      snapshot.report.submittedCount < snapshot.report.expectedCount
    ) {
      alerts.push({
        module: "report",
        severity: "warning",
        labelEn: "Report",
        labelCn: "周报未齐",
        value: `${snapshot.report.submittedCount}/${snapshot.report.expectedCount}`,
      });
    }
  } else if (
    !snapshot.report.isPreviousWeek &&
    snapshot.report.pendingAreas.length > 0 &&
    snapshot.report.expectedCount > 0 &&
    isReportOverdue(snapshot.recapDate)
  ) {
    alerts.push({
      module: "report",
      severity: "warning",
      labelEn: `Report ${snapshot.report.weekLabel.replace(/^Week\s+/i, "W")}`,
      labelCn: "周报逾期",
      value: `${snapshot.report.submittedCount}/${snapshot.report.expectedCount}`,
    });
  }

  // 7. Training: Daily checks rolling 7-day cadence (month-boundary safe); Monthly checks >= 4 sessions/mo
  if (snapshot.mode === "monthly") {
    if (snapshot.training.mtdSessions === 0) {
      alerts.push({
        module: "training",
        severity: "warning",
        labelEn: "No Training",
        labelCn: "本月无培训",
        value: "0",
      });
    } else if (snapshot.training.mtdSessions < 4) {
      alerts.push({
        module: "training",
        severity: "warning",
        labelEn: "Low Training",
        labelCn: "培训偏少",
        value: `${snapshot.training.mtdSessions}场`,
      });
    }
  } else if (snapshot.training.last7DaysSessions === 0) {
    alerts.push({
      module: "training",
      severity: "warning",
      labelEn: "No Training",
      labelCn: "近7天无培训",
      value: "0",
    });
  }

  alerts.sort((a, b) => {
    if (a.severity === b.severity) return 0;
    return a.severity === "danger" ? -1 : 1;
  });

  return alerts;
}
