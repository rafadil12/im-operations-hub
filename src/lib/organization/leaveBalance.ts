export const ANNUAL_LEAVE_QUOTA = 12;

export type LeaveUsage = {
  requestDate: string;
  days: number;
};

export type LeavePeriod = {
  quota: number;
  start: string;
  end: string;
};

function parseIsoDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

function formatIsoDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function addYears(date: Date, years: number): Date {
  const year = date.getUTCFullYear() + years;
  const month = date.getUTCMonth();
  const day = date.getUTCDate();
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(day, lastDay)));
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

function completedYears(join: Date, on: Date): number {
  let years = on.getUTCFullYear() - join.getUTCFullYear();
  const anniversary = addYears(join, years);
  if (on < anniversary) years -= 1;
  return years;
}

export function roundLeaveDays(value: number): number {
  return Math.round(value * 2) / 2;
}

/** Days counted for a new annual-leave request. Unknown hours are rejected. */
export function annualLeaveDays(startTime: string, endTime: string): 0.5 | 1 | null {
  const start = startTime.slice(0, 5);
  const end = endTime.slice(0, 5);
  if (start === "08:00" && end === "12:00") return 0.5;
  if (start === "13:00" && end === "17:00") return 0.5;
  if (start === "08:00" && end === "17:00") return 1;
  return null;
}

/** Days already stored. Older tickets keep a full day when the hours are outside the current patterns. */
export function countedAnnualLeaveDays(
  startTime: string | null,
  endTime: string | null,
): number {
  if (!startTime || !endTime) return 1;
  return annualLeaveDays(startTime, endTime) ?? 1;
}

/**
 * Annual leave starts on the first anniversary of the join date and lasts
 * until the day before the next anniversary.
 */
export function leavePeriod(joinDate: string | null, requestDate: string): LeavePeriod | null {
  if (!joinDate) return null;
  const join = parseIsoDate(joinDate);
  const on = parseIsoDate(requestDate);
  if (!join || !on || on < join) return null;

  const years = completedYears(join, on);
  if (years < 1) return null;

  const start = addYears(join, years);
  const end = addDays(addYears(join, years + 1), -1);
  return {
    quota: ANNUAL_LEAVE_QUOTA,
    start: formatIsoDate(start),
    end: formatIsoDate(end),
  };
}

export function usedAnnualLeaveDays(period: LeavePeriod | null, usage: LeaveUsage[]): number {
  if (!period) return 0;
  const used = usage.reduce((sum, item) => {
    if (item.requestDate < period.start || item.requestDate > period.end) return sum;
    return sum + item.days;
  }, 0);
  return roundLeaveDays(used);
}

export function remainingAnnualLeave(
  joinDate: string | null,
  requestDate: string,
  usage: LeaveUsage[],
): number {
  const period = leavePeriod(joinDate, requestDate);
  if (!period) return 0;
  return roundLeaveDays(period.quota - usedAnnualLeaveDays(period, usage));
}
