/**
 * Attendance range of an employee: join_date .. attendance_end_date (inclusive).
 *
 * - attendance_end_date is set when an account is disabled, or when an active
 *   employee is excluded from schedule/attendance (e.g. moved to management).
 * - Schedule and attendance rows after that date are removed.
 */

export const STATUS_REASONS = [
  "RESIGNED",
  "EOC",
  "TRANSFERRED",
  "EXCLUDED_SCHEDULE",
  "OTHER",
] as const;

export type StatusReason = (typeof STATUS_REASONS)[number];

export const STATUS_REASON_LABELS: Record<StatusReason, { en: string; cn: string }> = {
  RESIGNED: { en: "Resigned", cn: "辞职" },
  EOC: { en: "EOC (End Of Contract)", cn: "合同到期 (EOC)" },
  TRANSFERRED: { en: "Transferred", cn: "调岗" },
  EXCLUDED_SCHEDULE: { en: "Exclude from schedule / attendance", cn: "不参加排班 / 考勤" },
  OTHER: { en: "Other", cn: "其他" },
};

export function isStatusReason(value: unknown): value is StatusReason {
  return typeof value === "string" && (STATUS_REASONS as readonly string[]).includes(value);
}

export function isDateOnly(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** Normalizes a DB DATE/DATETIME value (or string) to YYYY-MM-DD, or null. */
export function toDateOnly(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  }
  const text = String(value).slice(0, 10);
  return isDateOnly(text) ? text : null;
}

/** True when `date` (YYYY-MM-DD) is inside join_date .. attendance_end_date. */
export function isWithinAttendanceRange(
  date: string,
  joinDate: string | null,
  endDate: string | null,
): boolean {
  if (joinDate && date < joinDate) return false;
  if (endDate && date > endDate) return false;
  return true;
}
