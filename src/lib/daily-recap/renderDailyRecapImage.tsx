import { ImageResponse } from "next/og";

import { loadAttendanceFont } from "@/lib/attendanceWeComImage";
import { parseDateOnly } from "@/lib/dateRange";
import type {
  DailyRecapAlert,
  DailyRecapBarPoint,
  DailyRecapData,
  DailyRecapDivisionAttendance,
  DailyRecapTrainingDivision,
} from "./types";

const IMAGE_WIDTH = 960;
const IMAGE_HEIGHT = 1152;

const WEEKDAYS_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const WEEKDAYS_CN = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"] as const;
const MONTHS_EN = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function formatRecapDate(dateKey: string): string {
  const date = parseDateOnly(dateKey);
  const day = date.getDay();
  return `${dateKey} (${WEEKDAYS_EN[day] ?? ""} / ${WEEKDAYS_CN[day] ?? ""})`;
}

function formatMonthTitle(monthLabel: string): string {
  const [y, m] = monthLabel.split("-").map(Number);
  return `${MONTHS_EN[(m ?? 1) - 1] ?? "Jan"} ${y} · ${y}年${m}月`;
}

function formatMtdSpan(monthStart: string, recapDate: string, isClosing: boolean): string {
  const monthIdx = Math.max(0, Number(monthStart.slice(5, 7)) - 1);
  const monthName = MONTHS_EN[monthIdx] ?? "Jan";
  const endDay = Number(recapDate.slice(8, 10));
  const span = endDay === 1 ? `${monthName} 1` : `${monthName} 1–${endDay}`;
  return isClosing ? `${span} · Closing 月度结案` : span;
}

function monthNum(monthLabel: string): number {
  return Number(monthLabel.slice(5, 7)) || 1;
}

function monthTagCn(monthLabel: string, isMonthly: boolean): string {
  const m = monthNum(monthLabel);
  return isMonthly ? `${m}月总结` : `MTD ${m}月累计`;
}

function shortMonthTag(monthLabel: string, isMonthly: boolean): string {
  const m = monthNum(monthLabel);
  return isMonthly ? `${m}月总结` : `MTD ${m}月`;
}

function formatMomBadge(momPct: number | null, prevMonthLabel: string): string | undefined {
  if (momPct == null) return undefined;
  const prevM = monthNum(prevMonthLabel);
  const sign = momPct > 0 ? "+" : "";
  return `${sign}${momPct}% vs ${prevM}月`;
}

function formatPointDelta(delta: number | null, prevMonthLabel: string): string | undefined {
  if (delta == null) return undefined;
  const prevM = monthNum(prevMonthLabel);
  if (delta === 0) return `持平 ${prevM}月`;
  const sign = delta > 0 ? "+" : "";
  const formatted = Number.isInteger(delta) ? String(delta) : delta.toFixed(1);
  return `${sign}${formatted}% vs ${prevM}月`;
}

function rateColor(rate: number, hasData = true): string {
  if (!hasData) return "#64748b";
  if (rate >= 90) return "#16a34a";
  if (rate >= 70) return "#d97706";
  return "#dc2626";
}

function divisionAccent(nameEn: string): string {
  const lower = nameEn.toLowerCase();
  if (lower.includes("logistics")) return "#10b981";
  if (lower === "it" || lower.includes("information technology")) return "#0ea5e9";
  if (lower === "mes") return "#6366f1";
  return "#3b82f6";
}

function compactDivisionLabel(item: DailyRecapDivisionAttendance): string {
  const lower = item.nameEn.toLowerCase();
  if (lower.includes("intelligent logistics")) return "Logistics 物流";
  if (item.nameCn && item.nameCn !== item.nameEn) return `${item.nameEn} ${item.nameCn}`;
  return item.nameEn;
}

function shortDivisionName(nameEn: string): string {
  const lower = nameEn.toLowerCase();
  if (lower.includes("logistics")) return "Logistics";
  if (lower === "it" || lower.includes("information technology")) return "IT";
  if (lower === "mes") return "MES";
  return nameEn.slice(0, 10);
}

