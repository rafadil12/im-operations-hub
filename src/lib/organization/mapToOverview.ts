import type { ModuleCardData } from "@/data/overview";
import { getDict } from "@/lib/i18n";
import type { Lang } from "@/lib/types";
import type { OrganizationOverviewMetrics } from "./types";

export function mapOrganizationToOverview(
  module: ModuleCardData,
  metrics: OrganizationOverviewMetrics,
  lang: Lang = "en"
): ModuleCardData {
  const t = getDict(lang);
  const scoredTotal = metrics.presentCount + metrics.absentCount + metrics.onLeaveCount;
  const rateTone =
    scoredTotal === 0
      ? "default"
      : metrics.attendanceRate >= 90
        ? "success"
        : metrics.attendanceRate >= 70
          ? "warning"
          : "danger";

  return {
    ...module,
    href: "/organization/summary",
    stats: [
      { label: t.dashboard.totalPersonel, value: String(metrics.totalPersonel), tone: "accent" },
      {
        label: t.dashboard.attendanceRate,
        value: `${metrics.attendanceRate}%`,
        tone: rateTone,
      },
      {
        label: t.dashboard.totalAbsen,
        value: String(metrics.absentCount),
        tone: metrics.absentCount > 0 ? "danger" : "default",
      },
      {
        label: t.dashboard.totalOnLeave,
        value: String(metrics.onLeaveCount),
        tone: metrics.onLeaveCount > 0 ? "warning" : "default",
      },
    ],
    orgChart: metrics.orgChart,
    departmentPerformance: metrics.departmentPerformance,
  };
}
