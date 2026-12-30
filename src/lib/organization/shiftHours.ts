/**
 * One calculation for paid shift hours and leave effects.
 *
 * Work segments are minutes from the start of the schedule day. Night shift
 * (N) runs into the next morning, so its second half is at 1440+ minutes.
 * Breaks are not part of any segment.
 */

const MINUTES_PER_DAY = 24 * 60;

export type Segment = { start: number; end: number };

export type ShiftSpec = {
  code: "D" | "N" | "1" | "4";
  paidHours: number;
  work: Segment[];
};

const DAY_WORK: Segment[] = [
  { start: 8 * 60, end: 12 * 60 },
  { start: 12 * 60 + 45, end: 17 * 60 },
  { start: 17 * 60 + 45, end: 20 * 60 },
];
const NIGHT_WORK: Segment[] = [
  { start: 20 * 60, end: MINUTES_PER_DAY },
  { start: MINUTES_PER_DAY + 45, end: MINUTES_PER_DAY + 5 * 60 },
  { start: MINUTES_PER_DAY + 5 * 60 + 45, end: MINUTES_PER_DAY + 8 * 60 },
];
const SHIFT_ONE_WORK: Segment[] = [
  { start: 8 * 60, end: 12 * 60 },
  { start: 13 * 60, end: 17 * 60 },
];
const SHIFT_FOUR_WORK: Segment[] = [{ start: 8 * 60, end: 12 * 60 }];
const SHIFT_FOUR_SATURDAY_WORK: Segment[] = [{ start: 8 * 60, end: 11 * 60 + 30 }];

function sumHours(segments: Segment[]): number {
  return segments.reduce((sum, segment) => sum + (segment.end - segment.start), 0) / 60;
}

export function isSaturday(date: string | null | undefined): boolean {
  if (!date) return false;
  const [year, month, day] = date.slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return false;
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay() === 6;
}

/** Shift definition for a schedule code. Shift 4 is 3.5h on Saturday. */
export function shiftSpec(code: string | null | undefined, date?: string | null): ShiftSpec | null {
  switch (code) {
    case "D":
      return { code, paidHours: sumHours(DAY_WORK), work: DAY_WORK };
    case "N":
      return { code, paidHours: sumHours(NIGHT_WORK), work: NIGHT_WORK };
    case "1":
      return { code, paidHours: sumHours(SHIFT_ONE_WORK), work: SHIFT_ONE_WORK };
    case "4": {
      const work = isSaturday(date) ? SHIFT_FOUR_SATURDAY_WORK : SHIFT_FOUR_WORK;
      return { code, paidHours: sumHours(work), work };
    }
    default:
      return null;
  }
}

function timeToMinutes(value: string): number | null {
  const [hours, minutes] = value.slice(0, 5).split(":").map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  return hours * 60 + minutes;
}

/** Map a clock time to schedule-day minutes. Night shift morning hours belong to the next day. */
function scheduleMinutes(value: string, code: ShiftSpec["code"]): number | null {
  const minutes = timeToMinutes(value);
  if (minutes == null) return null;
  return code === "N" && minutes < 12 * 60 ? minutes + MINUTES_PER_DAY : minutes;
}

function overlapWithWork(work: Segment[], start: number, end: number): number {
  return work.reduce(
    (sum, segment) => sum + Math.max(0, Math.min(end, segment.end) - Math.max(start, segment.start)),
    0,
  );
}

export type LeaveType = "AL" | "MC" | "UPL" | "A" | "ALPA" | "OT" | "NO_ATTENDANCE";

export type LeaveInput = {
  type: LeaveType | string;
  startTime?: string | null;
  endTime?: string | null;
};

export type LeaveEffect = {
  /** Hours counted for the day from this leave. */
  readHours: number;
  /** Paid shift hours taken by this leave. */
  takenHours: number;
  /** Annual leave balance deducted: 0.5 for partial days, 1 for full days. */
  annualLeaveCost: number;
};

