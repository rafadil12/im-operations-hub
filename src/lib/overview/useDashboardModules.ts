"use client";

import { useEffect, useState } from "react";
import { dashboardModules, type ModuleCardData } from "@/data/overview";
import { useAuth } from "@/components/auth/AuthProvider";
import { apiGet, apiGetAbs, getApiErrorMessage } from "@/lib/apiClient";
import { getDominantMonthForRange, type DateOnlyRange } from "@/lib/dateRange";
import { mapAnalysisToOverview } from "@/lib/daily-operation/mapToOverview";
import { useLang } from "@/lib/i18n";
import type { ItsmAnalysisResponse, SparepartAnalysisResponse } from "@/lib/types";
import { useRoleAccess } from "@/hooks/useRoleAccess";
import { mapItsmToOverview } from "@/lib/itsm/mapToOverview";
import { mapSparepartToOverview } from "@/lib/sparepart/mapToOverview";
import { mapSafetyToOverview, type SafetyRow } from "@/lib/safety/mapToOverview";
import { mapTrainingToOverview } from "@/lib/training/mapToOverview";
import { mapReportToOverview } from "@/lib/report/mapToOverview";
import { mapOrganizationToOverview } from "@/lib/organization/mapToOverview";
import type { OrganizationOverviewMetrics } from "@/lib/organization/types";
import type { TrainingOverviewMetrics } from "@/lib/training/types";
import type { ReportOverviewMetrics } from "@/lib/report/types";
import type { AnalysisResponse, SafetyApiResponse } from "@/lib/overview/types";

type ModuleLoadResult<T> =
  | { status: "skipped" }
  | { status: "ok"; data: T }
  | { status: "failed"; error: string };

async function loadModuleData<T>(
  enabled: boolean,
  loader: () => Promise<T>,
): Promise<ModuleLoadResult<T>> {
  if (!enabled) {
    return { status: "skipped" };
  }

  try {
    return { status: "ok", data: await loader() };
  } catch (err) {
    return {
      status: "failed",
      error: getApiErrorMessage(err) || "Failed to load module data.",
    };
  }
}

function withLoadFailure(
  mod: ModuleCardData,
  result: ModuleLoadResult<unknown>,
): ModuleCardData {
  if (result.status === "failed") {
    return {
      ...mod,
      loadFailed: true,
      loadError: result.error,
    };
  }

  return mod;
}