/** SVG circular progress arc path (clockwise from 12 o'clock). */
function describeArc(
  cx: number,
  cy: number,
  radius: number,
  startDeg: number,
  endDeg: number
): string {
  const rad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const x1 = cx + radius * Math.cos(rad(startDeg));
  const y1 = cy + radius * Math.sin(rad(startDeg));
  const x2 = cx + radius * Math.cos(rad(endDeg));
  const y2 = cy + radius * Math.sin(rad(endDeg));
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

/** Crisp SVG Donut Ring Gauge (used in Attendance & Safety). */
function DonutGauge({
  pct,
  color,
  size = 54,
  strokeWidth = 6,
  trackColor = "#e8eef6",
  centerText,
}: {
  pct: number;
  color: string;
  size?: number;
  strokeWidth?: number;
  trackColor?: string;
  centerText?: string;
}) {
  const clamped = Math.max(0, Math.min(100, pct));
  const half = size / 2;
  const radius = half - strokeWidth / 2 - 1;
  const fullCircle = clamped >= 99.5;
  const arcPath =
    clamped > 0.5 && !fullCircle
      ? describeArc(half, half, radius, 0, (clamped / 100) * 360)
      : null;

  return (
    <div
      style={{
        display: "flex",
        position: "relative",
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle
          cx={half}
          cy={half}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        {fullCircle ? (
          <circle
            cx={half}
            cy={half}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
          />
        ) : arcPath ? (
          <path
            d={arcPath}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
        ) : null}
      </svg>
      {centerText ? (
        <div
          style={{
            display: "flex",
            position: "absolute",
            fontSize: size >= 68 ? 14 : 11,
            fontWeight: 700,
            color,
          }}
        >
          {centerText}
        </div>
      ) : null}
    </div>
  );
}

/** Multi-segment SVG Donut Chart for Training Division Mix (Daily mode). */
function MultiDonutChart({
  segments,
  size = 50,
  strokeWidth = 7,
}: {
  segments: DailyRecapTrainingDivision[];
  size?: number;
  strokeWidth?: number;
}) {
  const total = segments.reduce((sum, s) => sum + s.sessions, 0);
  const half = size / 2;
  const radius = half - strokeWidth / 2 - 1;

  if (total <= 0) {
    return <DonutGauge pct={0} color="#7c3aed" size={size} strokeWidth={strokeWidth} />;
  }

  const arcs = segments.reduce<
    {
      cursor: number;
      items: { key: string; color: string; isFull: boolean; path: string | null }[];
    }
  >(
    (acc, seg) => {
      const sweep = (seg.sessions / total) * 360;
      const start = acc.cursor;
      const end = start + sweep;
      acc.items.push({
        key: seg.nameEn,
        color: divisionAccent(seg.nameEn),
        isFull: sweep >= 359,
        path: sweep < 359 && sweep > 2 ? describeArc(half, half, radius, start, end - 3) : null,
      });
      return { cursor: end, items: acc.items };
    },
    { cursor: 0, items: [] }
  ).items;

  return (
    <div style={{ display: "flex", width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle
          cx={half}
          cy={half}
          r={radius}
          fill="none"
          stroke="#eef2f7"
          strokeWidth={strokeWidth}
        />
        {arcs.map((a) =>
          a.isFull ? (
            <circle
              key={a.key}
              cx={half}
              cy={half}
              r={radius}
              fill="none"
              stroke={a.color}
              strokeWidth={strokeWidth}
            />
          ) : a.path ? (
            <path
              key={a.key}
              d={a.path}
              fill="none"
              stroke={a.color}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
            />
          ) : null
        )}
      </svg>
    </div>
  );
}

function Icon({
  kind,
  color,
  size = 19,
}: {
  kind: "itsm" | "daily" | "sparepart" | "org" | "safety" | "report" | "training";
  color: string;
  size?: number;
}) {
  const stroke = {
    fill: "none",
    stroke: color,
    strokeWidth: 2.2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };

  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      {kind === "itsm" && (
        <g>
          <path d="M4 13a8 8 0 0 1 16 0" {...stroke} />
          <rect x="3" y="13" width="4" height="6" rx="1.5" {...stroke} />
          <rect x="17" y="13" width="4" height="6" rx="1.5" {...stroke} />
        </g>
      )}
      {kind === "daily" && (
        <g>
          <rect x="3" y="4" width="18" height="17" rx="2.5" {...stroke} />
          <path d="M8 2.5v3M16 2.5v3M3 9.5h18M8.5 14l2.2 2.2 4.8-4.8" {...stroke} />
        </g>
      )}
      {kind === "sparepart" && (
        <g>
          <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" {...stroke} />
          <path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" {...stroke} />
        </g>
      )}
      {kind === "org" && (
        <g>
          <circle cx="9" cy="8" r="3" {...stroke} />
          <path d="M3.5 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5" {...stroke} />
          <circle cx="17" cy="9" r="2.2" {...stroke} />
          <path d="M16.5 14.5c2.2.3 4 1.8 4 4.5" {...stroke} />
        </g>
      )}
      {kind === "safety" && (
        <g>
          <path d="M12 3l7 3v5.5c0 4.5-3 7.8-7 9.5-4-1.7-7-5-7-9.5V6l7-3z" {...stroke} />
          <path d="M9 12l2 2 4-4" {...stroke} />
        </g>
      )}
      {kind === "report" && (
        <g>
          <path d="M6 3h9l4 4v14H6V3z" {...stroke} />
          <path d="M15 3v4h4M9.5 12h6M9.5 16h4" {...stroke} />
        </g>
      )}
      {kind === "training" && (
        <g>
          <path d="M2 9l10-5 10 5-10 5-10-5z" {...stroke} />
          <path d="M6 11.5v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5" {...stroke} />
        </g>
      )}
    </svg>
  );
}

function CardHeader({
  icon,
  accent,
  softBg,
  title,
  tag,
  deltaBadge,
}: {
  icon: "itsm" | "daily" | "sparepart" | "org";
  accent: string;
  softBg: string;
  title: string;
  tag: string;
  deltaBadge?: string;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 14,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 32,
            height: 32,
            borderRadius: 9,
            backgroundColor: softBg,
          }}
        >
          <Icon kind={icon} color={accent} size={18} />
        </div>
        <div style={{ display: "flex", fontSize: 15.5, fontWeight: 700, color: "#0f172a" }}>
          {title}
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        {deltaBadge ? (
          <div
            style={{
              display: "flex",
              padding: "3px 8px",
              borderRadius: 999,
              backgroundColor: softBg,
              color: accent,
              fontSize: 11,
              fontWeight: 700,
            }}
          >
            {deltaBadge}
          </div>
        ) : null}
        <div
          style={{
            display: "flex",
            padding: "3px 9px",
            borderRadius: 999,
            backgroundColor: "#f1f5f9",
            color: "#64748b",
            fontSize: 11,
            fontWeight: 700,
          }}
        >
          {tag}
        </div>
      </div>
    </div>
  );
}

function KpiCell({
  value,
  label,
  color = "#0f172a",
  highlight,
  divider = false,
  flex = 1,
  valueSize = 34,
}: {
  value: string;
  label: string;
  color?: string;
  highlight?: "danger" | "warning";
  divider?: boolean;
  flex?: number;
  valueSize?: number;
}) {
  const bg =
    highlight === "danger"
      ? "#fef2f2"
      : highlight === "warning"
        ? "#fffbeb"
        : "transparent";

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        flex,
        justifyContent: "center",
        padding: highlight ? "8px 10px" : "4px 10px",
        borderRadius: highlight ? 11 : 0,
        backgroundColor: bg,
        borderLeft: divider && !highlight ? "1px solid #eef2f7" : "none",
      }}
    >
      <div
        style={{
          display: "flex",
          fontSize: valueSize,
          fontWeight: 700,
          color,
          lineHeight: 1,
        }}
      >
        {value}
      </div>
      <div style={{ display: "flex", fontSize: 11.5, color: "#64748b", marginTop: 6 }}>
        {label}
      </div>
    </div>
  );
}