const round2 = (value: number) => Math.round(value * 100) / 100;

/**
 * Effect of one approved leave on a schedule day.
 *
 * - Full-day AL and MC count as 8 hours read.
 * - Partial AL/MC leaves the remaining work hours as the read value.
 * - Annual leave costs 1 when it takes 8h or more, otherwise 0.5.
 * - UPL removes only the hours inside the shift's work segments.
 * - ALPA counts as 0.
 */
export function leaveEffect(
  code: string | null | undefined,
  date: string | null | undefined,
  leave: LeaveInput,
): LeaveEffect {
  const spec = shiftSpec(code, date);
  if (!spec) return { readHours: 0, takenHours: 0, annualLeaveCost: 0 };

  const paid = spec.paidHours;
  const hasTimes = Boolean(leave.startTime && leave.endTime);

  if (leave.type === "ALPA" || leave.type === "A") {
    return { readHours: 0, takenHours: paid, annualLeaveCost: 0 };
  }

  if (!hasTimes) {
    if (leave.type === "UPL") return { readHours: 0, takenHours: paid, annualLeaveCost: 0 };
    if (leave.type === "AL") {
      return { readHours: Math.min(paid, 8), takenHours: paid, annualLeaveCost: paid >= 8 ? 1 : 0.5 };
    }
    if (leave.type === "MC") return { readHours: Math.min(paid, 8), takenHours: paid, annualLeaveCost: 0 };
    return { readHours: paid, takenHours: 0, annualLeaveCost: 0 };
  }

  const startRaw = scheduleMinutes(leave.startTime as string, spec.code);
  let endRaw = scheduleMinutes(leave.endTime as string, spec.code);
  if (startRaw == null || endRaw == null) {
    return { readHours: paid, takenHours: 0, annualLeaveCost: 0 };
  }
  if (endRaw <= startRaw) endRaw += MINUTES_PER_DAY;

  const taken = Math.min(paid, overlapWithWork(spec.work, startRaw, endRaw) / 60);
  const remaining = round2(Math.max(0, paid - taken));

  if (leave.type === "UPL") {
    return { readHours: remaining, takenHours: round2(taken), annualLeaveCost: 0 };
  }

  if (leave.type === "AL") {
    const readHours = remaining > 0 ? remaining : Math.min(paid, 8);
    const cost = taken <= 0 ? 0 : round2(taken) >= 8 ? 1 : 0.5;
    return { readHours, takenHours: round2(taken), annualLeaveCost: cost };
  }

  if (leave.type === "MC") {
    const readHours = remaining > 0 ? remaining : Math.min(paid, 8);
    return { readHours, takenHours: round2(taken), annualLeaveCost: 0 };
  }

  return { readHours: remaining, takenHours: round2(taken), annualLeaveCost: 0 };
}

/**
 * Planned hours for a day from its shift and all approved leaves.
 * Full-day or partial AL/MC replace the shift value. UPL is subtracted.
 */
export function plannedHoursForDay(
  code: string | null | undefined,
  date: string | null | undefined,
  leaves: LeaveInput[],
): number {
  const spec = shiftSpec(code, date);
  if (!spec) return 0;

  let planned = spec.paidHours;
  let uplTaken = 0;
  for (const leave of leaves) {
    const effect = leaveEffect(code, date, leave);
    if (leave.type === "UPL") {
      uplTaken += effect.takenHours;
    } else {
      planned = effect.readHours;
    }
  }
  return round2(Math.max(0, planned - uplTaken));
}

/** Annual leave cost for a request on a schedule day. */
export function annualLeaveCostFor(
  code: string | null | undefined,
  date: string | null | undefined,
  startTime: string | null | undefined,
  endTime: string | null | undefined,
): number {
  return leaveEffect(code, date, { type: "AL", startTime, endTime }).annualLeaveCost;
}
