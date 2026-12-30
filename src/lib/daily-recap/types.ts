export type DailyRecapMode = "daily" | "monthly";

export type DailyRecapAlertModule =
  | "itsm"
  | "daily"
  | "sparepart"
  | "attendance"
  | "safety"
  | "report"
  | "training";

export type DailyRecapAlert = {
  module: DailyRecapAlertModule;
  severity: "danger" | "warning";
  labelEn: string;
  labelCn: string;
  value: string;
};

export type DailyRecapBarPoint = {
  /** Bucket key e.g. "W1".."W5" or "2026-07".."2026-12" */
  key: string;
  /** Primary x-axis label e.g. "W1" or "Jul" */
  label: string;
  /** Subtle secondary label e.g. "1–7" or "7月" */
  sublabel: string;
  value: number;
  /** Optional paired series value (e.g. Sparepart Stock In alongside Out) */
  secondaryValue?: number;
  /** True for the active week (daily) or target closing month (monthly) */
  isCurrent: boolean;
};

export type DailyRecapItsm = {
  /** MTD (daily) or full-month (monthly) total tickets */
  mtdTotal: number;
  /** MTD or full-month closed/resolved tickets */
  mtdClosed: number;
  /** Yesterday's new tickets (daily mode) */
  dayTotal: number;
  /** Real-time active open tickets across DB */
  activeOpenTotal: number;
  /** Month-over-month % change vs previous month (monthly mode) */
  momPct: number | null;
  /** W1..W5 weekly breakdown (daily) or 6-month trend (monthly) */
  trendMonthly: DailyRecapBarPoint[];
};

export type DailyRecapDailyOperation = {
  /** MTD or full-month total records */
  mtdTotal: number;
  /** MTD or full-month completed records */
  mtdCompleted: number;
  /** Yesterday's records (daily mode) */
  dayTotal: number;
  /** Real-time open/pending/processing records */
  activePendingTotal: number;
  /** Month-over-month % change vs previous month (monthly mode) */
  momPct: number | null;
  /** W1..W5 weekly breakdown (daily) or 6-month trend (monthly) */
  trendMonthly: DailyRecapBarPoint[];
};

export type DailyRecapSparepart = {
  /** MTD or full-month net stock-in qty (101 - 102) */
  mtdInQty: number;
  /** MTD or full-month net stock-out qty (201 - 202) */
  mtdOutQty: number;
  /** Yesterday's net stock-in qty */
  dayInQty: number;
  /** Yesterday's net stock-out qty */
  dayOutQty: number;
  /** Real-time active/non-deleted items */
  totalItems: number;
  /** Real-time low-stock count (is_active=1, min_stock>0, stock<=min) */
  lowStockCount: number;
  /** Real-time critical stock-out items (is_active=1, min_stock>0, stock<=0) */
  zeroStockCount: number;
  /** Month-over-month % change in stock-out qty vs previous month (monthly mode) */
  momOutPct: number | null;
  /** W1..W5 or 6-month paired movement trend (value=outQty, secondaryValue=inQty) */
  trendMonthly: DailyRecapBarPoint[];
};

export type DailyRecapDivisionAttendance = {
  nameEn: string;
  nameCn: string;
  attendanceRate: number;
  employees: number;
  present: number;
  leave: number;
  absent: number;
  scored: number;
};

export type DailyRecapOrganization = {
  totalPersonnel: number;
  /** MTD or full-month attendance rate */
  attendanceRate: number;
  /** Percentage-point delta vs previous month (monthly mode), e.g. +1.5 or -0.8 */
  momRateDelta: number | null;
  /** MTD or full-month present person-days */
  presentCount: number;
  /** MTD or full-month leave person-days */
  leaveCount: number;
  /** MTD or full-month absent person-days */
  absentCount: number;
  /** Yesterday's absent headcount (used for daily alert) */
  dayAbsentCount: number;
  scoredCount: number;
  divisions: DailyRecapDivisionAttendance[];
  /** 6-month attendance rate trend (monthly mode only) */
  trend6m: DailyRecapBarPoint[];
};

