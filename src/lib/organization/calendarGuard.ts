import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import {
  calendarChangeError,
  isCalendarDate,
  isFutureCalendarMonth,
  type CalendarCode,
} from "./calendarRules";

/** Returns an error response when any of the dates may not be changed. */
export async function guardCalendarChange(
  employeeNo: string,
  dates: unknown[],
  code: CalendarCode | null,
): Promise<NextResponse | null> {
  if (!dates.every(isCalendarDate)) {
    return NextResponse.json(
      { success: false, error: "Dates must be valid YYYY-MM-DD values." },
      { status: 400 },
    );
  }
  const valid = dates as string[];
  const now = new Date();
  const locked = valid.find((date) => !isFutureCalendarMonth(date, now));
  if (locked) {
    return NextResponse.json(
      { success: false, error: calendarChangeError(locked, code, { rotationOff: false, rotatesTo: null }, now) },
      { status: 409 },
    );
  }

  const placeholders = valid.map(() => "?").join(", ");
  const rows = await query<{ change_date: string; off_date: string | null; to_shift: "D/S" | "N/S" }[]>(
    `SELECT change_date, off_date, to_shift
     FROM shift_schedule_changes
     WHERE employee_no = ?
       AND (change_date IN (${placeholders}) OR off_date IN (${placeholders}))
     ORDER BY change_date ASC, id ASC`,
    [employeeNo, ...valid, ...valid],
  );
  const day = (value: string | null) => (value ? String(value).slice(0, 10) : null);

  for (const date of valid) {
    const error = calendarChangeError(
      date,
      code,
      {
        rotationOff: rows.some((row) => day(row.off_date) === date),
        rotatesTo: rows.findLast((row) => day(row.change_date) === date)?.to_shift ?? null,
      },
      now,
    );
    if (error) return NextResponse.json({ success: false, error }, { status: 409 });
  }

  // Saved OFF days stay locked until the month is cleared.
  if (code !== null) {
    const fixed = await query<{ off_date: string }[]>(
      `SELECT pod.off_date
       FROM personal_off_days pod
       INNER JOIN employee_organization eo ON eo.id = pod.employee_organization_id
       INNER JOIN users u ON u.id = eo.user_id
       WHERE u.employee_no = ? AND pod.is_fixed = 1 AND pod.off_date IN (${placeholders})
       LIMIT 1`,
      [employeeNo, ...valid],
    );
    if (fixed[0]) {
      return NextResponse.json(
        { success: false, error: `${day(fixed[0].off_date)} is a saved day off. Clear the month to change it.` },
        { status: 409 },
      );
    }
  }
  return null;
}

/** The calendar owner always comes from the session. */
export function resolveCalendarOwner(sessionEmployeeNo: string | null | undefined, requested: unknown): string | null {
  const owner = String(sessionEmployeeNo ?? "").trim();
  const target = String(requested ?? "").trim();
  if (!owner || (target && target !== owner)) return null;
  return owner;
}

export function ownCalendarOnlyResponse(): NextResponse {
  return NextResponse.json(
    { success: false, error: "You can only edit your own calendar." },
    { status: 403 },
  );
}