export function useDashboardModules(range: DateOnlyRange) {
  const { lang } = useLang();
  const { loading: authLoading } = useAuth();
  const {
    canViewOverview,
    canViewDailyAnalysis,
    canViewItsmAnalysis,
    canViewSparepartStock,
    canViewSafetyOverview,
    canViewSafetySubmissions,
    canViewTrainingOverview,
    canViewTrainingSessions,
    canViewReportOverview,
    canViewReportLines,
    canViewOrganizationOverview,
  } = useRoleAccess();

  const [modules, setModules] = useState<ModuleCardData[]>(dashboardModules);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);

  const { start, end } = range;
  const requestKey = `${start}|${end}|${lang}`;

  useEffect(() => {
    if (authLoading) return;

    const controller = new AbortController();
    const { signal } = controller;
    let cancelled = false;

    const { year: safetyYear, month: safetyMonth } = getDominantMonthForRange(start, end);

    (async () => {
      try {
        const [
          dailyResult,
          itsmResult,
          sparepartResult,
          safetyWeeklyResult,
          safetyMonthlyResult,
          trainingResult,
          reportResult,
          organizationResult,
        ] = await Promise.all([
          loadModuleData(canViewDailyAnalysis, () =>
            apiGet<AnalysisResponse>(`/analysis?start=${start}&end=${end}`, "daily", { signal }),
          ),

          loadModuleData(canViewItsmAnalysis, () =>
            apiGet<ItsmAnalysisResponse>(`/analysis?start=${start}&end=${end}`, "itsm", { signal }),
          ),

          loadModuleData(canViewSparepartStock, () =>
            apiGet<SparepartAnalysisResponse>(
              `/analysis?start=${start}&end=${end}`,
              "sparepart",
              { signal },
            ),
          ),

          loadModuleData(canViewSafetyOverview || canViewSafetySubmissions, () =>
            apiGetAbs<SafetyApiResponse>(
              `/api/safety/weekly?year=${safetyYear}&month=${safetyMonth}`,
              { signal },
            ),
          ),

          loadModuleData(canViewSafetyOverview || canViewSafetySubmissions, () =>
            apiGetAbs<SafetyApiResponse>(
              `/api/safety/monthly?year=${safetyYear}&month=${safetyMonth}`,
              { signal },
            ),
          ),

          loadModuleData(canViewTrainingOverview || canViewTrainingSessions, async () => {
            const result = await apiGetAbs<{
              success?: boolean;
              data?: TrainingOverviewMetrics;
              error?: string;
            }>(`/api/training/overview?start=${start}&end=${end}`, { signal });
            if (!result.data) {
              throw new Error(result.error ?? "Failed to load training overview.");
            }
            return result.data;
          }),

          loadModuleData(canViewReportOverview || canViewReportLines, async () => {
            const result = await apiGetAbs<{
              success?: boolean;
              data?: ReportOverviewMetrics;
              error?: string;
            }>(`/api/report/overview?start=${start}&end=${end}`, { signal });
            if (!result.data) {
              throw new Error(result.error ?? "Failed to load report overview.");
            }
            return result.data;
          }),

          loadModuleData(canViewOrganizationOverview || canViewOverview, async () => {
            const result = await apiGetAbs<{
              success?: boolean;
              data?: OrganizationOverviewMetrics;
              error?: string;
            }>(`/api/organization/overview?start=${start}&end=${end}`, { signal });
            if (!result.data) {
              throw new Error(result.error ?? "Failed to load organization overview.");
            }
            return result.data;
          }),
        ]);

        if (cancelled || signal.aborted) return;

        setModules(
          dashboardModules.map((mod) => {
            switch (mod.id) {
              case "itsm":
                if (itsmResult.status === "ok") {
                  return mapItsmToOverview(mod, itsmResult.data.result, lang);
                }
                return withLoadFailure(mod, itsmResult);

              case "daily-operation":
                if (dailyResult.status === "ok") {
                  return mapAnalysisToOverview(mod, dailyResult.data.result, lang);
                }
                return withLoadFailure(mod, dailyResult);

              case "sparepart":
                if (sparepartResult.status === "ok") {
                  return mapSparepartToOverview(mod, sparepartResult.data.result, lang);
                }
                return withLoadFailure(mod, sparepartResult);

              case "safety": {
                const weeklyFailed = safetyWeeklyResult.status === "failed";
                const monthlyFailed = safetyMonthlyResult.status === "failed";

                if (weeklyFailed || monthlyFailed) {
                  return withLoadFailure(mod, {
                    status: "failed",
                    error:
                      (weeklyFailed ? safetyWeeklyResult.error : undefined) ??
                      (monthlyFailed ? safetyMonthlyResult.error : undefined) ??
                      "Failed to load safety overview.",
                  });
                }

                if (
                  safetyWeeklyResult.status === "skipped" &&
                  safetyMonthlyResult.status === "skipped"
                ) {
                  return mod;
                }

                const weeklyRows: SafetyRow[] =
                  safetyWeeklyResult.status === "ok" &&
                  Array.isArray(safetyWeeklyResult.data.data)
                    ? safetyWeeklyResult.data.data
                    : [];

                const monthlyRows: SafetyRow[] =
                  safetyMonthlyResult.status === "ok" &&
                  Array.isArray(safetyMonthlyResult.data.data)
                    ? safetyMonthlyResult.data.data
                    : [];

                return mapSafetyToOverview(weeklyRows, monthlyRows, lang === "cn" ? "cn" : "en");
              }

              case "training":
                if (trainingResult.status === "ok") {
                  return mapTrainingToOverview(mod, trainingResult.data, lang);
                }
                return withLoadFailure(mod, trainingResult);

              case "report":
                if (reportResult.status === "ok") {
                  return mapReportToOverview(mod, reportResult.data, lang);
                }
                return withLoadFailure(mod, reportResult);

              case "organization":
                if (organizationResult.status === "ok") {
                  return mapOrganizationToOverview(mod, organizationResult.data, lang);
                }
                return withLoadFailure(mod, organizationResult);

              default:
                return mod;
            }
          }),
        );
        setLoadedKey(requestKey);
      } catch {
        /* keep existing modules if a request fails */
        if (!cancelled && !signal.aborted) {
          setLoadedKey(requestKey);
        }
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    authLoading,
    canViewOverview,
    canViewDailyAnalysis,
    canViewItsmAnalysis,
    canViewSafetyOverview,
    canViewSafetySubmissions,
    canViewSparepartStock,
    canViewTrainingOverview,
    canViewTrainingSessions,
    canViewReportOverview,
    canViewReportLines,
    canViewOrganizationOverview,
    end,
    lang,
    requestKey,
    start,
  ]);

  const isLoading = authLoading || loadedKey === null;
  const isRefreshing = !isLoading && loadedKey !== requestKey;

  return { modules, isLoading, isRefreshing };
}
