import { afterEach, describe, expect, it } from "vitest";

import {
  dailyRecapScheduleTime,
  monthlyRecapScheduleTime,
  shouldSendDailyRecap,
  shouldSendMonthlyRecap,
} from "./dailyRecapScheduler";
import { dailyRecapDashboardUrl, dailyRecapWebhookUrl } from "./dailyRecapWeCom";
import {
  build6MonthBuckets,
  buildMonthlyWeekBuckets,
  buildRecapAlerts,
  computeMomPct,
  monthWindowForDate,
  previousDateKey,
  previousYearMonth,
  scheduledRecapModeForDate,
} from "./helpers";
import { renderDailyRecapImage } from "./renderDailyRecapImage";
import type { DailyRecapData } from "./types";

function sampleRecap(overrides?: Partial<DailyRecapData>): DailyRecapData {
  const base: Omit<DailyRecapData, "alerts"> = {
    mode: "daily",
    recapDate: "2026-12-29",
    monthStart: "2026-12-01",
    monthLabel: "2026-12",
    prevMonthLabel: "2026-11",
    isMonthClosing: false,
    sentDate: "2026-12-30",
    generatedAt: "2026-12-30 08:00 WIB",
    weekLabel: "Week 53",
    itsm: {
      mtdTotal: 112,
      mtdClosed: 109,
      dayTotal: 4,
      activeOpenTotal: 3,
      momPct: null,
      trendMonthly: buildMonthlyWeekBuckets(
        "2026-12-29",
        new Map([
          ["2026-12-03", 34],
          ["2026-12-10", 29],
          ["2026-12-17", 34],
          ["2026-12-23", 15],
        ])
      ),
    },
    dailyOperation: {
      mtdTotal: 170,
      mtdCompleted: 169,
      dayTotal: 2,
      activePendingTotal: 1,
      momPct: null,
      trendMonthly: buildMonthlyWeekBuckets(
        "2026-12-29",
        new Map([
          ["2026-12-04", 35],
          ["2026-12-11", 59],
          ["2026-12-18", 35],
          ["2026-12-26", 41],
        ])
      ),
    },
    sparepart: {
      mtdInQty: 56,
      mtdOutQty: 57,
      dayInQty: 5,
      dayOutQty: 2,
      totalItems: 533,
      lowStockCount: 3,
      zeroStockCount: 1,
      momOutPct: null,
      trendMonthly: buildMonthlyWeekBuckets(
        "2026-12-29",
        new Map([
          ["2026-12-05", 13],
          ["2026-12-12", 11],
          ["2026-12-19", 12],
          ["2026-12-28", 21],
        ])
      ),
    },
    organization: {
      totalPersonnel: 11,
      attendanceRate: 92.7,
      momRateDelta: null,
      presentCount: 216,
      leaveCount: 17,
      absentCount: 0,
      dayAbsentCount: 0,
      scoredCount: 233,
      divisions: [
        {
          nameEn: "MES",
          nameCn: "MES",
          attendanceRate: 96.3,
          employees: 2,
          present: 52,
          leave: 2,
          absent: 0,
          scored: 54,
        },
        {
          nameEn: "IT",
          nameCn: "IT",
          attendanceRate: 90.0,
          employees: 2,
          present: 45,
          leave: 5,
          absent: 0,
          scored: 50,
        },
        {
          nameEn: "Intelligent Logistics",
          nameCn: "智能物流",
          attendanceRate: 92.2,
          employees: 5,
          present: 119,
          leave: 10,
          absent: 0,
          scored: 129,
        },
      ],
      trend6m: [],
    },
    safety: {
      monthLabel: "2026-12",
      isPreviousMonth: false,
      safetyScore: 100,
      overallCompletion: 100,
      closureRate: 100,
      trainingRate: 100,
      caseFoundCount: 0,
      momScoreDelta: null,
      trend6m: [],
    },
    report: {
      weekLabel: "Week 52",
      isPreviousWeek: true,
      submittedCount: 4,
      expectedCount: 4,
      submittedAreaCount: 4,
      expectedAreaCount: 4,
      unit: "areas",
      submissionRate: 100,
      onTimeRate: 100,
      momSubmissionDelta: null,
      trend6m: [],
      pendingAreas: [],
    },
    training: {
      monthLabel: "2026-12",
      mtdSessions: 15,
      mtdParticipants: 20,
      mtdUniqueParticipants: 10,
      daySessions: 1,
      last7DaysSessions: 2,
      momPct: null,
      trend6m: [],
      byDivision: [
        { nameEn: "Intelligent Logistics", nameCn: "智能物流", sessions: 6 },
        { nameEn: "MES", nameCn: "MES", sessions: 5 },
        { nameEn: "IT", nameCn: "IT", sessions: 4 },
      ],
    },
  };

  const merged = { ...base, ...overrides };
  return {
    ...merged,
    alerts: overrides?.alerts ?? buildRecapAlerts(merged),
  };
}

