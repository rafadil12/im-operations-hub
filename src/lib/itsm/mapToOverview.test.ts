import { describe, expect, it } from "vitest";
import { dashboardModules } from "@/data/overview";
import type { ItsmAnalysisResult } from "@/lib/types";
import { mapItsmToOverview } from "./mapToOverview";

const itsmModule = dashboardModules.find((m) => m.id === "itsm")!;

function baseResult(overrides: Partial<ItsmAnalysisResult> = {}): ItsmAnalysisResult {
  return {
    total: 0,
    openTickets: 0,
    closedTickets: 0,
    activeUsers: 0,
    avgTicketsPerDay: 0,
    byStatus: [],
    byGroup: [],
    technicianRanking: [],
    requesterRanking: [],
    byPriority: [],
    trend: { current: [], previous: [] },
    byRequestType: [],
    ...overrides,
  };
}

describe("mapItsmToOverview", () => {
  it("preserves YYYY-MM-DD labels and keeps previous-period points when current is all zero", () => {
    const mapped = mapItsmToOverview(
      itsmModule,
      baseResult({
        trend: {
          current: [
            { date: "2026-12-26", count: 0 },
            { date: "2026-12-27", count: 0 },
          ],
          previous: [
            { date: "2026-12-19", count: 4 },
            { date: "2026-12-20", count: 2 },
          ],
        },
      }),
      "en"
    );

    expect(mapped.chart.series).toEqual([
      { date: "2026-12-26", current: 0, previous: 4 },
      { date: "2026-12-27", current: 0, previous: 2 },
    ]);
  });

  it("returns empty series when both current and previous periods are all zero", () => {
    const mapped = mapItsmToOverview(
      itsmModule,
      baseResult({
        trend: {
          current: [{ date: "2026-12-29", count: 0 }],
          previous: [{ date: "2026-12-28", count: 0 }],
        },
      }),
      "en"
    );

    expect(mapped.chart.series).toEqual([]);
  });
});
