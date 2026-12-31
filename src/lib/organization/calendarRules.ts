export type CalendarCode = "D" | "1" | "4" | "OFF";

export type RotationLock = {
  /** The date is a rotation transition OFF day. */
  rotationOff: boolean;
  /** Shift the employee rotates into on this date. */
  rotatesTo: "D/S" | "N/S" | null;
};

/** Real calendar date in YYYY-MM-DD form. */
export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

/** Own calendar entries are editable only in months after the current one. */
export function isFutureCalendarMonth(date: string, now = new Date()): boolean {
  const current = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  return date.slice(0, 7) > current;
}

/**
 * Mirrors the schedule calendar locks. `code` null means removing an entry.
 * Returns an error message, or null when the change is allowed.
 */
export function calendarChangeError(
  date: string,
  code: CalendarCode | null,
  lock: RotationLock,
  now = new Date(),
): string | null {
  if (!isFutureCalendarMonth(date, now)) {
    return `${date} is locked. Only future months can be edited.`;
  }
  if (lock.rotationOff) {
    return `${date} is a rotation day off and cannot be changed.`;
  }
  if (code === null) return null;
  if (lock.rotatesTo === "N/S") {
    return `${date} is a night rotation day and cannot be changed.`;
  }
  if (lock.rotatesTo === "D/S" && code !== "OFF") {
    return `${date} is a day rotation day. Only OFF can be set.`;
  }
  return null;
}