/** CHART TYPE 1: Smooth SVG Area + Line Chart (ITSM). */
function AreaLineChart({
  points,
  color,
  fillId,
  caption,
}: {
  points: DailyRecapBarPoint[];
  color: string;
  fillId: string;
  caption: string;
}) {
  const W = 408;
  const H = 56;
  const PAD_Y = 8;
  const n = Math.max(1, points.length);
  const maxVal = Math.max(1, ...points.map((p) => p.value));
  const hasAny = points.some((p) => p.value > 0);

  const coords = points.map((pt, idx) => {
    const x = ((idx + 0.5) / n) * W;
    const y = H - PAD_Y - (pt.value / maxVal) * (H - PAD_Y * 2);
    return { x, y, pt };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");

  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${H} L ${coords[0].x.toFixed(1)} ${H} Z`
      : "";

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        marginTop: 14,
        paddingTop: 12,
        borderTop: "1px solid #f1f5f9",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 6,
        }}
      >
        <div style={{ display: "flex", fontSize: 10.5, fontWeight: 700, color: "#94a3b8" }}>
          {caption}
        </div>
        {!hasAny ? (
          <div style={{ display: "flex", fontSize: 10.5, color: "#cbd5e1" }}>
            No activity · 暂无记录
          </div>
        ) : null}
      </div>

      {/* Aligned value labels above dots */}
      <div style={{ display: "flex", width: "100%", marginBottom: 2 }}>
        {points.map((pt) => (
          <div
            key={pt.key}
            style={{
              display: "flex",
              flex: 1,
              justifyContent: "center",
              fontSize: 11,
              fontWeight: 700,
              color: pt.value > 0 ? (pt.isCurrent ? "#0f172a" : "#475569") : "#cbd5e1",
            }}
          >
            {pt.value > 0 ? pt.value : "—"}
          </div>
        ))}
      </div>

      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <defs>
          <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.26" />
            <stop offset="100%" stopColor={color} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <line x1="0" y1={H - 1} x2={W} y2={H - 1} stroke="#e8eef6" strokeWidth="1" />
        <line
          x1="0"
          y1={Math.round(H / 2)}
          x2={W}
          y2={Math.round(H / 2)}
          stroke="#f1f5f9"
          strokeWidth="1"
          strokeDasharray="3 3"
        />
        {hasAny && areaPath ? <path d={areaPath} fill={`url(#${fillId})`} /> : null}
        {hasAny && linePath ? (
          <path
            d={linePath}
            fill="none"
            stroke={color}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}
        {coords.map((c) => (
          <circle
            key={c.pt.key}
            cx={c.x}
            cy={c.y}
            r={c.pt.isCurrent ? 4.8 : 3.6}
            fill={c.pt.isCurrent ? color : "#ffffff"}
            stroke={color}
            strokeWidth={c.pt.isCurrent ? 2 : 2.2}
          />
        ))}
      </svg>

      {/* Aligned x-axis labels */}
      <div style={{ display: "flex", width: "100%", marginTop: 5 }}>
        {points.map((pt) => (
          <div
            key={pt.key}
            style={{
              display: "flex",
              flex: 1,
              flexDirection: "column",
              alignItems: "center",
            }}
          >
            <div
              style={{
                display: "flex",
                fontSize: 10.5,
                fontWeight: 700,
                color: pt.isCurrent ? "#0f172a" : "#64748b",
              }}
            >
              {pt.label}
            </div>
            <div style={{ display: "flex", fontSize: 9, color: "#94a3b8", marginTop: 1 }}>
              {pt.sublabel}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** CHART TYPE 2: Rounded Vertical Column Bar Chart (Daily Ops). */
function VerticalBarChart({
  points,
  color,
  softColor,
  caption,
}: {
  points: DailyRecapBarPoint[];
  color: string;
  softColor: string;
  caption: string;
}) {
  const maxVal = Math.max(1, ...points.map((p) => p.value));
  const hasAny = points.some((p) => p.value > 0);
  const BAR_MAX_H = 52;
  const barWidth = points.length >= 6 ? 32 : 38;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        marginTop: 14,
        paddingTop: 12,
        borderTop: "1px solid #f1f5f9",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 6,
        }}
      >
        <div style={{ display: "flex", fontSize: 10.5, fontWeight: 700, color: "#94a3b8" }}>
          {caption}
        </div>
        {!hasAny ? (
          <div style={{ display: "flex", fontSize: 10.5, color: "#cbd5e1" }}>
            No activity · 暂无记录
          </div>
        ) : null}
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: 8,
          height: BAR_MAX_H + 40,
          paddingLeft: 4,
          paddingRight: 4,
        }}
      >
        {points.map((pt) => {
          const barH =
            pt.value > 0 ? Math.max(9, Math.round((pt.value / maxVal) * BAR_MAX_H)) : 4;
          const fill = pt.value > 0 ? (pt.isCurrent ? color : softColor) : "#e8eef6";

          return (
            <div
              key={pt.key}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                flex: 1,
              }}
            >
              <div
                style={{
                  display: "flex",
                  height: 16,
                  alignItems: "center",
                  fontSize: 11,
                  fontWeight: 700,
                  color: pt.value > 0 ? (pt.isCurrent ? "#0f172a" : "#475569") : "transparent",
                }}
              >
                {pt.value > 0 ? pt.value : "0"}
              </div>
              <div
                style={{
                  display: "flex",
                  width: barWidth,
                  height: barH,
                  borderRadius: 6,
                  backgroundColor: fill,
                }}
              />
              <div
                style={{
                  display: "flex",
                  marginTop: 5,
                  fontSize: 10.5,
                  fontWeight: 700,
                  color: pt.isCurrent ? "#0f172a" : "#64748b",
                }}
              >
                {pt.label}
              </div>
              <div style={{ display: "flex", fontSize: 9, color: "#94a3b8", marginTop: 1 }}>
                {pt.sublabel}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** CHART TYPE 3: Grouped Dual-Bar Chart — Stock In (Emerald) vs Stock Out (Amber) (Sparepart). */
function GroupedDualBarChart({
  points,
  caption,
}: {
  points: DailyRecapBarPoint[];
  caption: string;
}) {
  const maxVal = Math.max(
    1,
    ...points.flatMap((p) => [p.value, p.secondaryValue ?? 0])
  );
  const BAR_MAX_H = 54;
  const singleW = points.length >= 6 ? 14 : 17;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        marginTop: 14,
        paddingTop: 12,
        borderTop: "1px solid #f1f5f9",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 6,
        }}
      >
        <div style={{ display: "flex", fontSize: 10.5, fontWeight: 700, color: "#94a3b8" }}>
          {caption}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <div
              style={{
                display: "flex",
                width: 7,
                height: 7,
                borderRadius: 2,
                backgroundColor: "#10b981",
              }}
            />
            <div style={{ display: "flex", fontSize: 9.5, fontWeight: 700, color: "#64748b" }}>
              In 入库
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <div
              style={{
                display: "flex",
                width: 7,
                height: 7,
                borderRadius: 2,
                backgroundColor: "#f59e0b",
              }}
            />
            <div style={{ display: "flex", fontSize: 9.5, fontWeight: 700, color: "#64748b" }}>
              Out 领用
            </div>
          </div>
        </div>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: 6,
          height: BAR_MAX_H + 40,
          paddingLeft: 4,
          paddingRight: 4,
        }}
      >
        {points.map((pt) => {
          const inVal = pt.secondaryValue ?? 0;
          const outVal = pt.value;
          const inH = inVal > 0 ? Math.max(8, Math.round((inVal / maxVal) * BAR_MAX_H)) : 4;
          const outH = outVal > 0 ? Math.max(8, Math.round((outVal / maxVal) * BAR_MAX_H)) : 4;

          return (
            <div
              key={pt.key}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                flex: 1,
              }}
            >
              <div style={{ display: "flex", alignItems: "flex-end", gap: 3 }}>
                {/* In bar */}
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                  <div
                    style={{
                      display: "flex",
                      height: 14,
                      alignItems: "center",
                      fontSize: 9.5,
                      fontWeight: 700,
                      color: inVal > 0 ? "#059669" : "transparent",
                    }}
                  >
                    {inVal > 0 ? inVal : "0"}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      width: singleW,
                      height: inH,
                      borderRadius: 4,
                      backgroundColor:
                        inVal > 0 ? (pt.isCurrent ? "#059669" : "#6ee7b7") : "#e8eef6",
                    }}
                  />
                </div>

                {/* Out bar */}
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                  <div
                    style={{
                      display: "flex",
                      height: 14,
                      alignItems: "center",
                      fontSize: 9.5,
                      fontWeight: 700,
                      color: outVal > 0 ? "#b45309" : "transparent",
                    }}
                  >
                    {outVal > 0 ? outVal : "0"}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      width: singleW,
                      height: outH,
                      borderRadius: 4,
                      backgroundColor:
                        outVal > 0 ? (pt.isCurrent ? "#d97706" : "#fcd34d") : "#e8eef6",
                    }}
                  />
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  marginTop: 5,
                  fontSize: 10.5,
                  fontWeight: 700,
                  color: pt.isCurrent ? "#0f172a" : "#64748b",
                }}
              >
                {pt.label}
              </div>
              <div style={{ display: "flex", fontSize: 9, color: "#94a3b8", marginTop: 1 }}>
                {pt.sublabel}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** CHART TYPE 4: Target-Line Dot Trend with 90% Dashed Threshold (Monthly Attendance). */
