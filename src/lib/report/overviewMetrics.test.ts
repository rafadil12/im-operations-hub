import { describe, expect, it } from "vitest";
import { computeReportOverviewMetrics } from "./overviewMetrics";
import type { ReportArea, ReportLineRow } from "./types";

const areas: ReportArea[] = [
  { id: 1, code: "MES", nameEn: "MOM", nameCn: "MOM项", sortOrder: 1 },
  { id: 2, code: "LOGISTICS", nameEn: "Smart Logistics", nameCn: "智能物流", sortOrder: 2 },
  { id: 3, code: "IT", nameEn: "IT", nameCn: "IT", sortOrder: 3 },
  { id: 4, code: "SAFETY", nameEn: "Safety Officer", nameCn: "安全员", sortOrder: 4 },
];

function row(overrides: Partial<ReportLineRow> & Pick<ReportLineRow, "id" | "area_id">): ReportLineRow {
  return {
    week_id: 10,
    sub_item_id: 1,
    sub_item_name_en: "IT Operations",
    sub_item_name_cn: "IT运维",
    work_target_en: "Target",
    work_target_cn: "目标",
    weekly_completion_rate: 0.9,
    summary_en: "Done",
    summary_cn: "完成",
    plan_en: null,
    plan_cn: null,
    sort_order: 0,
    year: 2026,
    week_number: 35,
    area_code: "IT",
    submission_status: "submitted",
    ...overrides,
  };
}

