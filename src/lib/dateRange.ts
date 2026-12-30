export type DateRange = {
  start: string; // "YYYY-MM-DD HH:mm:ss"
  end: string; // "YYYY-MM-DD HH:mm:ss"
};

export type DateOnlyRange = {
  start: string; // "YYYY-MM-DD"
  end: string; // "YYYY-MM-DD"
};

export type DashboardRangePreset =
  | "today"
  | "last-7"
  | "last-14"
  | "last-30"
  | "this-period"
  | "prev-period"
  | "custom";

export type DashboardDateRangeSelection = DateOnlyRange & {
  preset: DashboardRangePreset;
};

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function formatDateTime(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function formatDateOnly(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * Calendar month containing the reference date (1st 00:00:00 → last day 23:59:59).
 */
export function getCurrentMonth(reference: Date = new Date()): DateRange {
  const start = new Date(reference.getFullYear(), reference.getMonth(), 1);
  start.setHours(0, 0, 0, 0);

  const end = new Date(reference.getFullYear(), reference.getMonth() + 1, 0);
  end.setHours(23, 59, 59, 0);

  return { start: formatDateTime(start), end: formatDateTime(end) };
}

/**
 * Calendar month immediately before the month that contains `reference`.
 */
export function getPreviousMonth(reference: Date = new Date()): DateRange {
  const start = new Date(reference.getFullYear(), reference.getMonth() - 1, 1);
  start.setHours(0, 0, 0, 0);

  const end = new Date(reference.getFullYear(), reference.getMonth(), 0);
  end.setHours(23, 59, 59, 0);

  return { start: formatDateTime(start), end: formatDateTime(end) };
}

/**
 * Operational week: Saturday 00:00:00 to the following Friday 23:59:59.
 * Given a reference date, returns the operational week that contains it.
 */
export function getOperationalWeek(reference: Date = new Date()): DateRange {
  const ref = new Date(reference.getFullYear(), reference.getMonth(), reference.getDate());
  // getDay(): Sunday=0 ... Saturday=6. Days since last Saturday.
  const daysSinceSaturday = (ref.getDay() + 1) % 7;
  const start = new Date(ref);
  start.setDate(ref.getDate() - daysSinceSaturday);
  start.setHours(0, 0, 0, 0);

  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  end.setHours(23, 59, 59, 0);

  return { start: formatDateTime(start), end: formatDateTime(end) };
}

/**
 * Build a range from date-only strings (inclusive). Falls back to the current
 * operational week when inputs are missing or invalid.
 */
export function resolveRange(startInput?: string | null, endInput?: string | null): DateRange {
  const week = getOperationalWeek();

  const startValid = startInput && /^\d{4}-\d{2}-\d{2}/.test(startInput);
  const endValid = endInput && /^\d{4}-\d{2}-\d{2}/.test(endInput);

  if (!startValid || !endValid) {
    return week;
  }

  const startDate = startInput.slice(0, 10);
  const endDate = endInput.slice(0, 10);

  return {
    start: `${startDate} 00:00:00`,
    end: `${endDate} 23:59:59`,
  };
}

/** Extract just the YYYY-MM-DD part for input[type=date] values. */
export function toDateInput(dateTime: string): string {
  return dateTime.slice(0, 10);
}

export function parseDateOnly(value: string): Date {
  const [y, m, d] = value.slice(0, 10).split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

/** Inclusive calendar-day count of a range. */
export function inclusiveDayCount(range: DateRange): number {
  const start = parseDateOnly(range.start);
  const end = parseDateOnly(range.end);
  const ms = end.getTime() - start.getTime();
  return Math.max(1, Math.round(ms / 86400000) + 1);
}

/** Every YYYY-MM-DD in the range, inclusive. */
export function eachDate(range: DateRange): string[] {
  const start = parseDateOnly(range.start);
  const end = parseDateOnly(range.end);
  const out: string[] = [];
  for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    out.push(formatDateOnly(d));
  }
  return out;
}

/**
 * Period of the same length immediately before `range`
 * (inclusive days, shifted back).
 */
export function previousPeriod(range: DateRange): DateRange {
  const days = inclusiveDayCount(range);
  const start = parseDateOnly(range.start);
  const prevEnd = new Date(start);
  prevEnd.setDate(prevEnd.getDate() - 1);
  const prevStart = new Date(prevEnd);
  prevStart.setDate(prevStart.getDate() - (days - 1));
  prevStart.setHours(0, 0, 0, 0);
  prevEnd.setHours(23, 59, 59, 0);
  return {
    start: formatDateTime(prevStart),
    end: formatDateTime(prevEnd),
  };
}

/**
 * Operational week immediately preceding the operational week containing `reference`.
 */
export function getPreviousOperationalWeek(reference: Date = new Date()): DateRange {
  const prevRef = new Date(
    reference.getFullYear(),
    reference.getMonth(),
    reference.getDate() - 7
  );
  return getOperationalWeek(prevRef);
}

/**
 * Resolve one of the dashboard Quick Select presets into an inclusive YYYY-MM-DD range.
 * "this-period" / "prev-period" follow the Saturday–Friday operational week.
 */
export function getDashboardPresetRange(
  preset: Exclude<DashboardRangePreset, "custom">,
  reference: Date = new Date()
): DateOnlyRange {
  const today = new Date(reference.getFullYear(), reference.getMonth(), reference.getDate());
  const shiftDays = (delta: number) =>
    formatDateOnly(new Date(today.getFullYear(), today.getMonth(), today.getDate() + delta));

  switch (preset) {
    case "today": {
      const key = formatDateOnly(today);
      return { start: key, end: key };
    }
    case "last-7":
      return { start: shiftDays(-6), end: formatDateOnly(today) };
    case "last-14":
      return { start: shiftDays(-13), end: formatDateOnly(today) };
    case "last-30":
      return { start: shiftDays(-29), end: formatDateOnly(today) };
    case "this-period": {
      const week = getOperationalWeek(today);
      return { start: toDateInput(week.start), end: toDateInput(week.end) };
    }
    case "prev-period": {
      const prev = getPreviousOperationalWeek(today);
      return { start: toDateInput(prev.start), end: toDateInput(prev.end) };
    }
  }
}

export function getDefaultDashboardRange(
  reference: Date = new Date()
): DashboardDateRangeSelection {
  return {
    ...getDashboardPresetRange("this-period", reference),
    preset: "this-period",
  };
}

/**
 * When a range straddles today (e.g. an operational week ending in the future),
 * clamp the effective end date to today so month/year-scoped widgets stay on the
 * active period instead of jumping ahead to a future month/year.
 */
export function clampRangeEndToToday(
  start: string,
  end: string,
  reference: Date = new Date()
): string {
  const today = formatDateOnly(reference);
  if (start <= today && end > today) {
    return today;
  }
  return end;
}

/**
 * Return the calendar { year, month } (1–12) containing the most days in
 * [start, effectiveEnd]. Ties break toward the later month.
 */
export function getDominantMonthForRange(
  start: string,
  end: string,
  reference: Date = new Date()
): { year: number; month: number } {
  const effectiveEnd = clampRangeEndToToday(start, end, reference);
  const counts = new Map<string, number>();

  for (const day of eachDate({
    start: `${start} 00:00:00`,
    end: `${effectiveEnd} 23:59:59`,
  })) {
    const key = day.slice(0, 7);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  let bestKey = effectiveEnd.slice(0, 7);
  let bestCount = -1;
  for (const [key, count] of counts.entries()) {
    if (count > bestCount || (count === bestCount && key > bestKey)) {
      bestKey = key;
      bestCount = count;
    }
  }

  const [y, m] = bestKey.split("-").map(Number);
  return { year: y, month: m };
}

/**
 * Return the calendar year containing the most days in [start, effectiveEnd].
 * Ties break toward the later year.
 */
export function getDominantYearForRange(
  start: string,
  end: string,
  reference: Date = new Date()
): number {
  const effectiveEnd = clampRangeEndToToday(start, end, reference);
  const counts = new Map<number, number>();

  for (const day of eachDate({
    start: `${start} 00:00:00`,
    end: `${effectiveEnd} 23:59:59`,
  })) {
    const y = Number(day.slice(0, 4));
    counts.set(y, (counts.get(y) ?? 0) + 1);
  }

  let bestYear = Number(effectiveEnd.slice(0, 4));
  let bestCount = -1;
  for (const [y, count] of counts.entries()) {
    if (count > bestCount || (count === bestCount && y > bestYear)) {
      bestYear = y;
      bestCount = count;
    }
  }

  return bestYear;
}

const EN_SHORT_MONTHS = [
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

export function formatDashboardRangeLabel(
  start: string,
  end: string,
  lang: "en" | "cn",
  options: { includeYear?: boolean } = {}
): string {
  const { includeYear = true } = options;
  const s = parseDateOnly(start);
  const e = parseDateOnly(end);
  const sameDay =
    s.getFullYear() === e.getFullYear() &&
    s.getMonth() === e.getMonth() &&
    s.getDate() === e.getDate();
  const sameYear = s.getFullYear() === e.getFullYear();

  if (lang === "cn") {
    const sm = s.getMonth() + 1;
    const sd = s.getDate();
    const em = e.getMonth() + 1;
    const ed = e.getDate();

    if (sameDay) {
      return includeYear ? `${s.getFullYear()}年${sm}月${sd}日` : `${sm}月${sd}日`;
    }
    if (!sameYear) {
      return `${s.getFullYear()}年${sm}月${sd}日 – ${e.getFullYear()}年${em}月${ed}日`;
    }
    return includeYear
      ? `${s.getFullYear()}年${sm}月${sd}日 – ${em}月${ed}日`
      : `${sm}月${sd}日 – ${em}月${ed}日`;
  }

  const sMonth = EN_SHORT_MONTHS[s.getMonth()] ?? "";
  const eMonth = EN_SHORT_MONTHS[e.getMonth()] ?? "";

  if (sameDay) {
    return includeYear
      ? `${sMonth} ${s.getDate()}, ${s.getFullYear()}`
      : `${sMonth} ${s.getDate()}`;
  }
  if (!sameYear) {
    return `${sMonth} ${s.getDate()}, ${s.getFullYear()} – ${eMonth} ${e.getDate()}, ${e.getFullYear()}`;
  }
  return includeYear
    ? `${sMonth} ${s.getDate()} – ${eMonth} ${e.getDate()}, ${e.getFullYear()}`
    : `${sMonth} ${s.getDate()} – ${eMonth} ${e.getDate()}`;
}
