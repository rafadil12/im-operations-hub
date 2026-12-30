export type OvertimeScheduleType = "D" | "N" | "1" | "4" | "OFF" | string | null | undefined;

const DAY_MINUTES = 24 * 60;
const SHIFT_1_OT_START = 17 * 60 + 45;
const DAY_SHIFT_END = 20 * 60;
// Staying from 17:45 until 20:00 completes a D shift (10.5h = 8h + 2.5h).
const SHIFT_1_TO_DAY_SHIFT_HOURS = 2.5;

export function timeToMinutes(value: string | null | undefined): number | null {
  if (!value) return null;
  const [hours, minutes] = value.slice(0, 5).split(":").map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  return hours * 60 + minutes;
}

function requestWindow(start: string | null | undefined, end: string | null | undefined) {
  const startMinutes = timeToMinutes(start);
  let endMinutes = timeToMinutes(end);
  if (startMinutes == null || endMinutes == null) return null;
  if (endMinutes <= startMinutes) endMinutes += DAY_MINUTES;
  return { start: startMinutes, end: endMinutes };
}

/** Minute of the request day from which overtime is counted for a schedule. */
export function overtimeStartMinutes(schedule: OvertimeScheduleType, requestStart = 0): number {
  if (schedule === "D") return DAY_SHIFT_END;
  if (schedule === "N") return requestStart >= 12 * 60 ? 8 * 60 + DAY_MINUTES : 8 * 60;
  if (schedule === "4") return 13 * 60;
  return SHIFT_1_OT_START;
}

/**
 * Approved overtime hours, counted in full hours from the overtime start.
 * On shift 1 and OFF days, working from 17:45 through 20:00 counts as 2.5h,
 * plus full hours after 20:00.
 */
export function overtimeHours(
  schedule: OvertimeScheduleType,
  start: string | null | undefined,
  end: string | null | undefined,
): number {
  const window = requestWindow(start, end);
  if (!window) return 0;

  const usesDayShiftTier = schedule !== "D" && schedule !== "N" && schedule !== "4";
  if (usesDayShiftTier && window.start <= SHIFT_1_OT_START && window.end >= DAY_SHIFT_END) {
    return SHIFT_1_TO_DAY_SHIFT_HOURS + Math.floor((window.end - DAY_SHIFT_END) / 60);
  }

  const from = Math.max(window.start, overtimeStartMinutes(schedule, window.start));
  return Math.max(0, Math.floor((window.end - from) / 60));
}

/** Regular hours worked on an OFF day: 08:00–17:00 minus the 12:00–13:00 lunch. */
export function offDayRegularHours(
  start: string | null | undefined,
  end: string | null | undefined,
): number {
  const window = requestWindow(start, end);
  if (!window) return 0;
  const worked = Math.min(window.end, 17 * 60) - Math.max(window.start, 8 * 60);
  const lunch = Math.min(window.end, 13 * 60) - Math.max(window.start, 12 * 60);
  return Math.max(0, worked - Math.max(0, lunch)) / 60;
}

/** Total hours credited for an approved OT request on a given schedule. */
export function overtimeRequestHours(
  schedule: OvertimeScheduleType,
  start: string | null | undefined,
  end: string | null | undefined,
): { offDayRegular: number; overtime: number } {
  return {
    offDayRegular: schedule === "OFF" ? offDayRegularHours(start, end) : 0,
    overtime: overtimeHours(schedule, start, end),
  };
}