describe("computeReportOverviewMetrics", () => {
  it("scopes KPIs to the selected week and computes deltas", () => {
    const rows: ReportLineRow[] = [
      row({ id: 1, area_id: 3, weekly_completion_rate: 1 }),
      row({
        id: 2,
        area_id: 3,
        sub_item_name_en: "Project",
        sub_item_name_cn: "项目",
        work_target_en: "MES Upgrade",
        work_target_cn: "MES升级",
        weekly_completion_rate: 0.65,
      }),
      row({
        id: 3,
        area_id: 1,
        week_id: 9,
        week_number: 34,
        weekly_completion_rate: 0.8,
        sub_item_name_en: "Traceability",
        sub_item_name_cn: "追溯",
      }),
    ];

    const metrics = computeReportOverviewMetrics({
      year: 2026,
      weekNumber: 35,
      areas,
      rows,
      submissions: [
        { weekId: 10, areaId: 1, status: "submitted", submittedAt: "2026-08-28T10:00:00Z" },
        { weekId: 10, areaId: 2, status: "draft" },
        { weekId: 10, areaId: 3, status: "submitted", submittedAt: "2026-08-29T10:00:00Z" },
        { weekId: 10, areaId: 4, status: "submitted", submittedAt: "2026-08-29T12:00:00Z" },
      ],
      weekId: 10,
    });

    expect(metrics.totalLines).toBe(2);
    expect(metrics.achievement.value).toBe(82.5);
    expect(metrics.workCompletion.value).toBe(100);
    expect(metrics.projectProgress?.value).toBe(65);
    expect(metrics.projects.activeCount).toBe(1);
    expect(metrics.projects.delayed).toBe(1);
    expect(metrics.dailyWork.planned).toBe(1);
    expect(metrics.dailyWork.completed).toBe(1);
    expect(metrics.divisions).toHaveLength(3);
    expect(metrics.safety.lineCount).toBe(0);
    expect(metrics.attention.length).toBeGreaterThan(0);
    expect(metrics.reportCompletion.value).toBe(75);
    expect(metrics.submittedCount).toBe(3);
    expect(metrics.expectedCount).toBe(4);
  });

  it("uses Friday-in-month weeks for dashboard and area count for current week", () => {
    const areaIds = areas.map((area) => area.id);
    const weeks = [36, 37, 38, 39, 40].map((weekNumber) => ({ id: weekNumber, weekNumber }));
    const allSubmitted = (weekId: number) =>
      areaIds.map((areaId) => ({
        weekId,
        areaId,
        status: "submitted" as const,
        submittedAt: "2026-09-10T10:00:00Z",
      }));

    const emptyWeek38 = computeReportOverviewMetrics({
      year: 2026,
      weekNumber: 38,
      areas,
      rows: [],
      submissions: [...allSubmitted(36), ...allSubmitted(37)],
      weekId: 38,
      weeks,
      asOf: new Date("2026-09-18T00:00:00"),
    });

    // Overview Current Week: no areas submitted in week 38
    expect(emptyWeek38.submittedCount).toBe(0);
    expect(emptyWeek38.expectedCount).toBe(4);
    // Dashboard / Current Month: weeks 36+37 fully submitted of Sep Fridays 36–39
    expect(emptyWeek38.currentMonth.submittedCount).toBe(2);
    expect(emptyWeek38.currentMonth.expectedCount).toBe(4);

    const completeWeek38 = computeReportOverviewMetrics({
      year: 2026,
      weekNumber: 38,
      areas,
      rows: [],
      submissions: [...allSubmitted(36), ...allSubmitted(37), ...allSubmitted(38)],
      weekId: 38,
      weeks,
      asOf: new Date("2026-09-18T00:00:00"),
    });

    expect(completeWeek38.submittedCount).toBe(4);
    expect(completeWeek38.expectedCount).toBe(4);
    expect(completeWeek38.currentMonth.submittedCount).toBe(3);
    expect(completeWeek38.currentMonth.expectedCount).toBe(4);
  });

  it("returns empty week metrics without throwing", () => {
    const metrics = computeReportOverviewMetrics({
      year: 2026,
      weekNumber: 20,
      areas,
      rows: [],
      submissions: [],
      weekId: null,
    });

    expect(metrics.totalLines).toBe(0);
    expect(metrics.achievement.value).toBe(0);
    expect(metrics.projects.activeCount).toBe(0);
    expect(metrics.projects.overallProgress).toBeNull();
    expect(metrics.attention).toHaveLength(0);
    expect(metrics.submittedCount).toBe(0);
    expect(metrics.expectedCount).toBe(4);
    expect(metrics.currentMonth).toBeDefined();
    expect(metrics.currentMonth.totalLines).toBeGreaterThanOrEqual(0);
  });

  it("aggregates KPIs across selectedWeeks and clamps weeklyTrend to trendMaxWeekNumber", () => {
    const rows: ReportLineRow[] = [
      row({ id: 1, area_id: 3, week_id: 33, week_number: 33, weekly_completion_rate: 0.5 }),
      row({ id: 2, area_id: 3, week_id: 34, week_number: 34, weekly_completion_rate: 0.7 }),
      row({ id: 3, area_id: 3, week_id: 35, week_number: 35, weekly_completion_rate: 0.8 }),
      row({ id: 4, area_id: 3, week_id: 36, week_number: 36, weekly_completion_rate: 1.0 }),
      row({ id: 5, area_id: 3, week_id: 37, week_number: 37, weekly_completion_rate: 0.4 }),
    ];

    const metrics = computeReportOverviewMetrics({
      year: 2026,
      weekNumber: 36,
      areas,
      rows,
      submissions: [
        { weekId: 35, areaId: 1, status: "submitted" },
        { weekId: 35, areaId: 2, status: "submitted" },
        { weekId: 36, areaId: 1, status: "submitted" },
        { weekId: 36, areaId: 2, status: "submitted" },
        { weekId: 36, areaId: 3, status: "submitted" },
        { weekId: 36, areaId: 4, status: "submitted" },
      ],
      weeks: [
        { id: 33, year: 2026, weekNumber: 33 },
        { id: 34, year: 2026, weekNumber: 34 },
        { id: 35, year: 2026, weekNumber: 35 },
        { id: 36, year: 2026, weekNumber: 36 },
        { id: 37, year: 2026, weekNumber: 37 },
      ],
      selectedWeeks: [
        { year: 2026, weekNumber: 35 },
        { year: 2026, weekNumber: 36 },
      ],
      previousWeeks: [
        { year: 2026, weekNumber: 33 },
        { year: 2026, weekNumber: 34 },
      ],
      trendMaxWeekNumber: 36,
      asOf: new Date("2026-09-04T00:00:00"),
    });

    // Selected weeks 35+36: (0.8 + 1.0)/2 = 90%; prev weeks 33+34: (0.5 + 0.7)/2 = 60% => delta +30%
    expect(metrics.achievement.value).toBe(90);
    expect(metrics.achievement.delta).toBe(30);
    // 6 submitted out of 2 weeks * 4 areas = 8 slots => 75%
    expect(metrics.reportCompletion.value).toBe(75);
    expect(metrics.submittedCount).toBe(6);
    expect(metrics.expectedCount).toBe(8);
    // Week 37 is after trendMaxWeekNumber=36 and must be excluded from trend
    expect(metrics.weeklyTrend.map((point) => point.weekNumber)).toEqual([33, 34, 35, 36]);
    // byArea reflects the multi-week selection (2 lines across W35 + W36 for IT)
    expect(metrics.byArea.find((a) => a.code === "IT")?.lineCount).toBe(2);
  });

  it("preserves prior-year weeks in weeklyTrend across a year boundary via trendMaxWeek", () => {
    const rows: ReportLineRow[] = [
      row({ id: 10, area_id: 3, year: 2026, week_id: 51, week_number: 51, weekly_completion_rate: 0.8 }),
      row({ id: 11, area_id: 3, year: 2026, week_id: 52, week_number: 52, weekly_completion_rate: 0.9 }),
      row({ id: 12, area_id: 3, year: 2027, week_id: 101, week_number: 1, weekly_completion_rate: 1.0 }),
      row({ id: 13, area_id: 3, year: 2027, week_id: 102, week_number: 2, weekly_completion_rate: 0.5 }),
    ];

    const metrics = computeReportOverviewMetrics({
      year: 2027,
      weekNumber: 1,
      areas,
      rows,
      submissions: [
        { weekId: 52, areaId: 3, status: "submitted", submittedAt: "2026-12-25T10:00:00Z" },
        { weekId: 101, areaId: 3, status: "submitted", submittedAt: "2026-12-29T10:00:00Z" },
      ],
      weeks: [
        { id: 51, year: 2026, weekNumber: 51 },
        { id: 52, year: 2026, weekNumber: 52 },
        { id: 101, year: 2027, weekNumber: 1 },
        { id: 102, year: 2027, weekNumber: 2 },
      ],
      selectedWeeks: [{ year: 2027, weekNumber: 1 }],
      previousWeeks: [{ year: 2026, weekNumber: 52 }],
      trendMaxWeek: { year: 2027, weekNumber: 1 },
      asOf: new Date("2026-12-29T00:00:00"),
    });

    expect(metrics.weeklyTrend.map((p) => `${p.year}-W${p.weekNumber}`)).toEqual([
      "2026-W51",
      "2026-W52",
      "2027-W1",
    ]);
    expect(metrics.currentMonth.year).toBe(2026);
    expect(metrics.currentMonth.month).toBe(12);
    expect(metrics.onTimeRate.previousValue).toBe(100);
  });
});
