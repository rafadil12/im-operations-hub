"use client";

import { useMemo, useState } from "react";
import { dashboardModules, type ModuleId } from "@/data/overview";
import {
  getDefaultDashboardRange,
  type DashboardDateRangeSelection,
} from "@/lib/dateRange";
import { getDict, useLang } from "@/lib/i18n";
import { translateDashboardModule, useDashboardModules } from "@/lib/overview";
import { DateRangePicker } from "@/components/ui/DateRangePicker";
import { SkeletonCard } from "@/components/ui/skeletons";
import { dashboardGridClass, sortDashboardModules } from "./dashboardGrid";
import { ModuleCard } from "./ModuleCard";
import { CardExpandModal } from "./CardExpandModal";

export function OverviewGrid() {
  const { lang } = useLang();
  const t = getDict(lang);
  const [dateRange, setDateRange] = useState<DashboardDateRangeSelection>(() =>
    getDefaultDashboardRange()
  );
  const { modules, isLoading, isRefreshing } = useDashboardModules(dateRange);
  const [expandedId, setExpandedId] = useState<ModuleId | null>(null);

  const translatedModules = useMemo(
    () => sortDashboardModules(modules.map((module) => translateDashboardModule(module, t))),
    [modules, t]
  );
  const skeletonModules = useMemo(() => sortDashboardModules(dashboardModules), []);

  const expanded = translatedModules.find((module) => module.id === expandedId);

  return (
    <>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-lg font-semibold text-text">{t.dashboard.title}</h1>

          <p className="text-sm text-text-muted">{t.dashboard.subtitle}</p>
        </div>

        <div className="shrink-0">
          <DateRangePicker
            value={dateRange}
            onChange={setDateRange}
            loading={isRefreshing}
            align="right"
          />
        </div>
      </div>

      <div
        className={[
          "grid grid-cols-1 items-stretch gap-4 transition-opacity duration-200 xl:grid-cols-[repeat(30,minmax(0,1fr))]",
          isRefreshing ? "opacity-65" : "opacity-100",
        ].join(" ")}
      >
        {isLoading
          ? skeletonModules.map((module) => (
              <div key={module.id} className={dashboardGridClass(module.id)}>
                <SkeletonCard />
              </div>
            ))
          : translatedModules.map((module) => (
              <div key={module.id} className={dashboardGridClass(module.id)}>
                <ModuleCard data={module} onOpen={() => setExpandedId(module.id)} />
              </div>
            ))}
      </div>

      <p className="mt-4 text-[11px] text-text-dim">* {t.dashboard.clickDetails}</p>

      {expanded ? <CardExpandModal data={expanded} onClose={() => setExpandedId(null)} /> : null}
    </>
  );
}