describe("daily & monthly recap helpers", () => {
  const originalEcom = process.env.ECOM_DAILY_RECAP;
  const originalWecom = process.env.WECOM_DAILY_RECAP;
  const originalMonthly = process.env.WECOM_MONTHLY_RECAP;
  const originalDashUrl = process.env.DAILY_RECAP_DASHBOARD_URL;
  const originalSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  const originalAppUrl = process.env.NEXT_PUBLIC_APP_URL;

  afterEach(() => {
    const restore = (key: string, val: string | undefined) => {
      if (val === undefined) delete process.env[key];
      else process.env[key] = val;
    };
    restore("ECOM_DAILY_RECAP", originalEcom);
    restore("WECOM_DAILY_RECAP", originalWecom);
    restore("WECOM_MONTHLY_RECAP", originalMonthly);
    restore("DAILY_RECAP_DASHBOARD_URL", originalDashUrl);
    restore("NEXT_PUBLIC_SITE_URL", originalSiteUrl);
    restore("NEXT_PUBLIC_APP_URL", originalAppUrl);
  });

  it("computes previous day, MTD window, month closing, and 1st-of-month auto mode", () => {
    expect(previousDateKey("2026-12-30")).toBe("2026-12-29");
    expect(previousDateKey("2027-01-01")).toBe("2026-12-31");
    expect(previousYearMonth(2027, 1)).toMatchObject({
      year: 2026,
      month: 12,
      monthLabel: "2026-12",
    });

    expect(monthWindowForDate("2026-12-29").isMonthClosing).toBe(false);
    expect(monthWindowForDate("2026-12-31").isMonthClosing).toBe(true);
    expect(scheduledRecapModeForDate("2027-01-01")).toBe("monthly");
    expect(scheduledRecapModeForDate("2026-12-30")).toBe("daily");
  });

  it("groups a month's MTD counts into W1..W5 weekly buckets summing to MTD total", () => {
    const buckets = buildMonthlyWeekBuckets(
      "2026-12-29",
      new Map([
        ["2026-12-02", 10],
        ["2026-12-10", 20],
        ["2026-12-20", 30],
        ["2026-12-28", 15],
        ["2026-12-29", 5],
        ["2026-12-30", 99],
      ])
    );
    expect(buckets.map((b) => [b.label, b.value, b.isCurrent])).toEqual([
      ["W1", 10, false],
      ["W2", 20, false],
      ["W3", 30, false],
      ["W4", 15, false],
      ["W5", 5, true],
    ]);
    expect(buckets.reduce((s, b) => s + b.value, 0)).toBe(80);
  });

  it("builds 6 consecutive monthly buckets across year boundary and computes MoM %", () => {
    const res = build6MonthBuckets(
      2027,
      2,
      new Map([
        ["2026-09", 40],
        ["2027-01", 80],
        ["2027-02", 100],
      ])
    );
    expect(res.startDate).toBe("2026-09-01");
    expect(res.endDate).toBe("2027-02-28");
    expect(res.points.map((p) => p.key)).toEqual([
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
      "2027-01",
      "2027-02",
    ]);
    expect(res.points[5]).toMatchObject({ label: "Feb", sublabel: "2月", value: 100, isCurrent: true });
    expect(computeMomPct(100, 80)).toBe(25);
    expect(computeMomPct(50, 0)).toBeNull();
  });

  it("triggers Daily at 08:00 every day and Monthly at 08:20 on the 1st of every month", () => {
    const dailySchedule = dailyRecapScheduleTime();
    const monthlySchedule = monthlyRecapScheduleTime();
    expect(dailySchedule).toEqual({ hour: 8, minute: 0 });
    expect(monthlySchedule).toEqual({ day: 1, hour: 8, minute: 20 });

    // Daily: 08:00 on any day (including 1st of month), once per day
    expect(shouldSendDailyRecap({ date: "2026-12-30", hour: 7, minute: 59 }, undefined, dailySchedule)).toBe(false);
    expect(shouldSendDailyRecap({ date: "2026-12-30", hour: 8, minute: 0 }, undefined, dailySchedule)).toBe(true);
    expect(shouldSendDailyRecap({ date: "2026-12-30", hour: 8, minute: 0 }, "2026-12-30", dailySchedule)).toBe(false);
    expect(shouldSendDailyRecap({ date: "2027-01-01", hour: 8, minute: 0 }, "2026-12-31", dailySchedule)).toBe(true);

    // Monthly: only on day 1 at 08:20, once per day, independent of daily sent date
    expect(shouldSendMonthlyRecap({ date: "2026-12-30", hour: 8, minute: 20 }, undefined, monthlySchedule)).toBe(false);
    expect(shouldSendMonthlyRecap({ date: "2027-01-01", hour: 8, minute: 0 }, undefined, monthlySchedule)).toBe(false);
    expect(shouldSendMonthlyRecap({ date: "2027-01-01", hour: 8, minute: 20 }, undefined, monthlySchedule)).toBe(true);
    expect(shouldSendMonthlyRecap({ date: "2027-01-01", hour: 8, minute: 20 }, "2027-01-01", monthlySchedule)).toBe(false);
  });

  it("resolves daily/monthly webhook and dashboard link env vars", () => {
    delete process.env.ECOM_DAILY_RECAP;
    delete process.env.WECOM_DAILY_RECAP;
    delete process.env.WECOM_MONTHLY_RECAP;
    expect(dailyRecapWebhookUrl("daily")).toBeNull();
    process.env.WECOM_DAILY_RECAP = "https://example.invalid/daily";
    expect(dailyRecapWebhookUrl("monthly")).toBe("https://example.invalid/daily");
    process.env.WECOM_MONTHLY_RECAP = "https://example.invalid/monthly";
    expect(dailyRecapWebhookUrl("monthly")).toBe("https://example.invalid/monthly");

    delete process.env.DAILY_RECAP_DASHBOARD_URL;
    delete process.env.NEXT_PUBLIC_SITE_URL;
    delete process.env.NEXT_PUBLIC_APP_URL;
    expect(dailyRecapDashboardUrl()).toBeNull();
    process.env.DAILY_RECAP_DASHBOARD_URL = "http://10.10.1.5:3000/";
    expect(dailyRecapDashboardUrl()).toBe("http://10.10.1.5:3000");
  });

  it("builds high-signal alerts with anti-false-alarm guards across all 7 modules", () => {
    const pendingCurrentWeek = {
      weekLabel: "Week 53",
      isPreviousWeek: false,
      submittedCount: 2,
      expectedCount: 4,
      submittedAreaCount: 2,
      expectedAreaCount: 4,
      unit: "areas" as const,
      submissionRate: 50,
      onTimeRate: 100,
      momSubmissionDelta: null,
      trend6m: [],
      pendingAreas: [{ nameEn: "IT", nameCn: "IT" }],
    };

    // Thursday recapDate (Fri morning): report is NOT overdue yet -> suppressed
    const thursday = sampleRecap({ recapDate: "2026-12-31", report: pendingCurrentWeek });
    expect(thursday.alerts.map((a) => a.labelEn)).toEqual([
      "Stock-Out",
      "Open ITSM",
      "Open Ops",
    ]);
    expect(thursday.alerts[0]?.value).toBe("1");

    // Friday recapDate (Sat morning): Friday deadline passed -> Report Overdue appears!
    const friday = sampleRecap({ recapDate: "2027-01-01", report: pendingCurrentWeek });
    expect(friday.alerts.map((a) => a.labelEn)).toEqual([
      "Stock-Out",
      "Open ITSM",
      "Open Ops",
      "Report W53",
    ]);

    // Day-2 early-month false-alarm check: low Safety score (32%) + 1-day low Attendance (88.9%) suppressed in daily mode
    const earlyMonth = sampleRecap({
      recapDate: "2027-01-01",
      itsm: { ...sampleRecap().itsm, activeOpenTotal: 0 },
      dailyOperation: { ...sampleRecap().dailyOperation, activePendingTotal: 0 },
      sparepart: { ...sampleRecap().sparepart, lowStockCount: 180, zeroStockCount: 0 },
      organization: {
        ...sampleRecap().organization,
        attendanceRate: 88.9,
        scoredCount: 9,
        dayAbsentCount: 0,
      },
      safety: { ...sampleRecap().safety, safetyScore: 32, caseFoundCount: 0 },
      training: { ...sampleRecap().training, mtdSessions: 0, last7DaysSessions: 1 },
    });
    expect(earlyMonth.alerts).toEqual([]);

    // Rolling 7-day no training triggers alert in daily mode; < 4 sessions triggers in monthly mode
    const noTrainingDaily = sampleRecap({
      itsm: { ...sampleRecap().itsm, activeOpenTotal: 0 },
      dailyOperation: { ...sampleRecap().dailyOperation, activePendingTotal: 0 },
      sparepart: { ...sampleRecap().sparepart, zeroStockCount: 0 },
      training: { ...sampleRecap().training, last7DaysSessions: 0 },
    });
    expect(noTrainingDaily.alerts.map((a) => [a.labelEn, a.labelCn, a.value])).toEqual([
      ["No Training", "近7天无培训", "0"],
    ]);

    const lowTrainingMonthly = sampleRecap({
      mode: "monthly",
      itsm: { ...sampleRecap().itsm, activeOpenTotal: 0 },
      dailyOperation: { ...sampleRecap().dailyOperation, activePendingTotal: 0 },
      sparepart: { ...sampleRecap().sparepart, zeroStockCount: 0 },
      safety: { ...sampleRecap().safety, safetyScore: 80, caseFoundCount: 0 },
      training: { ...sampleRecap().training, mtdSessions: 2, last7DaysSessions: 0 },
    });
    expect(lowTrainingMonthly.alerts.map((a) => [a.labelEn, a.value])).toEqual([
      ["Safety", "80%"],
      ["Low Training", "2场"],
    ]);
  });
});

