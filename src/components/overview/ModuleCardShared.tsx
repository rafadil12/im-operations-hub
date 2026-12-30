"use client";

import type { ModuleCardData, ProgressRing } from "@/data/overview";
import { BarChartPlaceholder, DonutChartPlaceholder } from "@/components/ui/ChartPlaceholder";
import { useLang } from "@/lib/i18n";
import { TicketTrendChart } from "./TicketTrendChart";

/** Match BarChartPlaceholder min height (3 rows) for side-by-side panel alignment. */
const PANEL_LIST_MIN_HEIGHT_PX = 134;

export function ChartSection({
  data,
  expanded,
  align = "start",
  trendHeight,
  fill = false,
}: {
  data: ModuleCardData;
  expanded: boolean;
  align?: "start" | "center";
  trendHeight?: { compact: number; expanded: number };
  /** Stretch chart to fill the parent zone (equal mid/bottom card bands). */
  fill?: boolean;
}) {
  const trendPx = expanded ? (trendHeight?.expanded ?? 260) : (trendHeight?.compact ?? 140);
  // Never use % height for trend when expanded — expand modal content is height:auto.
  const trendHeightValue = fill && !expanded ? ("100%" as const) : trendPx;
  const isItsmTrend = data.id === "itsm" && data.chart.type === "trend";
  const showInlineItsmLegend = isItsmTrend && data.chart.legend.length > 0;

  return (
    <div className={fill ? "flex min-h-0 flex-1 flex-col" : undefined}>
      {showInlineItsmLegend ? (
        <div className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <h4 className="text-xs font-medium text-text-muted">{data.chart.title}</h4>

          <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-text-muted">
            {data.chart.legend.map((item, index) => {
              const isDashed = index === 1;
              const swatchColor = index === 0 ? "#3b82f6" : "#94a3b8";

              return (
                <span key={`${item.label}-${index}`} className="inline-flex items-center gap-1.5">
                  {isDashed ? (
                    <span
                      className="inline-block w-3.5 border-t-2 border-dashed"
                      style={{ borderColor: swatchColor }}
                      aria-hidden
                    />
                  ) : (
                    <span
                      className="inline-block h-0.5 w-3.5 rounded-full"
                      style={{ backgroundColor: swatchColor }}
                      aria-hidden
                    />
                  )}
                  <span>{item.label}</span>
                </span>
              );
            })}
          </div>
        </div>
      ) : (
        <h4
          className={[
            "mb-2 shrink-0 text-xs font-medium text-text-muted",
            align === "center" ? "text-center" : "",
          ].join(" ")}
        >
          {data.chart.title}
        </h4>
      )}

      <div
        className={fill ? "min-h-0 flex-1" : undefined}
        style={!fill && data.chart.type === "trend" ? { minHeight: trendPx } : undefined}
      >
        {data.chart.type === "trend" ? (
          <TicketTrendChart
            data={data.chart.series ?? []}
            height={trendHeightValue}
            compact={!expanded}
            legendLabels={data.chart.legend.map((item) => item.label)}
            highlightThreshold={isItsmTrend ? 15 : undefined}
            seriesColors={
              data.id === "training" && data.chart.legend.length >= 2
                ? [data.chart.legend[0].color, data.chart.legend[1].color]
                : undefined
            }
            variant={isItsmTrend ? "itsm" : "default"}
            hideLegend={showInlineItsmLegend}
          />
        ) : (
          <div
            className={
              fill ? "flex h-full min-h-0 items-center justify-center overflow-hidden" : undefined
            }
          >
            <DonutChartPlaceholder
              legend={data.chart.legend}
              segments={data.chart.segments}
              centerValue={data.chart.centerValue}
              centerLabel={data.chart.centerLabel}
              align={align}
            />
          </div>
        )}
      </div>
    </div>
  );
}

export function PicsList({ data }: { data: ModuleCardData }) {
  const { t } = useLang();
  if (!data.pics) return null;

  return (
    <section className="flex h-full min-h-0 flex-col rounded-lg border border-border-subtle bg-bg/30 p-3">
      <h4 className="mb-3 shrink-0 text-xs font-medium text-text-muted">{data.pics.title}</h4>

      {data.pics.items.length === 0 ? (
        <div
          className="flex flex-1 items-center justify-center text-sm text-text-muted"
          style={{ minHeight: PANEL_LIST_MIN_HEIGHT_PX }}
        >
          {t.common.noData}
        </div>
      ) : (
        <ul
          className="flex min-h-0 flex-1 flex-col justify-between gap-2"
          style={
            data.pics.items.length < 3 ? { minHeight: PANEL_LIST_MIN_HEIGHT_PX } : undefined
          }
        >
          {data.pics.items.map((pic, index) => (
            <li key={`${pic.name}-${pic.role}-${index}`} className="flex items-center gap-2.5">
              <span
                className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white"
                style={{ backgroundColor: data.accentColor }}
              >
                {pic.initials}
              </span>

              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-text">{pic.name}</p>
                <p className="truncate text-[10px] text-text-dim">{pic.role}</p>
              </div>

              <span className="text-xs font-semibold text-text-muted">{pic.count}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function BarsAndPics({ data }: { data: ModuleCardData }) {
  if (!data.bars || !data.pics) return null;

  return (
    <>
      <section className="flex h-full min-h-0 flex-col rounded-lg border border-border-subtle bg-bg/30 p-3">
        <h4 className="mb-3 shrink-0 text-xs font-medium text-text-muted">{data.bars.title}</h4>

        <div className="min-h-0 flex-1">
          <BarChartPlaceholder items={data.bars.items} />
        </div>
      </section>

      <PicsList data={data} />
    </>
  );
}

export function ProgressRingItem({
  ring,
  size = "md",
}: {
  ring: ProgressRing;
  size?: "sm" | "md";
}) {
  const r = size === "sm" ? 14 : 18;
  const c = 2 * Math.PI * r;
  const offset = c - (ring.value / 100) * c;
  const view = size === "sm" ? 36 : 48;
  const mid = view / 2;
  const stroke = size === "sm" ? 3 : 4;

  return (
    <div className={`flex flex-col items-center ${size === "sm" ? "gap-1" : "gap-1.5"}`}>
      <svg
        viewBox={`0 0 ${view} ${view}`}
        className={size === "sm" ? "size-9" : "size-12"}
        aria-hidden
      >
        <circle
          cx={mid}
          cy={mid}
          r={r}
          fill="none"
          stroke="var(--border)"
          strokeWidth={stroke}
        />

        <circle
          cx={mid}
          cy={mid}
          r={r}
          fill="none"
          stroke={ring.color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${mid} ${mid})`}
        />

        <text
          x={mid}
          y={mid + (size === "sm" ? 3 : 3)}
          textAnchor="middle"
          className={`fill-text font-semibold ${size === "sm" ? "text-[8px]" : "text-[9px]"}`}
        >
          {ring.value}%
        </text>
      </svg>

      <span className={`text-text-muted ${size === "sm" ? "text-[9px]" : "text-[10px]"}`}>
        {ring.label}
      </span>
    </div>
  );
}
