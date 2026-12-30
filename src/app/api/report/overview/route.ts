import { NextResponse } from "next/server";
import { PERMISSIONS, requireAnyPermission } from "@/lib/auth";
import { clampRangeEndToToday, parseDateOnly } from "@/lib/dateRange";
import { jsonError, parseWeekNumber, parseYear } from "@/lib/report/apiHelpers";
import { computeReportOverviewMetrics } from "@/lib/report/overviewMetrics";
import {
  loadReportAreas,
  loadReportLinesForOverview,
  loadReportSubmissions,
  loadReportWeeks,
} from "@/lib/report/lineStore";
import {
  getOverlappingReportWeeks,
  getPreviousReportWeekWindow,
  getWeekNumberForDate,
} from "@/lib/report/weekCalendar";

export const runtime = "nodejs";

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: Request) {
  const gate = await requireAnyPermission([
    PERMISSIONS.reportOverviewView,
    PERMISSIONS.reportLineRead,
  ]);
  if (gate instanceof NextResponse) return gate;

  try {
    const { searchParams } = new URL(request.url);
    const startParam = searchParams.get("start");
    const endParam = searchParams.get("end");

    if (startParam || endParam) {
      if (
        !startParam ||
        !endParam ||
        !DATE_ONLY_RE.test(startParam) ||
        !DATE_ONLY_RE.test(endParam) ||
        startParam > endParam
      ) {
        return jsonError("Invalid date range.", 400);
      }

      const selectedWeeks = getOverlappingReportWeeks(startParam, endParam);
      const previousWeeks = getPreviousReportWeekWindow(selectedWeeks);
      const anchorWeek = selectedWeeks[selectedWeeks.length - 1];
      const effectiveEndDate = parseDateOnly(clampRangeEndToToday(startParam, endParam));

      const yearsToLoad = Array.from(
        new Set([
          ...selectedWeeks.map((w) => w.year),
          ...previousWeeks.map((w) => w.year),
          effectiveEndDate.getFullYear(),
          ...(anchorWeek.weekNumber < 12 ? [anchorWeek.year - 1] : []),
        ])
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

      const selectedWeek =
        weeks.find(
          (w) => w.year === anchorWeek.year && w.weekNumber === anchorWeek.weekNumber
        ) ?? null;

      const metrics = computeReportOverviewMetrics({
        year: anchorWeek.year,
        weekNumber: anchorWeek.weekNumber,
        areas,
        rows,
        submissions,
        weekId: selectedWeek?.id ?? null,
        weeks: weeks.map((w) => ({ id: w.id, year: w.year, weekNumber: w.weekNumber })),
        asOf: effectiveEndDate,
        selectedWeeks,
        previousWeeks,
        trendMaxWeek: anchorWeek,
      });

      return NextResponse.json({ success: true, data: metrics });
    }

    const year = parseYear(searchParams.get("year")) ?? new Date().getFullYear();
    const weekNumber =
      parseWeekNumber(searchParams.get("week")) ?? getWeekNumberForDate(new Date());

    const [areas, rows, submissions, weeks] = await Promise.all([
      loadReportAreas(),
      loadReportLinesForOverview(year),
      loadReportSubmissions({ year }),
      loadReportWeeks(year),
    ]);

    const selectedWeek = weeks.find((w) => w.weekNumber === weekNumber) ?? null;

    const metrics = computeReportOverviewMetrics({
      year,
      weekNumber,
      areas,
      rows,
      submissions,
      weekId: selectedWeek?.id ?? null,
      weeks: weeks.map((w) => ({ id: w.id, year: w.year, weekNumber: w.weekNumber })),
    });

    return NextResponse.json({ success: true, data: metrics });
  } catch (error) {
    console.error("GET /api/report/overview ERROR:", error);
    return jsonError("Failed to load report overview.", 500);
  }
}