export type DailyRecapSafety = {
  monthLabel: string;
  /** True when current month had 0 records yet and previous month was shown. */
  isPreviousMonth: boolean;
  safetyScore: number;
  overallCompletion: number;
  closureRate: number;
  trainingRate: number;
  caseFoundCount: number;
  /** Percentage-point delta vs previous month (monthly mode) */
  momScoreDelta: number | null;
  /** 6-month safety score trend (monthly mode) */
  trend6m: DailyRecapBarPoint[];
};

export type DailyRecapReport = {
  /** Week label (daily mode: e.g. "Week 52") or month label (monthly mode: e.g. "2026-12") */
  weekLabel: string;
  /** True when early in a new week (0/4 submitted) and last completed week is shown. */
  isPreviousWeek: boolean;
  /** Submitted areas for the week (daily) or fully submitted weeks in the month (monthly) */
  submittedCount: number;
  /** Expected areas (daily) or expected weeks in the month (monthly) */
  expectedCount: number;
  /** Total area-level reports submitted across the period (e.g. 16/16 in monthly mode) */
  submittedAreaCount: number;
  /** Total expected area-level reports across the period */
  expectedAreaCount: number;
  /** Unit label hint: "areas" in daily mode, "weeks" in monthly mode */
  unit: "areas" | "weeks";
  /** Submission completion rate (%) matching submittedCount / expectedCount */
  submissionRate: number;
  /** On-time submission rate (%) for the weekly snapshot (daily mode) */
  onTimeRate: number;
  /** Percentage-point submission rate delta vs previous month (monthly mode) */
  momSubmissionDelta: number | null;
  /** 6-month monthly report submission rate (%) trend (monthly mode) */
  trend6m: DailyRecapBarPoint[];
  pendingAreas: { nameEn: string; nameCn: string }[];
};

export type DailyRecapTrainingDivision = {
  nameEn: string;
  nameCn: string;
  sessions: number;
};

export type DailyRecapTraining = {
  monthLabel: string;
  /** MTD or full-month sessions */
  mtdSessions: number;
  /** MTD or full-month total participants */
  mtdParticipants: number;
  /** MTD or full-month unique participants */
  mtdUniqueParticipants: number;
  /** Sessions held on recapDate (yesterday) */
  daySessions: number;
  /** Rolling 7-day session count ending on recapDate (inclusive; spans month boundaries) */
  last7DaysSessions: number;
  /** Month-over-month % change in sessions vs previous month (monthly mode) */
  momPct: number | null;
  /** 6-month training session count trend (monthly mode) */
  trend6m: DailyRecapBarPoint[];
  byDivision: DailyRecapTrainingDivision[];
};

export type DailyRecapData = {
  /** "daily" = MTD + W1–W5 bars; "monthly" = Full-Month Closing + MoM + 6-Month trend */
  mode: DailyRecapMode;
  /** YYYY-MM-DD end date of the recap window (yesterday in daily, month-end in monthly). */
  recapDate: string;
  /** YYYY-MM-01 start of the month window. */
  monthStart: string;
  /** YYYY-MM label e.g. "2026-12". */
  monthLabel: string;
  /** Previous YYYY-MM label e.g. "2026-11" (for MoM labels). */
  prevMonthLabel: string;
  /** True when recapDate is the final calendar day of its month (monthly closing). */
  isMonthClosing: boolean;
  /** YYYY-MM-DD of the calendar day when recap is generated/sent. */
  sentDate: string;
  /** Formatted timestamp in operational timezone, e.g. "2026-12-30 08:00 WIB". */
  generatedAt: string;
  /** Operational week label e.g. "Week 53". */
  weekLabel: string;
  alerts: DailyRecapAlert[];
  itsm: DailyRecapItsm;
  dailyOperation: DailyRecapDailyOperation;
  sparepart: DailyRecapSparepart;
  organization: DailyRecapOrganization;
  safety: DailyRecapSafety;
  report: DailyRecapReport;
  training: DailyRecapTraining;
};