describe("renderDailyRecapImage", () => {
  it("renders a valid 960x1152 Daily MTD PNG under 2MB", async () => {
    const image = await renderDailyRecapImage(sampleRecap());

    expect(image.subarray(1, 4).toString("ascii")).toBe("PNG");
    expect(image.readUInt32BE(16)).toBe(960);
    expect(image.readUInt32BE(20)).toBe(1152);
    expect(image.byteLength).toBeGreaterThan(10_000);
    expect(image.byteLength).toBeLessThan(2 * 1024 * 1024);
  }, 20_000);

  it("renders a valid 960x1152 Monthly Closing PNG with 6-month charts and MoM badges", async () => {
    const monthly = sampleRecap({
      mode: "monthly",
      recapDate: "2026-12-31",
      isMonthClosing: true,
      itsm: {
        mtdTotal: 112,
        mtdClosed: 112,
        dayTotal: 0,
        activeOpenTotal: 0,
        momPct: 14,
        trendMonthly: build6MonthBuckets(
          2026,
          12,
          new Map([
            ["2026-07", 80],
            ["2026-08", 92],
            ["2026-09", 75],
            ["2026-10", 88],
            ["2026-11", 98],
            ["2026-12", 112],
          ])
        ).points,
      },
      dailyOperation: {
        mtdTotal: 170,
        mtdCompleted: 170,
        dayTotal: 0,
        activePendingTotal: 0,
        momPct: -5,
        trendMonthly: build6MonthBuckets(
          2026,
          12,
          new Map([
            ["2026-07", 140],
            ["2026-08", 160],
            ["2026-09", 155],
            ["2026-10", 172],
            ["2026-11", 179],
            ["2026-12", 170],
          ])
        ).points,
      },
      sparepart: {
        mtdInQty: 56,
        mtdOutQty: 57,
        dayInQty: 0,
        dayOutQty: 0,
        totalItems: 533,
        lowStockCount: 194,
        zeroStockCount: 35,
        momOutPct: 12,
        trendMonthly: build6MonthBuckets(
          2026,
          12,
          new Map([
            ["2026-07", 35],
            ["2026-08", 41],
            ["2026-09", 48],
            ["2026-10", 44],
            ["2026-11", 51],
            ["2026-12", 57],
          ])
        ).points,
      },
      organization: {
        totalPersonnel: 11,
        attendanceRate: 92.7,
        momRateDelta: 1.4,
        presentCount: 216,
        leaveCount: 17,
        absentCount: 0,
        dayAbsentCount: 0,
        scoredCount: 233,
        divisions: [],
        trend6m: build6MonthBuckets(
          2026,
          12,
          new Map([
            ["2026-07", 91.2],
            ["2026-08", 93.4],
            ["2026-09", 90.8],
            ["2026-10", 92.0],
            ["2026-11", 91.3],
            ["2026-12", 92.7],
          ])
        ).points,
      },
      safety: {
        monthLabel: "2026-12",
        isPreviousMonth: false,
        safetyScore: 100,
        overallCompletion: 100,
        closureRate: 100,
        trainingRate: 100,
        caseFoundCount: 0,
        momScoreDelta: 0,
        trend6m: build6MonthBuckets(
          2026,
          12,
          new Map([
            ["2026-08", 96],
            ["2026-09", 98],
            ["2026-10", 100],
            ["2026-11", 100],
            ["2026-12", 100],
          ])
        ).points,
      },
      report: {
        weekLabel: "2026-12",
        isPreviousWeek: false,
        submittedCount: 4,
        expectedCount: 4,
        submittedAreaCount: 16,
        expectedAreaCount: 16,
        unit: "weeks",
        submissionRate: 100,
        onTimeRate: 100,
        momSubmissionDelta: 0,
        trend6m: build6MonthBuckets(
          2026,
          12,
          new Map([
            ["2026-07", 100],
            ["2026-08", 100],
            ["2026-09", 100],
            ["2026-10", 100],
            ["2026-11", 100],
            ["2026-12", 100],
          ])
        ).points,
        pendingAreas: [],
      },
      training: {
        monthLabel: "2026-12",
        mtdSessions: 15,
        mtdParticipants: 20,
        mtdUniqueParticipants: 10,
        daySessions: 0,
        last7DaysSessions: 2,
        momPct: -17,
        trend6m: build6MonthBuckets(
          2026,
          12,
          new Map([
            ["2026-07", 16],
            ["2026-08", 11],
            ["2026-09", 13],
            ["2026-10", 15],
            ["2026-11", 18],
            ["2026-12", 15],
          ])
        ).points,
        byDivision: [],
      },
    });

    const image = await renderDailyRecapImage(monthly);
    expect(image.subarray(1, 4).toString("ascii")).toBe("PNG");
    expect(image.readUInt32BE(16)).toBe(960);
    expect(image.readUInt32BE(20)).toBe(1152);
    expect(image.byteLength).toBeLessThan(2 * 1024 * 1024);
  }, 20_000);
});
