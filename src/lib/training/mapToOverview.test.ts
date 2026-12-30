import { describe, expect, it } from "vitest";
import { dashboardModules } from "@/data/overview";
import { getDict } from "@/lib/i18n";
import { translateDashboardModule } from "@/lib/overview/translateDashboardModule";
import { mapTrainingToOverview } from "./mapToOverview";
import type { TrainingOverviewMetrics } from "./types";

const trainingModule = dashboardModules.find((m) => m.id === "training")!;

function sampleMetrics(): TrainingOverviewMetrics {
  return {
    startDate: "2026-01-01",
    endDate: "2026-12-31",
    totalSessions: 3,
    totalParticipants: 6,
    uniqueParticipants: 5,
    totalTopics: 3,
    attachmentRate: 67,
    sessionsWithAttachment: 2,
    // Intentionally ordered [Intelligent Logistics, MES, IT] (matching DB id ASC)
    byDivision: [
      {
        divisionId: 1,
        nameEn: "Intelligent Logistics",
        nameCn: "智能物流",
        sessions: 1,
        participants: 3,
        topics: 1,
      },
      {
        divisionId: 2,
        nameEn: "MES",
        nameCn: "MES",
        sessions: 1,
        participants: 1,
        topics: 1,
      },
      {
        divisionId: 3,
        nameEn: "IT",
        nameCn: "IT",
        sessions: 1,
        participants: 2,
        topics: 1,
      },
    ],
    monthlyTrend: [
      { period: "2026-06", label: "Jun", sessions: 1, participants: 3 },
      { period: "2026-07", label: "Jul", sessions: 2, participants: 3 },
    ],
    trendGranularity: "month",
    topParticipants: [],
    recentSessions: [],
  };
}

describe("mapTrainingToOverview", () => {
  it("preserves YYYY-MM monthly trend periods without appending -01", () => {
    const mapped = mapTrainingToOverview(trainingModule, sampleMetrics(), "en");
    expect(mapped.chart.series).toEqual([
      { date: "2026-06", current: 1, previous: 3 },
      { date: "2026-07", current: 2, previous: 3 },
    ]);
  });

  it("keeps live DB division legend order intact through translateDashboardModule", () => {
    const mapped = mapTrainingToOverview(trainingModule, sampleMetrics(), "en");
    const translated = translateDashboardModule(mapped, getDict("en"));

    expect(translated.secondaryChart?.legend).toEqual([
      { label: "Intelligent Logistics", color: "#22c55e" },
      { label: "MES", color: "#6366f1" },
      { label: "IT", color: "#38bdf8" },
    ]);
  });
});
