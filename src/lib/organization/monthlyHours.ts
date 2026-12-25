/**
 * Monthly work-hour rule (Opsi A).
 *
 * - Work Hours  = total raw work hours in the month (planned + off-day work + OT).
 *                 Holiday work is included here as well.
 * - If Work Hours <= 173 → Total Hours = Work Hours (everything x1).
 * - If Work Hours  > 173 →
 *     non-holiday hours above 173 are x1.5
 *     holiday work hours are x2 (never double-counted)
 *
 * Example: 210 work hours = 194 normal + 16 holiday
 *   173 + (194 - 173) x 1.5 + 16 x 2 = 236.5
 */

export const MONTHLY_STANDARD_HOURS = 173;
export const MONTHLY_OVERTIME_MULTIPLIER = 1.5;
export const HOLIDAY_MULTIPLIER = 2;

export type MonthlyHoursInput = {
  /** Work hours on non-holiday days (planned + off-day work + OT). */
  normalWorkHours: number;
  /** Work hours on national holiday dates (planned + off-day work + OT). */
  holidayWorkHours: number;
};

export function monthlyWorkHours(input: MonthlyHoursInput): number {
  return nonNegative(input.normalWorkHours) + nonNegative(input.holidayWorkHours);
}

export function calculateMonthlyTotalHours(input: MonthlyHoursInput): number {
  const normal = nonNegative(input.normalWorkHours);
  const holiday = nonNegative(input.holidayWorkHours);
  const workHours = normal + holiday;

  if (workHours <= MONTHLY_STANDARD_HOURS) {
    return workHours;
  }

  const normalAtStandard = Math.min(normal, MONTHLY_STANDARD_HOURS);
  const normalOvertime = Math.max(0, normal - MONTHLY_STANDARD_HOURS);

  return (
    normalAtStandard +
    normalOvertime * MONTHLY_OVERTIME_MULTIPLIER +
    holiday * HOLIDAY_MULTIPLIER
  );
}

function nonNegative(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}
