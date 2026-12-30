"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import {
  formatDashboardRangeLabel,
  formatDateOnly,
  getDashboardPresetRange,
  parseDateOnly,
  type DashboardDateRangeSelection,
  type DashboardRangePreset,
} from "@/lib/dateRange";
import { getDict, useLang } from "@/lib/i18n";

type QuickPreset = Exclude<DashboardRangePreset, "custom">;

type DateRangePickerProps = {
  value: DashboardDateRangeSelection;
  onChange: (next: DashboardDateRangeSelection) => void;
  align?: "left" | "right";
  loading?: boolean;
  className?: string;
};

const WEEKDAYS_EN = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"] as const;
const WEEKDAYS_CN = ["一", "二", "三", "四", "五", "六", "日"] as const;
const SHORT_MONTHS_EN = [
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

const QUICK_PRESET_ORDER: QuickPreset[] = [
  "today",
  "last-7",
  "last-14",
  "last-30",
  "this-period",
  "prev-period",
];

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function toKey(year: number, month: number, day: number): string {
  return `${year}-${pad(month)}-${pad(day)}`;
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

/** Monday-first weekday index (0 = Mon ... 6 = Sun). */
function mondayIndex(year: number, month: number, day: number): number {
  const js = new Date(year, month - 1, day).getDay();
  return (js + 6) % 7;
}

function formatMonthTitle(year: number, month: number, lang: "en" | "cn"): string {
  if (lang === "cn") return `${year}年${month}月`;
  return `${SHORT_MONTHS_EN[month - 1] ?? ""} ${year}`;
}

function buildCalendarCells(viewYear: number, viewMonth: number) {
  const firstDow = mondayIndex(viewYear, viewMonth, 1);
  const dim = daysInMonth(viewYear, viewMonth);
  const prevMonth = viewMonth === 1 ? 12 : viewMonth - 1;
  const prevYear = viewMonth === 1 ? viewYear - 1 : viewYear;
  const nextMonth = viewMonth === 12 ? 1 : viewMonth + 1;
  const nextYear = viewMonth === 12 ? viewYear + 1 : viewYear;
  const prevDim = daysInMonth(prevYear, prevMonth);

  const cells: {
    year: number;
    month: number;
    day: number;
    key: string;
    inMonth: boolean;
  }[] = [];

  for (let i = firstDow - 1; i >= 0; i -= 1) {
    const day = prevDim - i;
    cells.push({
      year: prevYear,
      month: prevMonth,
      day,
      key: toKey(prevYear, prevMonth, day),
      inMonth: false,
    });
  }

  for (let day = 1; day <= dim; day += 1) {
    cells.push({
      year: viewYear,
      month: viewMonth,
      day,
      key: toKey(viewYear, viewMonth, day),
      inMonth: true,
    });
  }

  let nextDay = 1;
  while (cells.length < 42) {
    cells.push({
      year: nextYear,
      month: nextMonth,
      day: nextDay,
      key: toKey(nextYear, nextMonth, nextDay),
      inMonth: false,
    });
    nextDay += 1;
  }

  return cells;
}

export function DateRangePicker({
  value,
  onChange,
  align = "right",
  loading = false,
  className = "",
}: DateRangePickerProps) {
  const { lang } = useLang();
  const t = getDict(lang);
  const pickerT = t.dateRangePicker;
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);

  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DashboardDateRangeSelection>(value);
  const [pickingEnd, setPickingEnd] = useState(false);
  const [hoverKey, setHoverKey] = useState<string | null>(null);

  const initialEnd = parseDateOnly(value.end);
  const [viewYear, setViewYear] = useState(() => initialEnd.getFullYear());
  const [viewMonth, setViewMonth] = useState(() => initialEnd.getMonth() + 1);

  const [todayKey, setTodayKey] = useState(() => formatDateOnly(new Date()));

  const toggleOpen = () => {
    if (!open) {
      const endDate = parseDateOnly(value.end);
      setTodayKey(formatDateOnly(new Date()));
      setDraft(value);
      setViewYear(endDate.getFullYear());
      setViewMonth(endDate.getMonth() + 1);
      setPickingEnd(false);
      setHoverKey(null);
    }
    setOpen((prev) => !prev);
  };

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [open]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      setOpen(false);
    }
  };

  const shiftMonth = (delta: number) => {
    let nextMonth = viewMonth + delta;
    let nextYear = viewYear;
    if (nextMonth < 1) {
      nextMonth = 12;
      nextYear -= 1;
    } else if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    }
    setViewYear(nextYear);
    setViewMonth(nextMonth);
  };

  const selectPreset = (preset: QuickPreset) => {
    const nextRange = getDashboardPresetRange(preset);
    const endDate = parseDateOnly(nextRange.end);
    setDraft({ ...nextRange, preset });
    setViewYear(endDate.getFullYear());
    setViewMonth(endDate.getMonth() + 1);
    setPickingEnd(false);
    setHoverKey(null);
  };

  const handleDayClick = (cell: { year: number; month: number; key: string; inMonth: boolean }) => {
    if (!pickingEnd) {
      setDraft({
        start: cell.key,
        end: cell.key,
        preset: "custom",
      });
      setPickingEnd(true);
      setHoverKey(null);
    } else {
      const [start, end] =
        cell.key < draft.start ? [cell.key, draft.start] : [draft.start, cell.key];
      setDraft({
        start,
        end,
        preset: "custom",
      });
      setPickingEnd(false);
      setHoverKey(null);
    }

    if (!cell.inMonth) {
      setViewYear(cell.year);
      setViewMonth(cell.month);
    }
  };

  const handleApply = () => {
    onChange(draft);
    setOpen(false);
  };

  const calendarCells = useMemo(
    () => buildCalendarCells(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const previewRange = useMemo(() => {
    if (pickingEnd && hoverKey) {
      return hoverKey < draft.start
        ? { start: hoverKey, end: draft.start }
        : { start: draft.start, end: hoverKey };
    }
    return { start: draft.start, end: draft.end };
  }, [draft.end, draft.start, hoverKey, pickingEnd]);

  const presetLabels: Record<QuickPreset, string> = {
    today: pickerT.today,
    "last-7": pickerT.last7Days,
    "last-14": pickerT.last14Days,
    "last-30": pickerT.last30Days,
    "this-period": pickerT.thisPeriod,
    "prev-period": pickerT.prevPeriod,
  };

  const badgeLabels: Record<DashboardRangePreset, string> = {
    today: pickerT.badgeToday,
    "last-7": pickerT.badge7d,
    "last-14": pickerT.badge14d,
    "last-30": pickerT.badge30d,
    "this-period": pickerT.badgePeriod,
    "prev-period": pickerT.badgePeriod,
    custom: pickerT.badgeCustom,
  };

  const triggerRangeText = formatDashboardRangeLabel(value.start, value.end, lang, {
    includeYear: true,
  });
  const footerRangeText = formatDashboardRangeLabel(previewRange.start, previewRange.end, lang, {
    includeYear: false,
  });
  const weekdays = lang === "cn" ? WEEKDAYS_CN : WEEKDAYS_EN;

  return (
    <div ref={rootRef} className={`relative inline-block ${className}`} onKeyDown={onKeyDown}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-haspopup="dialog"
        aria-label={pickerT.selectDateRange}
        onClick={toggleOpen}
        className={[
          "inline-flex items-center gap-2.5 rounded-full border bg-surface px-3.5 py-2 text-xs shadow-xs transition-all sm:text-[13px]",
          open
            ? "border-accent ring-2 ring-accent/15"
            : "border-accent/60 hover:border-accent",
        ].join(" ")}
      >
        <Calendar
          className={[
            "size-4 shrink-0 text-accent",
            loading ? "animate-pulse" : "",
          ].join(" ")}
          aria-hidden
        />

        <span
          suppressHydrationWarning
          className="whitespace-nowrap font-medium tabular-nums text-text"
        >
          {triggerRangeText}
        </span>

        <span className="whitespace-nowrap rounded-md bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent">
          {badgeLabels[value.preset]}
        </span>

        <ChevronDown
          className={[
            "size-4 shrink-0 text-text-muted transition-transform duration-150",
            open ? "rotate-180" : "",
          ].join(" ")}
          aria-hidden
        />
      </button>

      {open ? (
        <div
          id={panelId}
          role="dialog"
          aria-label={pickerT.selectDateRange}
          className={[
            "absolute z-40 mt-2 w-[min(calc(100vw-2rem),448px)] overflow-hidden rounded-2xl border border-border bg-surface shadow-[0_20px_50px_var(--shadow-color)] sm:w-[448px]",
            align === "right" ? "left-0 sm:left-auto sm:right-0" : "left-0",
          ].join(" ")}
        >
          <div className="grid grid-cols-1 sm:grid-cols-[148px_1fr]">
            {/* Left Quick Select Sidebar */}
            <div className="border-b border-border-subtle bg-bg/45 p-3 sm:border-b-0 sm:border-r">
              <p className="px-2.5 pb-2 pt-0.5 text-[10px] font-semibold uppercase tracking-wider text-text-dim">
                {pickerT.quickSelect}
              </p>

              <div className="grid grid-cols-2 gap-1 sm:flex sm:flex-col">
                {QUICK_PRESET_ORDER.map((preset) => {
                  const active = draft.preset === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => selectPreset(preset)}
                      className={[
                        "w-full rounded-xl px-3 py-2 text-left text-xs transition-colors",
                        active
                          ? "bg-accent font-medium text-white shadow-xs"
                          : "font-normal text-text hover:bg-surface-hover",
                      ].join(" ")}
                    >
                      {presetLabels[preset]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Calendar + Footer */}
            <div className="flex flex-col p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  aria-label={t.common.previousMonth}
                  onClick={() => shiftMonth(-1)}
                  className="inline-flex size-8 items-center justify-center rounded-lg border border-border bg-surface text-text-muted transition-colors hover:bg-surface-hover hover:text-text"
                >
                  <ChevronLeft className="size-4" aria-hidden />
                </button>

                <span className="text-sm font-semibold text-text">
                  {formatMonthTitle(viewYear, viewMonth, lang)}
                </span>

                <button
                  type="button"
                  aria-label={t.common.nextMonth}
                  onClick={() => shiftMonth(1)}
                  className="inline-flex size-8 items-center justify-center rounded-lg border border-border bg-surface text-text-muted transition-colors hover:bg-surface-hover hover:text-text"
                >
                  <ChevronRight className="size-4" aria-hidden />
                </button>
              </div>

              <div className="mb-1.5 grid grid-cols-7">
                {weekdays.map((day) => (
                  <div
                    key={day}
                    className="py-1 text-center text-[11px] font-semibold uppercase tracking-wide text-text-dim"
                  >
                    {day}
                  </div>
                ))}
              </div>

              <div
                className="grid grid-cols-7 gap-y-1"
                onMouseLeave={() => setHoverKey(null)}
              >
                {calendarCells.map((cell) => {
                  const isStart = cell.key === previewRange.start;
                  const isEnd = cell.key === previewRange.end;
                  const isSingle = isStart && isEnd;
                  const inRange =
                    cell.key >= previewRange.start && cell.key <= previewRange.end;
                  const isMiddle = inRange && !isStart && !isEnd;
                  const isToday = cell.key === todayKey;

                  let surfaceClass = "";
                  if (isSingle) {
                    surfaceClass = cell.inMonth
                      ? "rounded-lg bg-accent font-semibold text-white"
                      : "rounded-lg bg-accent/55 font-medium text-white";
                  } else if (isStart) {
                    surfaceClass = cell.inMonth
                      ? "rounded-l-lg bg-accent font-semibold text-white"
                      : "rounded-l-lg bg-accent/55 font-medium text-white";
                  } else if (isEnd) {
                    surfaceClass = cell.inMonth
                      ? "rounded-r-lg bg-accent font-semibold text-white"
                      : "rounded-r-lg bg-accent/55 font-medium text-white";
                  } else if (isMiddle) {
                    surfaceClass = cell.inMonth
                      ? "bg-accent-soft text-text"
                      : "bg-accent-soft/65 text-text-muted";
                  } else {
                    surfaceClass = cell.inMonth
                      ? "rounded-lg text-text hover:bg-surface-hover"
                      : "rounded-lg text-text-dim/60 hover:bg-surface-hover";
                  }

                  const todayRingClass = isToday
                    ? isStart || isEnd
                      ? "ring-2 ring-inset ring-white/80"
                      : "border-[1.5px] border-accent font-semibold"
                    : "";

                  return (
                    <button
                      key={cell.key}
                      type="button"
                      onClick={() => handleDayClick(cell)}
                      onMouseEnter={() => {
                        if (pickingEnd) setHoverKey(cell.key);
                      }}
                      aria-pressed={isStart || isEnd}
                      className={[
                        "flex h-9 w-full items-center justify-center text-xs tabular-nums transition-colors",
                        surfaceClass,
                        todayRingClass,
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      {cell.day}
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 flex items-center justify-between gap-3 border-t border-border-subtle pt-3">
                <span
                  suppressHydrationWarning
                  className="truncate text-xs font-semibold tabular-nums text-text"
                >
                  {footerRangeText}
                </span>

                <button
                  type="button"
                  onClick={handleApply}
                  className="shrink-0 rounded-xl bg-accent px-5 py-2 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-90"
                >
                  {t.common.apply}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