function AttendanceTargetLineChart({
  points,
  caption,
}: {
  points: DailyRecapBarPoint[];
  caption: string;
}) {
  const W = 408;
  const H = 56;
  const MIN_Y = 75;
  const MAX_Y = 100;
  const PAD_Y = 8;
  const n = Math.max(1, points.length);

  const mapY = (val: number) => {
    const clamped = Math.max(MIN_Y, Math.min(MAX_Y, val));
    return H - PAD_Y - ((clamped - MIN_Y) / (MAX_Y - MIN_Y)) * (H - PAD_Y * 2);
  };

  const targetY = mapY(90);

  const activeCoords = points
    .map((pt, idx) => ({
      x: ((idx + 0.5) / n) * W,
      y: mapY(pt.value),
      pt,
    }))
    .filter((c) => c.pt.value > 0);

  const linePath = activeCoords
    .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        marginTop: 14,
        paddingTop: 12,
        borderTop: "1px solid #f1f5f9",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 6,
        }}
      >
        <div style={{ display: "flex", fontSize: 10.5, fontWeight: 700, color: "#94a3b8" }}>
          {caption}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
          <div
            style={{
              display: "flex",
              width: 12,
              height: 2,
              backgroundColor: "#16a34a",
            }}
          />
          <div style={{ display: "flex", fontSize: 9.5, fontWeight: 700, color: "#16a34a" }}>
            90% Target 目标
          </div>
        </div>
      </div>

      {/* Aligned % values */}
      <div style={{ display: "flex", width: "100%", marginBottom: 2 }}>
        {points.map((pt) => (
          <div
            key={pt.key}
            style={{
              display: "flex",
              flex: 1,
              justifyContent: "center",
              fontSize: 10,
              fontWeight: 700,
              color:
                pt.value > 0
                  ? pt.isCurrent
                    ? "#0f172a"
                    : rateColor(pt.value, true)
                  : "#cbd5e1",
            }}
          >
            {pt.value > 0 ? `${pt.value.toFixed(1)}%` : "—"}
          </div>
        ))}
      </div>

      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <line x1="0" y1={H - 1} x2={W} y2={H - 1} stroke="#e8eef6" strokeWidth="1" />
        {/* 90% Target dashed reference line */}
        <line
          x1="0"
          y1={targetY}
          x2={W}
          y2={targetY}
          stroke="#16a34a"
          strokeOpacity="0.55"
          strokeWidth="1.5"
          strokeDasharray="4 4"
        />
        {linePath ? (
          <path
            d={linePath}
            fill="none"
            stroke="#0284c7"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}
        {activeCoords.map((c) => {
          const dotColor = rateColor(c.pt.value, true);
          return (
            <circle
              key={c.pt.key}
              cx={c.x}
              cy={c.y}
              r={c.pt.isCurrent ? 5.2 : 4}
              fill={c.pt.isCurrent ? dotColor : "#ffffff"}
              stroke={dotColor}
              strokeWidth="2.3"
            />
          );
        })}
      </svg>

      <div style={{ display: "flex", width: "100%", marginTop: 5 }}>
        {points.map((pt) => (
          <div
            key={pt.key}
            style={{
              display: "flex",
              flex: 1,
              flexDirection: "column",
              alignItems: "center",
            }}
          >
            <div
              style={{
                display: "flex",
                fontSize: 10.5,
                fontWeight: 700,
                color: pt.isCurrent ? "#0f172a" : "#64748b",
              }}
            >
              {pt.label}
            </div>
            <div style={{ display: "flex", fontSize: 9, color: "#94a3b8", marginTop: 1 }}>
              {pt.sublabel}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Compact 6-month micro bar strip for bottom-row cards (Safety & Report in Monthly mode). */
function Micro6MonthBars({
  points,
  color,
  softColor,
  isPercentage = false,
}: {
  points: DailyRecapBarPoint[];
  color: string;
  softColor: string;
  isPercentage?: boolean;
}) {
  const maxVal = isPercentage ? 100 : Math.max(1, ...points.map((p) => p.value));
  const MAX_H = 26;

  return (
    <div
      style={{
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "space-between",
        gap: 6,
        marginTop: 6,
      }}
    >
      {points.map((pt) => {
        const barH =
          pt.value > 0 ? Math.max(6, Math.round((pt.value / maxVal) * MAX_H)) : 3;
        return (
          <div
            key={pt.key}
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              flex: 1,
            }}
          >
            <div
              style={{
                display: "flex",
                fontSize: 9,
                fontWeight: 700,
                color: pt.value > 0 ? (pt.isCurrent ? "#0f172a" : "#64748b") : "transparent",
                marginBottom: 2,
              }}
            >
              {pt.value > 0 ? (isPercentage ? `${Math.round(pt.value)}` : pt.value) : "0"}
            </div>
            <div
              style={{
                display: "flex",
                width: 24,
                height: barH,
                borderRadius: 4,
                backgroundColor: pt.value > 0 ? (pt.isCurrent ? color : softColor) : "#e2e8f0",
              }}
            />
            <div
              style={{
                display: "flex",
                fontSize: 9,
                fontWeight: pt.isCurrent ? 700 : 400,
                color: pt.isCurrent ? "#0f172a" : "#94a3b8",
                marginTop: 3,
              }}
            >
              {pt.sublabel}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Compact 6-month violet SVG micro-sparkline (Training in Monthly mode). */
function Micro6MonthSparkline({
  points,
  color,
}: {
  points: DailyRecapBarPoint[];
  color: string;
}) {
  const W = 256;
  const H = 30;
  const PAD = 5;
  const n = Math.max(1, points.length);
  const maxVal = Math.max(1, ...points.map((p) => p.value));
  const hasAny = points.some((p) => p.value > 0);

  const coords = points.map((pt, idx) => ({
    x: ((idx + 0.5) / n) * W,
    y: H - PAD - (pt.value / maxVal) * (H - PAD * 2),
    pt,
  }));
  const linePath = coords
    .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");
  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${H} L ${coords[0].x.toFixed(1)} ${H} Z`
      : "";

  return (
    <div style={{ display: "flex", flexDirection: "column", marginTop: 4 }}>
      <div style={{ display: "flex", width: "100%", marginBottom: 1 }}>
        {points.map((pt) => (
          <div
            key={pt.key}
            style={{
              display: "flex",
              flex: 1,
              justifyContent: "center",
              fontSize: 9.5,
              fontWeight: 700,
              color: pt.value > 0 ? (pt.isCurrent ? "#0f172a" : "#64748b") : "#cbd5e1",
            }}
          >
            {pt.value}
          </div>
        ))}
      </div>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <defs>
          <linearGradient id="trainSparkGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={color} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {hasAny ? <path d={areaPath} fill="url(#trainSparkGrad)" /> : null}
        {hasAny ? (
          <path
            d={linePath}
            fill="none"
            stroke={color}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}
        {coords.map((c) => (
          <circle
            key={c.pt.key}
            cx={c.x}
            cy={c.y}
            r={c.pt.isCurrent ? 3.8 : 2.8}
            fill={c.pt.isCurrent ? color : "#ffffff"}
            stroke={color}
            strokeWidth="1.8"
          />
        ))}
      </svg>
      <div style={{ display: "flex", width: "100%", marginTop: 2 }}>
        {points.map((pt) => (
          <div
            key={pt.key}
            style={{
              display: "flex",
              flex: 1,
              justifyContent: "center",
              fontSize: 9,
              fontWeight: pt.isCurrent ? 700 : 400,
              color: pt.isCurrent ? "#0f172a" : "#94a3b8",
            }}
          >
            {pt.sublabel}
          </div>
        ))}
      </div>
    </div>
  );
}

function DivisionBar({ item }: { item: DailyRecapDivisionAttendance }) {
  const dot = divisionAccent(item.nameEn);
  const bar = rateColor(item.attendanceRate, item.scored > 0);
  const widthPct = item.scored > 0 ? Math.min(100, Math.max(5, item.attendanceRate)) : 0;

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, width: 118 }}>
        <div
          style={{
            display: "flex",
            width: 7,
            height: 7,
            borderRadius: 999,
            backgroundColor: dot,
          }}
        />
        <div style={{ display: "flex", fontSize: 12, fontWeight: 700, color: "#334155" }}>
          {compactDivisionLabel(item)}
        </div>
      </div>
      <div
        style={{
          display: "flex",
          flex: 1,
          height: 9,
          borderRadius: 999,
          backgroundColor: "#eef2f7",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            display: "flex",
            width: `${widthPct}%`,
            height: "100%",
            borderRadius: 999,
            backgroundColor: bar,
          }}
        />
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          width: 48,
          fontSize: 12,
          fontWeight: 700,
          color: bar,
        }}
      >
        {item.scored > 0 ? `${item.attendanceRate.toFixed(1)}%` : "—"}
      </div>
    </div>
  );
}

/** Dedicated executive Anomaly Strip directly beneath the header (指标和异常). */
function AnomalyStrip({ alerts }: { alerts: DailyRecapAlert[] }) {
  const hasAlerts = alerts.length > 0;
  const hasDanger = alerts.some((a) => a.severity === "danger");

  if (!hasAlerts) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginTop: 12,
          padding: "9px 16px",
          borderRadius: 14,
          backgroundColor: "#ecfdf5",
          border: "1px solid #bbf7d0",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <svg width={16} height={16} viewBox="0 0 24 24">
            <circle
              cx="12"
              cy="12"
              r="9.5"
              fill="#dcfce7"
              stroke="#16a34a"
              strokeWidth="2.2"
            />
            <path
              d="M8.5 12.2l2.3 2.3 4.8-5"
              fill="none"
              stroke="#16a34a"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <div style={{ display: "flex", fontSize: 12.5, fontWeight: 700, color: "#15803d" }}>
            Anomalies · 异常提醒
          </div>
          <div style={{ display: "flex", color: "#86efac", fontSize: 12 }}>|</div>
          <div style={{ display: "flex", fontSize: 12, fontWeight: 700, color: "#166534" }}>
            No Active Anomalies · 当前运行正常无异常
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 11, fontWeight: 700, color: "#15803d" }}>
          All 7 Modules On Track · 全部7项达标
        </div>
      </div>
    );
  }

  const maxVisible = alerts.length > 4 ? 3 : 4;
  const visibleAlerts = alerts.slice(0, maxVisible);
  const overflowCount = alerts.length - visibleAlerts.length;
  const affectedModules = new Set(alerts.map((a) => a.module)).size;
  const normalModules = Math.max(0, 7 - affectedModules);

  const stripBg = hasDanger ? "#fff5f5" : "#fffbeb";
  const stripBorder = hasDanger ? "#fecaca" : "#fde68a";
  const titleColor = hasDanger ? "#b91c1c" : "#b45309";
  const iconStroke = hasDanger ? "#dc2626" : "#d97706";

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        marginTop: 12,
        padding: "8px 14px",
        borderRadius: 14,
        backgroundColor: stripBg,
        border: `1px solid ${stripBorder}`,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <svg width={16} height={16} viewBox="0 0 24 24">
            <path
              d="M12 3.5L2.8 19.5h18.4L12 3.5z"
              fill="none"
              stroke={iconStroke}
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path
              d="M12 9.5v4.5M12 17h.01"
              fill="none"
              stroke={iconStroke}
              strokeWidth="2.3"
              strokeLinecap="round"
            />
          </svg>
          <div style={{ display: "flex", fontSize: 12.5, fontWeight: 700, color: titleColor }}>
            Anomalies · 异常提醒
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 7, marginLeft: 4 }}>
          {visibleAlerts.map((alert, idx) => {
            const isDanger = alert.severity === "danger";
            const dotColor = isDanger ? "#dc2626" : "#d97706";
            const chipBorder = isDanger ? "#fca5a5" : "#fcd34d";
            const valColor = isDanger ? "#b91c1c" : "#b45309";
            return (
              <div
                key={`${alert.module}-${alert.labelEn}-${idx}`}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "4px 10px",
                  borderRadius: 999,
                  backgroundColor: "#ffffff",
                  border: `1px solid ${chipBorder}`,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    width: 6,
                    height: 6,
                    borderRadius: 999,
                    backgroundColor: dotColor,
                  }}
                />
                <div style={{ display: "flex", fontSize: 11.5, fontWeight: 700, color: "#334155" }}>
                  {alert.labelEn} {alert.labelCn}
                </div>
                <div style={{ display: "flex", fontSize: 12, fontWeight: 700, color: valColor }}>
                  {alert.value}
                </div>
              </div>
            );
          })}
          {overflowCount > 0 ? (
            <div
              style={{
                display: "flex",
                padding: "4px 9px",
                borderRadius: 999,
                backgroundColor: "#ffffff",
                border: `1px solid ${stripBorder}`,
                fontSize: 11,
                fontWeight: 700,
                color: titleColor,
              }}
            >
              +{overflowCount} 更多
            </div>
          ) : null}
        </div>
      </div>

      {alerts.length <= 2 && normalModules > 0 ? (
        <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
          <div
            style={{
              display: "flex",
              width: 6,
              height: 6,
              borderRadius: 999,
              backgroundColor: "#16a34a",
            }}
          />
          <div style={{ display: "flex", fontSize: 11, fontWeight: 700, color: "#15803d" }}>
            Other {normalModules} Modules Normal · 其余{normalModules}项正常
          </div>
        </div>
      ) : null}
    </div>
  );
}

export async function renderDailyRecapImage(data: DailyRecapData): Promise<Buffer> {
  const fonts = await loadAttendanceFont();
  const fontFamily = fonts.regular ? '"Attendance Sans", sans-serif' : "sans-serif";
  const isMonthly = data.mode === "monthly";

  const hasAlerts = data.alerts.length > 0;
  const hasDanger = data.alerts.some((a) => a.severity === "danger");

  const statusBg = !hasAlerts ? "#ecfdf5" : hasDanger ? "#fef2f2" : "#fffbeb";
  const statusBorder = !hasAlerts ? "#86efac" : hasDanger ? "#fca5a5" : "#fcd34d";
  const statusDot = !hasAlerts ? "#16a34a" : hasDanger ? "#ef4444" : "#f59e0b";
  const statusColor = !hasAlerts ? "#15803d" : hasDanger ? "#b91c1c" : "#b45309";
  const statusText = !hasAlerts
    ? "All Normal · 无异常"
    : `${data.alerts.length} ${data.alerts.length === 1 ? "Anomaly" : "Anomalies"} · ${data.alerts.length}项异常`;

  const mtdSpan = formatMtdSpan(data.monthStart, data.recapDate, data.isMonthClosing);
  const periodTag = monthTagCn(data.monthLabel, isMonthly);
  const compactMonthTag = shortMonthTag(data.monthLabel, isMonthly);

  const itsmDelta = isMonthly
    ? formatMomBadge(data.itsm.momPct, data.prevMonthLabel)
    : data.itsm.dayTotal > 0
      ? `+${data.itsm.dayTotal} 昨日`
      : undefined;

  const dailyOpDelta = isMonthly
    ? formatMomBadge(data.dailyOperation.momPct, data.prevMonthLabel)
    : data.dailyOperation.dayTotal > 0
      ? `+${data.dailyOperation.dayTotal} 昨日`
      : undefined;

  const sparepartDelta = isMonthly
    ? formatMomBadge(data.sparepart.momOutPct, data.prevMonthLabel)
    : data.sparepart.dayOutQty > 0
      ? `Out ${data.sparepart.dayOutQty} 昨日`
      : undefined;

  const attendanceDelta = isMonthly
    ? formatPointDelta(data.organization.momRateDelta, data.prevMonthLabel)
    : undefined;

  const safetyMom = isMonthly
    ? formatPointDelta(data.safety.momScoreDelta, data.prevMonthLabel)
    : undefined;

  const reportMom = isMonthly
    ? formatPointDelta(data.report.momSubmissionDelta, data.prevMonthLabel)
    : undefined;

  const trainingMom = isMonthly
    ? formatMomBadge(data.training.momPct, data.prevMonthLabel)
    : undefined;

  const orgRateColor = rateColor(
    data.organization.attendanceRate,
    data.organization.scoredCount > 0
  );
  const safetyColor = rateColor(data.safety.safetyScore, true);
  const reportComplete =
    data.report.expectedCount > 0 &&
    data.report.submittedCount >= data.report.expectedCount;
  const reportColor = reportComplete
    ? "#16a34a"
    : data.report.submittedCount > 0
      ? "#d97706"
      : "#475569";

  const reportSlots = Math.max(1, data.report.expectedCount || 4);
  const stockInText =
    data.sparepart.mtdInQty > 0 ? `+${data.sparepart.mtdInQty}` : "0";
  const submissionRateText =
    data.report.expectedCount > 0 ? `${Math.round(data.report.submissionRate)}%` : "—";
  const onTimeText =
    data.report.submittedCount > 0 ? `${Math.round(data.report.onTimeRate)}%` : "—";

  const reportDailyPill = `${monthNum(data.monthLabel)}月 · ${data.report.weekLabel.replace(/^Week\s+/i, "W")}`;

  const response = new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width: "100%",
          height: "100%",
          backgroundColor: "#f3f6fb",
          padding: 22,
          fontFamily,
        }}
      >
        {/* 1. CLEAN EXECUTIVE HEADER */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "18px 22px",
            backgroundColor: "#ffffff",
            border: "1px solid #e2eaf3",
            borderTop: `4px solid ${isMonthly ? "#4f46e5" : "#2563eb"}`,
            borderRadius: 18,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
              <div style={{ display: "flex", fontSize: 24, fontWeight: 700, color: "#0f172a" }}>
                {isMonthly ? "Monthly Operations Review" : "Daily Operations Report"}
              </div>
              <div
                style={{
                  display: "flex",
                  fontSize: 17,
                  fontWeight: 700,
                  color: isMonthly ? "#4f46e5" : "#2563eb",
                }}
              >
                {isMonthly ? "智能制造部运营月报" : "智能制造部运营日报"}
              </div>
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                marginTop: 5,
                fontSize: 12.5,
                color: "#64748b",
              }}
            >
              <div
                style={{
                  display: "flex",
                  fontWeight: isMonthly ? 700 : 400,
                  color: isMonthly ? "#334155" : "#64748b",
                }}
              >
                {isMonthly ? formatMonthTitle(data.monthLabel) : formatRecapDate(data.recapDate)}
              </div>
              <div style={{ display: "flex", color: "#cbd5e1", marginLeft: 10, marginRight: 10 }}>
                |
              </div>
              <div
                style={{
                  display: "flex",
                  fontWeight: isMonthly ? 400 : 700,
                  color: isMonthly ? "#64748b" : "#334155",
                }}
              >
                {isMonthly ? "Full Month Closing · 月度完整汇总" : `MTD 本月累计: ${mtdSpan}`}
              </div>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "7px 14px",
              borderRadius: 999,
              backgroundColor: statusBg,
              border: `1.5px solid ${statusBorder}`,
            }}
          >
            <div
              style={{
                display: "flex",
                width: 8,
                height: 8,
                borderRadius: 999,
                backgroundColor: statusDot,
              }}
            />
            <div style={{ display: "flex", fontSize: 12.5, fontWeight: 700, color: statusColor }}>
              {statusText}
            </div>
          </div>
        </div>

        {/* 1.5. EXECUTIVE ANOMALY STRIP (指标和异常) */}
        <AnomalyStrip alerts={data.alerts} />

        {/* 2. ROW 1: ITSM (Area Line Chart) + DAILY OPS (Vertical Bar Chart) */}
        <div style={{ display: "flex", gap: 16, marginTop: 14 }}>
          {/* 1. ITSM -> Smooth Area + Line Chart */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              flex: 1,
              backgroundColor: "#ffffff",
              border: "1px solid #e2eaf3",
              borderRadius: 18,
              padding: "18px 18px 14px 18px",
            }}
          >
            <CardHeader
              icon="itsm"
              accent="#2563eb"
              softBg="#eff6ff"
              title="ITSM · 工单"
              tag={periodTag}
              deltaBadge={itsmDelta}
            />
            <div style={{ display: "flex", alignItems: "stretch", gap: 4 }}>
              <KpiCell
                value={String(data.itsm.mtdTotal)}
                label={isMonthly ? "Total · 本月" : "Total · 累计"}
                color="#2563eb"
              />
              <KpiCell
                value={String(data.itsm.mtdClosed)}
                label="Closed · 闭环"
                color="#16a34a"
                divider
              />
              <KpiCell
                value={String(data.itsm.activeOpenTotal)}
                label="Open · 待处理"
                color={data.itsm.activeOpenTotal > 0 ? "#dc2626" : "#16a34a"}
                highlight={data.itsm.activeOpenTotal > 0 ? "danger" : undefined}
                divider
              />
            </div>
            <AreaLineChart
              points={data.itsm.trendMonthly}
              color="#2563eb"
              fillId="itsmAreaGrad"
              caption={
                isMonthly
                  ? "6-Month Trend · 近6个月工单"
                  : "Monthly Weekly Trend · 本月按周工单"
              }
            />
          </div>

          {/* 2. DAILY OPS -> Vertical Column Bar Chart */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              flex: 1,
              backgroundColor: "#ffffff",
              border: "1px solid #e2eaf3",
              borderRadius: 18,
              padding: "18px 18px 14px 18px",
            }}
          >
            <CardHeader
              icon="daily"
              accent="#059669"
              softBg="#ecfdf5"
              title="Daily Ops · 日常运维"
              tag={periodTag}
              deltaBadge={dailyOpDelta}
            />
            <div style={{ display: "flex", alignItems: "stretch", gap: 4 }}>
              <KpiCell
                value={String(data.dailyOperation.mtdTotal)}
                label={isMonthly ? "Total · 本月" : "Total · 累计"}
                color="#0f172a"
              />
              <KpiCell
                value={String(data.dailyOperation.mtdCompleted)}
                label="Done · 完成"
                color="#16a34a"
                divider
              />
              <KpiCell
                value={String(data.dailyOperation.activePendingTotal)}
                label="Open · 未闭环"
                color={data.dailyOperation.activePendingTotal > 0 ? "#d97706" : "#16a34a"}
                highlight={data.dailyOperation.activePendingTotal > 0 ? "warning" : undefined}
                divider
              />
            </div>
            <VerticalBarChart
              points={data.dailyOperation.trendMonthly}
              color="#059669"
              softColor="#6ee7b7"
              caption={
                isMonthly
                  ? "6-Month Trend · 近6个月运维"
                  : "Monthly Weekly Trend · 本月按周运维"
              }
            />
          </div>
        </div>

        {/* 3. ROW 2: SPAREPART (Grouped Dual-Bar In vs Out) + ATTENDANCE (Donut + Target Line / Division Bars) */}
        <div style={{ display: "flex", gap: 16, marginTop: 14 }}>
          {/* 3. SPAREPART -> Grouped Dual-Bar (In vs Out) */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              flex: 1,
              backgroundColor: "#ffffff",
              border: "1px solid #e2eaf3",
              borderRadius: 18,
              padding: "18px 18px 14px 18px",
            }}
          >
            <CardHeader
              icon="sparepart"
              accent="#d97706"
              softBg="#fffbeb"
              title="Sparepart · 备品备件"
              tag={`${data.sparepart.totalItems} 项`}
              deltaBadge={sparepartDelta}
            />
            <div style={{ display: "flex", alignItems: "stretch", gap: 4 }}>
              <KpiCell
                value={stockInText}
                label="In · 本月入库"
                color={data.sparepart.mtdInQty > 0 ? "#16a34a" : "#0f172a"}
              />
              <KpiCell
                value={String(data.sparepart.mtdOutQty)}
                label="Out · 本月领用"
                color="#2563eb"
                divider
              />
              <KpiCell
                value={String(data.sparepart.lowStockCount)}
                label={
                  data.sparepart.zeroStockCount > 0
                    ? `Low 低库存 · 缺货${data.sparepart.zeroStockCount}`
                    : "Low · 低库存"
                }
                color={data.sparepart.lowStockCount > 0 ? "#dc2626" : "#16a34a"}
                highlight={data.sparepart.lowStockCount > 0 ? "danger" : undefined}
                divider
              />
            </div>
            <GroupedDualBarChart
              points={data.sparepart.trendMonthly}
              caption={
                isMonthly ? "6-Month In vs Out · 近6月出入库" : "Weekly In vs Out · 本月出入库"
              }
            />
          </div>

          {/* 4. ATTENDANCE -> Donut Gauge + 90% Target Line (Monthly) OR Donut + Division Bars (Daily) */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              flex: 1,
              justifyContent: "space-between",
              backgroundColor: "#ffffff",
              border: "1px solid #e2eaf3",
              borderRadius: 18,
              padding: isMonthly ? "18px 18px 14px 18px" : "18px 18px 18px 18px",
            }}
          >
            <CardHeader
              icon="org"
              accent="#0284c7"
              softBg="#f0f9ff"
              title="Attendance · 组织考勤"
              tag={`${data.organization.totalPersonnel} Staff 人`}
              deltaBadge={attendanceDelta}
            />

            {isMonthly && data.organization.trend6m.length > 0 ? (
              <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <DonutGauge
                    pct={data.organization.attendanceRate}
                    color={orgRateColor}
                    size={54}
                    strokeWidth={6}
                  />
                  <div style={{ display: "flex", flex: 1, alignItems: "stretch", gap: 4 }}>
                    <KpiCell
                      value={
                        data.organization.scoredCount > 0
                          ? `${data.organization.attendanceRate.toFixed(1)}%`
                          : "—"
                      }
                      label="Rate · 出勤率"
                      color={orgRateColor}
                      flex={1.3}
                      valueSize={30}
                    />
                    <KpiCell
                      value={String(data.organization.presentCount)}
                      label="Present · 出勤"
                      color="#16a34a"
                      divider
                      valueSize={30}
                    />
                    <KpiCell
                      value={`${data.organization.leaveCount}/${data.organization.absentCount}`}
                      label="Leave · 请/缺"
                      color={
                        data.organization.absentCount > 0
                          ? "#dc2626"
                          : data.organization.leaveCount > 0
                            ? "#d97706"
                            : "#64748b"
                      }
                      divider
                      flex={1.1}
                      valueSize={30}
                    />
                  </div>
                </div>
                <AttendanceTargetLineChart
                  points={data.organization.trend6m}
                  caption="6-Month Attendance Rate · 近6个月出勤率"
                />
              </div>
            ) : (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  flex: 1,
                  justifyContent: "space-between",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "10px 14px",
                    borderRadius: 14,
                    backgroundColor: "#f8fafc",
                    border: "1px solid #eef2f7",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                    <DonutGauge
                      pct={data.organization.attendanceRate}
                      color={orgRateColor}
                      size={66}
                      strokeWidth={7}
                      centerText={
                        data.organization.scoredCount > 0
                          ? `${Math.round(data.organization.attendanceRate)}%`
                          : "—"
                      }
                    />
                    <div style={{ display: "flex", flexDirection: "column" }}>
                      <div
                        style={{
                          display: "flex",
                          fontSize: 30,
                          fontWeight: 700,
                          color: orgRateColor,
                          lineHeight: 1,
                        }}
                      >
                        {data.organization.scoredCount > 0
                          ? `${data.organization.attendanceRate.toFixed(1)}%`
                          : "—"}
                      </div>
                      <div style={{ display: "flex", fontSize: 11, color: "#64748b", marginTop: 4 }}>
                        MTD Rate · 本月出勤率
                      </div>
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: 12 }}>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                      <div style={{ display: "flex", fontSize: 20, fontWeight: 700, color: "#16a34a" }}>
                        {data.organization.presentCount}
                      </div>
                      <div style={{ display: "flex", fontSize: 10, color: "#64748b" }}>出勤</div>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                      <div style={{ display: "flex", fontSize: 20, fontWeight: 700, color: "#d97706" }}>
                        {data.organization.leaveCount}
                      </div>
                      <div style={{ display: "flex", fontSize: 10, color: "#64748b" }}>请假</div>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                      <div
                        style={{
                          display: "flex",
                          fontSize: 20,
                          fontWeight: 700,
                          color: data.organization.absentCount > 0 ? "#dc2626" : "#94a3b8",
                        }}
                      >
                        {data.organization.absentCount}
                      </div>
                      <div style={{ display: "flex", fontSize: 10, color: "#64748b" }}>缺勤</div>
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 11,
                    marginTop: 12,
                  }}
                >
                  {data.organization.divisions.slice(0, 3).map((div) => (
                    <DivisionBar key={div.nameEn} item={div} />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 4. ROW 3: SAFETY (Donut + 6M Bars) · REPORT (Milestone / 6M Bars) · TRAINING (Division Donut / 6M Sparkline) */}
        <div style={{ display: "flex", gap: 16, marginTop: 14, flex: 1 }}>
          {/* 5. SAFETY */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              flex: 1,
              justifyContent: "space-between",
              backgroundColor: "#ffffff",
              border: "1px solid #e2eaf3",
              borderRadius: 18,
              padding: "16px 18px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                <Icon kind="safety" color="#16a34a" size={18} />
                <div style={{ display: "flex", fontSize: 14.5, fontWeight: 700, color: "#0f172a" }}>
                  Safety · 安全
                </div>
              </div>
              <div
                style={{
                  display: "flex",
                  padding: "2px 8px",
                  borderRadius: 999,
                  backgroundColor: isMonthly && safetyMom ? "#ecfdf5" : "#f1f5f9",
                  fontSize: 10.5,
                  color: isMonthly && safetyMom ? "#15803d" : "#64748b",
                  fontWeight: 700,
                }}
              >
                {safetyMom ?? shortMonthTag(data.safety.monthLabel, isMonthly)}
              </div>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginTop: 4,
              }}
            >
              <div style={{ display: "flex", flexDirection: "column" }}>
                <div
                  style={{
                    display: "flex",
                    fontSize: 36,
                    fontWeight: 700,
                    color: safetyColor,
                    lineHeight: 1,
                  }}
                >
                  {data.safety.safetyScore}%
                </div>
                <div style={{ display: "flex", fontSize: 11, color: "#64748b", marginTop: 4 }}>
                  Done {data.safety.overallCompletion}% · Closure {data.safety.closureRate}%
                </div>
              </div>
              <DonutGauge
                pct={data.safety.safetyScore}
                color={safetyColor}
                size={46}
                strokeWidth={5.5}
              />
            </div>

            {isMonthly && data.safety.trend6m.length > 0 ? (
              <Micro6MonthBars
                points={data.safety.trend6m}
                color="#16a34a"
                softColor="#86efac"
                isPercentage
              />
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <div
                  style={{
                    display: "flex",
                    width: "100%",
                    height: 8,
                    borderRadius: 999,
                    backgroundColor: "#eef2f7",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      width: `${Math.min(100, Math.max(0, data.safety.safetyScore))}%`,
                      height: "100%",
                      borderRadius: 999,
                      backgroundColor: safetyColor,
                    }}
                  />
                </div>
                <div style={{ display: "flex", fontSize: 11, color: "#64748b" }}>
                  Safety Score · {data.safety.monthLabel}
                </div>
              </div>
            )}
          </div>

          {/* 6. REPORT */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              flex: 1,
              justifyContent: "space-between",
              backgroundColor: "#ffffff",
              border: "1px solid #e2eaf3",
              borderRadius: 18,
              padding: "16px 18px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                <Icon kind="report" color="#4f46e5" size={18} />
                <div style={{ display: "flex", fontSize: 14.5, fontWeight: 700, color: "#0f172a" }}>
                  Report · 周报
                </div>
              </div>
              <div
                style={{
                  display: "flex",
                  padding: "2px 8px",
                  borderRadius: 999,
                  backgroundColor: "#eef2ff",
                  fontSize: 10.5,
                  color: "#4f46e5",
                  fontWeight: 700,
                }}
              >
                {reportMom ?? (isMonthly ? compactMonthTag : reportDailyPill)}
              </div>
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                marginTop: 4,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  justifyContent: "space-between",
                }}
              >
                <div style={{ display: "flex", alignItems: "baseline", gap: 7 }}>
                  <div
                    style={{
                      display: "flex",
                      fontSize: 36,
                      fontWeight: 700,
                      color: reportColor,
                      lineHeight: 1,
                    }}
                  >
                    {data.report.submittedCount}/{data.report.expectedCount}
                  </div>
                  <div style={{ display: "flex", fontSize: 11.5, color: "#64748b" }}>
                    {data.report.unit === "weeks" ? "Weeks 周" : "Submitted 已交"}
                  </div>
                </div>
                <div style={{ display: "flex", fontSize: 13, fontWeight: 700, color: reportColor }}>
                  {submissionRateText}
                </div>
              </div>
              <div style={{ display: "flex", fontSize: 11, color: "#64748b", marginTop: 4 }}>
                {data.report.unit === "weeks"
                  ? `${data.report.submittedAreaCount}/${data.report.expectedAreaCount} Area Reports · 部门周报`
                  : data.report.pendingAreas.length === 0
                    ? "All Areas Submitted · 全部门已交"
                    : `Pending 待交: ${data.report.pendingAreas.map((a) => a.nameEn).join(", ")}`}
              </div>
            </div>

            {isMonthly && data.report.trend6m.length > 0 ? (
              <Micro6MonthBars
                points={data.report.trend6m}
                color="#4f46e5"
                softColor="#a5b4fc"
                isPercentage
              />
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={{ display: "flex", gap: 6 }}>
                  {Array.from({ length: reportSlots }).map((_, idx) => {
                    const filled = idx < data.report.submittedCount;
                    return (
                      <div
                        key={idx}
                        style={{
                          display: "flex",
                          flex: 1,
                          height: 8,
                          borderRadius: 999,
                          backgroundColor: filled ? "#16a34a" : "#e2e8f0",
                        }}
                      />
                    );
                  })}
                </div>
                <div style={{ display: "flex", fontSize: 11, color: "#64748b" }}>
                  On-Time 准时率 {onTimeText}
                </div>
              </div>
            )}
          </div>

          {/* 7. TRAINING */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              flex: 1,
              justifyContent: "space-between",
              backgroundColor: "#ffffff",
              border: "1px solid #e2eaf3",
              borderRadius: 18,
              padding: "16px 18px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                <Icon kind="training" color="#7c3aed" size={18} />
                <div style={{ display: "flex", fontSize: 14.5, fontWeight: 700, color: "#0f172a" }}>
                  Training · 培训
                </div>
              </div>
              <div
                style={{
                  display: "flex",
                  padding: "2px 8px",
                  borderRadius: 999,
                  backgroundColor: "#f5f3ff",
                  fontSize: 10.5,
                  color: "#7c3aed",
                  fontWeight: 700,
                }}
              >
                {trainingMom ?? compactMonthTag}
              </div>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginTop: 4,
              }}
            >
              <div style={{ display: "flex", flexDirection: "column" }}>
                <div style={{ display: "flex", alignItems: "baseline", gap: 7 }}>
                  <div
                    style={{
                      display: "flex",
                      fontSize: 36,
                      fontWeight: 700,
                      color: "#7c3aed",
                      lineHeight: 1,
                    }}
                  >
                    {data.training.mtdSessions}
                  </div>
                  <div style={{ display: "flex", fontSize: 11.5, color: "#64748b" }}>
                    Sessions 场
                  </div>
                </div>
                <div style={{ display: "flex", fontSize: 11, color: "#64748b", marginTop: 4 }}>
                  {data.training.mtdParticipants} People 人次 · {data.training.mtdUniqueParticipants}{" "}
                  Unique
                </div>
              </div>
              <MultiDonutChart segments={data.training.byDivision} size={46} strokeWidth={6} />
            </div>

            {isMonthly && data.training.trend6m.length > 0 ? (
              <Micro6MonthSparkline points={data.training.trend6m} color="#7c3aed" />
            ) : (
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                {data.training.byDivision.slice(0, 3).map((div) => (
                  <div
                    key={div.nameEn}
                    style={{ display: "flex", alignItems: "center", gap: 4 }}
                  >
                    <div
                      style={{
                        display: "flex",
                        width: 7,
                        height: 7,
                        borderRadius: 999,
                        backgroundColor: divisionAccent(div.nameEn),
                      }}
                    />
                    <div style={{ display: "flex", fontSize: 10.5, fontWeight: 700, color: "#475569" }}>
                      {shortDivisionName(div.nameEn)} {div.sessions}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* 5. QUIET FOOTER */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginTop: 14,
            padding: "0 6px",
            fontSize: 11.5,
            color: "#94a3b8",
          }}
        >
          <div style={{ display: "flex" }}>IM Operations Hub · 智能制造部</div>
          <div style={{ display: "flex" }}>{data.generatedAt}</div>
        </div>
      </div>
    ),
    {
      width: IMAGE_WIDTH,
      height: IMAGE_HEIGHT,
      ...(fonts.regular
        ? {
            fonts: [
              {
                name: "Attendance Sans",
                data: fonts.regular,
                weight: 400 as const,
                style: "normal" as const,
              },
              {
                name: "Attendance Sans",
                data: fonts.bold ?? fonts.regular,
                weight: 700 as const,
                style: "normal" as const,
              },
            ],
          }
        : {}),
    }
  );

  return Buffer.from(await response.arrayBuffer());
}
