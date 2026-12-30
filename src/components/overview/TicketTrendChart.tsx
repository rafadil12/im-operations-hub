"use client";

import {
  CartesianGrid,
  LabelList,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { parseDateOnly } from "@/lib/dateRange";
import { useLang } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";

type TrendPoint = {
  date: string;
  current: number;
  previous: number;
};

type Props = {
  data: TrendPoint[];
  height?: number | `${number}%`;
  compact?: boolean;
  legendLabels?: string[];
  /** Highlight current-series dots at or above this threshold in red (e.g. ITSM spikes). */
  highlightThreshold?: number;
  /** Optional explicit [current, previous] line/dot colors (e.g. Training Sessions & Participants). */
  seriesColors?: [string, string];
  /** Visual variant: "itsm" uses monotone curves, dense-range cleanup, and dashed comparison line. */
  variant?: "default" | "itsm";
  /** Hide the built-in bottom legend when the parent renders an inline header legend. */
  hideLegend?: boolean;
};

export function TicketTrendChart({
  data,
  height = 140,
  compact = false,
  legendLabels,
  highlightThreshold,
  seriesColors,
  variant = "default",
  hideLegend = false,
}: Props) {
  const { lang, t } = useLang();
  const { theme } = useTheme();

  const isItsm = variant === "itsm";
  const isDenseItsm = isItsm && (compact ? data.length > 10 : data.length > 16);

  const axisFill = isItsm
    ? theme === "dark"
      ? "#CBD5E1"
      : "#64748B"
    : theme === "dark"
      ? "#FFFFFF"
      : "#475569";
  const gridStroke = isItsm
    ? theme === "dark"
      ? "#334155"
      : "#E2E8F0"
    : theme === "dark"
      ? "#E5E7EB"
      : "#cbd5e1ab";
  const legendColor = theme === "dark" ? "#CBD5E1" : "#475569";

  const currentStroke =
    seriesColors?.[0] ??
    (isItsm ? "url(#overviewItsmTrendGradient)" : "url(#overviewTicketTrendGradient)");
  const currentDotColor = seriesColors?.[0] ?? "#2563EB";
  const currentLabelColor =
    seriesColors?.[0] ??
    (isItsm
      ? theme === "dark"
        ? "#26d371"
        : "#0F766E"
      : theme === "dark"
        ? "#26d371"
        : "#22b7af");
  const currentTooltipColor = seriesColors?.[0] ?? "#60A5FA";

  const previousStroke = seriesColors?.[1] ?? (isItsm ? "#94A3B8" : "#C9D1DB");
  const previousDotColor = seriesColors?.[1] ?? (isItsm ? "#94A3B8" : "#BFC7D4");
  const previousActiveDotColor = seriesColors?.[1] ?? (isItsm ? "#94A3B8" : "#AAB4C3");
  const previousLabelColor =
    seriesColors?.[1] ??
    (isItsm
      ? theme === "dark"
        ? "#94A3B8"
        : "#64748B"
      : theme === "dark"
        ? "#f8fafc76"
        : "#33415553");
  const previousTooltipColor = seriesColors?.[1] ?? "#CBD5E1";

  const fontSize = isItsm ? (compact ? 10 : 12) : compact ? 11 : 13;
  const labelFontSize = isItsm ? (compact ? 10 : 12) : compact ? 11 : 15;

  const showPrevious = (legendLabels?.length ?? 2) > 1;

  const currentLegend = legendLabels?.[0] ?? (lang === "cn" ? "当前时间段" : "Current Period");
  const previousLegend = legendLabels?.[1] ?? (lang === "cn" ? "对比时间段" : "Previous Period");

  const fillParent = typeof height === "string";
  const hasAnyValues =
    data.length > 0 && data.some((point) => point.current !== 0 || point.previous !== 0);

  if (!hasAnyValues) {
    return (
      <div
        className={[
          "flex w-full items-center justify-center text-sm text-text-muted",
          fillParent ? "h-full min-h-0" : "",
        ].join(" ")}
        style={fillParent ? undefined : { height }}
      >
        {t.common.noData}
      </div>
    );
  }

  const formatDateTick = (value: unknown) => {
    const raw = String(value);
    if (/^\d{4}-\d{2}$/.test(raw)) {
      const [year, month] = raw.split("-");
      return new Date(Number(year), Number(month) - 1, 1).toLocaleDateString(
        lang === "cn" ? "zh-CN" : "en-US",
        { month: "short" }
      );
    }

    const date = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? parseDateOnly(raw) : new Date(raw);
    if (Number.isNaN(date.getTime())) return raw;

    if (lang === "cn") {
      return `${date.getMonth() + 1}月${date.getDate()}日`;
    }

    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
  };

  const chart = (
    <ResponsiveContainer width="100%" height={fillParent ? "100%" : height}>
      <LineChart
        data={data}
        margin={
          isItsm
            ? {
                top: compact ? 18 : 24,
                right: 12,
                left: 0,
                bottom: hideLegend ? 2 : 6,
              }
            : {
                top: compact ? 16 : 20,
                right: 12,
                left: 0,
                bottom: 0,
              }
        }
      >
        <defs>
          <linearGradient id="overviewTicketTrendGradient" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#25ebb3" />
            <stop offset="50%" stopColor="#3b82f6" />
            <stop offset="100%" stopColor="#cd7364" />
          </linearGradient>
          <linearGradient id="overviewItsmTrendGradient" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#14b8a6" />
            <stop offset="50%" stopColor="#3b82f6" />
            <stop offset="100%" stopColor="#6366f1" />
          </linearGradient>
        </defs>

        <CartesianGrid
          vertical={false}
          stroke={gridStroke}
          strokeWidth={isItsm ? 0.8 : theme === "dark" ? 0.5 : 0.8}
          strokeOpacity={isItsm ? 1 : theme === "dark" ? 0.5 : 0.8}
          strokeDasharray={isItsm ? "4 4" : "5 5"}
        />

        <XAxis
          dataKey="date"
          stroke={isItsm ? undefined : "#94A3B8"}
          axisLine={isItsm ? { stroke: gridStroke } : true}
          tickLine={!isItsm}
          tick={{ fill: axisFill, fontSize }}
          tickMargin={isItsm ? 6 : undefined}
          minTickGap={isItsm ? (compact ? 24 : 18) : undefined}
          padding={isItsm ? { left: 6, right: 6 } : undefined}
          tickFormatter={formatDateTick}
        />

        <YAxis
          allowDecimals={false}
          stroke={isItsm ? undefined : "#94A3B8"}
          axisLine={!isItsm}
          tickLine={!isItsm}
          domain={
            isItsm
              ? [0, (dataMax: number) => (dataMax <= 0 ? 4 : Math.ceil(dataMax * 1.18))]
              : undefined
          }
          width={compact ? 28 : 36}
          tickMargin={isItsm ? 6 : 8}
          tick={{ fill: axisFill, fontSize }}
        />

        {!hideLegend ? (
          <Legend
            verticalAlign="bottom"
            align="center"
            wrapperStyle={{
              paddingBottom: compact ? 0 : 4,
              fontSize: compact ? 12 : 14,
              fontWeight: 600,
              color: legendColor,
            }}
            formatter={(value) => {
              const label = value === "current" ? currentLegend : previousLegend;
              return <span style={{ color: legendColor }}>{label}</span>;
            }}
          />
        ) : null}

        <Tooltip
          content={({ active, payload, label }) => {
            if (!active || !payload?.length) return null;

            const current = payload.find((p) => p.dataKey === "current")?.value;
            const previous = payload.find((p) => p.dataKey === "previous")?.value;

            return (
              <div
                style={{
                  background: "#1E293B",
                  color: "#fff",
                  borderRadius: isItsm ? 10 : 12,
                  padding: isItsm ? "8px 12px" : "10px 14px",
                  boxShadow: "0 8px 20px rgba(0,0,0,.25)",
                }}
              >
                <div
                  style={{
                    marginBottom: isItsm ? 6 : 8,
                    fontWeight: 700,
                    fontSize: isItsm ? 12 : 14,
                  }}
                >
                  {isItsm ? formatDateTick(label) : String(label)}
                </div>
                <div
                  style={{
                    color: currentTooltipColor,
                    fontWeight: 700,
                    fontSize: isItsm ? 12 : 13,
                    marginBottom: showPrevious ? (isItsm ? 3 : 4) : 0,
                  }}
                >
                  {currentLegend}: {current}
                </div>
                {showPrevious ? (
                  <div
                    style={{
                      color: previousTooltipColor,
                      fontWeight: isItsm ? 600 : 700,
                      fontSize: isItsm ? 12 : 13,
                    }}
                  >
                    {previousLegend}: {previous}
                  </div>
                ) : null}
              </div>
            );
          }}
        />

        {showPrevious ? (
          <Line
            type={isItsm ? "monotone" : "natural"}
            dataKey="previous"
            name="previous"
            stroke={previousStroke}
            strokeOpacity={isItsm ? (theme === "dark" ? 0.55 : 0.65) : 1}
            strokeWidth={isItsm ? 1.75 : 2.5}
            strokeDasharray={isItsm ? "4 4" : undefined}
            animationDuration={isItsm ? 1000 : 1800}
            animationEasing={isItsm ? "ease-out" : "ease-in-out"}
            dot={
              isDenseItsm
                ? false
                : {
                    r: isItsm ? (compact ? 2.5 : 3.5) : compact ? 3 : 4,
                    fill: previousDotColor,
                    stroke: "#FFFFFF",
                    strokeWidth: isItsm ? 1.5 : 2,
                  }
            }
            activeDot={{
              r: isItsm ? 4.5 : 5,
              fill: previousActiveDotColor,
              stroke: "#FFFFFF",
              strokeWidth: 2,
            }}
          >
            {!compact && !isDenseItsm ? (
              <LabelList
                dataKey="previous"
                content={(props) => {
                  const val = Number(props.value ?? 0);
                  if (isItsm && val === 0 && data.length > 7) return null;
                  const x = Number(props.x ?? 0);
                  const y = Number(props.y ?? 0);
                  const width = Number(props.width ?? 0);
                  const index = props.index ?? 0;

                  return (
                    <text
                      x={isItsm ? x : x + width / 2 + (index === 0 ? 12 : 0)}
                      y={y - (isItsm ? 10 : 16)}
                      textAnchor="middle"
                      fontSize={labelFontSize}
                      fontWeight={isItsm ? 600 : 700}
                      fill={previousLabelColor}
                    >
                      {props.value}
                    </text>
                  );
                }}
              />
            ) : null}
          </Line>
        ) : null}

        <Line
          type={isItsm ? "monotone" : "natural"}
          dataKey="current"
          name="current"
          stroke={currentStroke}
          strokeWidth={isItsm ? (isDenseItsm ? 2.25 : 2.75) : 3}
          animationDuration={isItsm ? 1000 : 1800}
          animationEasing={isItsm ? "ease-out" : "ease-in-out"}
          dot={(props) => {
            const { cx, cy, payload, index } = props;
            const value = Number(payload?.current ?? 0);
            const isSpike = highlightThreshold != null && value >= highlightThreshold;

            if (isDenseItsm && !isSpike) {
              return <g key={`dot-${index}`} />;
            }

            return (
              <circle
                key={`dot-${index}`}
                cx={cx}
                cy={cy}
                r={isSpike ? (isItsm ? (compact ? 4.5 : 5.5) : 6) : compact ? 3 : 4}
                fill={isSpike ? "#EF4444" : currentDotColor}
                stroke="#ffffff"
                strokeWidth={isItsm ? 1.75 : 2}
              />
            );
          }}
          activeDot={
            isItsm
              ? {
                  r: 5,
                  fill: currentDotColor,
                  stroke: "#ffffff",
                  strokeWidth: 2,
                }
              : undefined
          }
        >
          <LabelList
            dataKey="current"
            content={(props) => {
              const val = Number(props.value ?? 0);
              const isSpike = highlightThreshold != null && val >= highlightThreshold;

              if (isItsm) {
                if (isDenseItsm && !isSpike) return null;
                if (!isDenseItsm && val === 0 && data.length > 7) return null;
              }

              const x = Number(props.x ?? 0);
              const y = Number(props.y ?? 0);
              const width = Number(props.width ?? 0);
              const index = props.index ?? 0;

              return (
                <text
                  x={isItsm ? x : x + width / 2 + (index === 0 ? 12 : 0)}
                  y={y - (isItsm ? 10 : 16)}
                  textAnchor="middle"
                  fontSize={labelFontSize}
                  fontWeight={700}
                  fill={isItsm && isSpike ? "#EF4444" : currentLabelColor}
                >
                  {props.value}
                </text>
              );
            }}
          />
        </Line>
      </LineChart>
    </ResponsiveContainer>
  );

  if (fillParent) {
    return <div className="relative h-full min-h-0 w-full">{chart}</div>;
  }

  return chart;
}
