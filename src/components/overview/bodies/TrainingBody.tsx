"use client";

import type { ModuleCardData, TrainingRow } from "@/data/overview";
import { DonutChartPlaceholder } from "@/components/ui/ChartPlaceholder";
import { TrainingCategoryDonut } from "@/components/training/overview/TrainingCharts";
import { getDict, useLang } from "@/lib/i18n";
import { divisionColor, type TrainingLanguage } from "@/lib/training";
import { ChartSection } from "../ModuleCardShared";
import { ROW2_TREND_HEIGHT, TwoZoneCardBody } from "./TwoZoneCardBody";

const RECENT_TRAINING_LIMIT = 4;

function badgeColorForDivision(label: string): string {
  if (/智能物流|logistics/i.test(label)) return divisionColor("Intelligent Logistics");
  return divisionColor(label);
}

function RecentTrainingCompactList({ rows }: { rows: TrainingRow[] }) {
  return (
    <ul className="flex min-h-0 flex-1 flex-col justify-between divide-y divide-border-subtle/60">
      {rows.map((row, index) => {
        const color = badgeColorForDivision(row.avgScore);
        return (
          <li
            key={`${row.date}-${row.name}-${index}`}
            className="min-w-0 py-2 first:pt-0 last:pb-0"
          >
            <p className="truncate text-[11px] font-medium text-text" title={row.name}>
              {row.name}
            </p>
            <div className="mt-1 flex items-center justify-between gap-2 text-[10px]">
              <span className="shrink-0 tabular-nums text-text-muted">{row.date}</span>
              <span
                className="inline-flex min-w-0 items-center gap-1.5 rounded-full px-2 py-0.5 font-medium text-text"
                style={{ backgroundColor: `${color}1a` }}
                title={row.avgScore}
              >
                <span
                  className="size-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: color }}
                  aria-hidden
                />
                <span className="truncate">{row.avgScore}</span>
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function RecentTrainingTable({
  rows,
  labels,
}: {
  rows: TrainingRow[];
  labels: {
    trainingName: string;
    date: string;
    participant: string;
    division: string;
    attachment: string;
  };
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-0 text-left text-[11px]">
        <thead>
          <tr className="border-b border-border-subtle text-text-dim">
            <th className="pb-2 pr-2 font-medium">{labels.date}</th>
            <th className="pb-2 pr-2 font-medium">{labels.trainingName}</th>
            <th className="pb-2 pr-2 font-medium">{labels.participant}</th>
            <th className="pb-2 pr-2 font-medium">{labels.division}</th>
            <th className="pb-2 font-medium">{labels.attachment}</th>
          </tr>
        </thead>

        <tbody>
          {rows.map((row, index) => (
            <tr
              key={`${row.date}-${row.name}-${index}`}
              className="border-b border-border-subtle/60 text-text"
            >
              <td className="whitespace-nowrap py-2 pr-2 tabular-nums text-text-muted">
                {row.date}
              </td>
              <td className="py-2 pr-2 font-medium" title={row.name}>
                {row.name}
              </td>
              <td className="py-2 pr-2 tabular-nums">{row.participants}</td>
              <td className="whitespace-nowrap py-2 pr-2">{row.avgScore}</td>
              <td className="whitespace-nowrap py-2 text-text-muted">{row.completion}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function TrainingBody({ data, expanded }: { data: ModuleCardData; expanded: boolean }) {
  const { lang } = useLang();
  const language = lang as TrainingLanguage;
  const t = getDict(lang);
  const recentRows = (data.recentRows ?? []).slice(0, RECENT_TRAINING_LIMIT);
  const showOverviewDonut = (data.trainingByDivision ?? []).some((row) => row.sessions > 0);

  return (
    <TwoZoneCardBody
      bottomFit
      mid={
        <>
          <section className="flex h-full min-h-0 flex-col rounded-lg border border-border-subtle bg-bg/30 p-3">
            <h4 className="mb-3 shrink-0 text-xs font-medium text-text-muted">
              {t.dashboard.recentTraining}
            </h4>

            {recentRows.length > 0 ? (
              expanded ? (
                <RecentTrainingTable
                  rows={recentRows}
                  labels={{
                    trainingName: t.dashboard.trainingName,
                    date: t.dashboard.date,
                    participant: t.dashboard.participant,
                    division: t.fields.division,
                    attachment: t.dashboard.attachment,
                  }}
                />
              ) : (
                <RecentTrainingCompactList rows={recentRows} />
              )
            ) : (
              <p className="flex flex-1 items-center justify-center py-6 text-center text-[11px] text-text-muted">
                {t.common.noData}
              </p>
            )}
          </section>

          {data.secondaryChart ? (
            <section className="flex h-full min-h-0 flex-col rounded-lg border border-border-subtle bg-bg/30 p-3">
              <h4 className="mb-3 shrink-0 text-xs font-medium text-text-muted">
                {data.secondaryChart.title}
              </h4>

              <div className="relative min-h-0 flex-1">
                <div className="absolute inset-0">
                  {showOverviewDonut ? (
                    <TrainingCategoryDonut
                      fill
                      data={data.trainingByDivision!}
                      language={language}
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center">
                      <DonutChartPlaceholder
                        legend={data.secondaryChart.legend}
                        segments={data.secondaryChart.segments}
                        centerValue={data.secondaryChart.centerValue}
                        centerLabel={data.secondaryChart.centerLabel}
                        layout="column"
                        legendVariant="split"
                        size="md"
                        align="center"
                      />
                    </div>
                  )}
                </div>
              </div>
            </section>
          ) : null}
        </>
      }
      bottom={
        <ChartSection data={data} expanded={expanded} trendHeight={ROW2_TREND_HEIGHT} />
      }
    />
  );
}
