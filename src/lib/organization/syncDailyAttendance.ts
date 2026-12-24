import { execute, query } from "@/lib/db";
import { attendanceSyncEvent, recordOrganization } from "@/lib/logs-center/organizationRemark";
import { suppressLogsCenter } from "@/lib/logs-center/record";

const LEAVE_REQUEST_TABLE = "attendance_leave_permissions_request";

type ScheduleType = "D" | "N" | "1" | "4" | "OFF";
type LeaveType = "AL" | "MC" | "UPL" | "A" | "ALPA" | "OT" | "NO_ATTENDANCE";
type AttendanceValue = "10.5" | "8" | "4" | "OFF";
type EmployeeRow = { employee_no: string };
type ScheduleRow = { employee_no: string; schedule_date: string; schedule_type: ScheduleType };
type LeaveRow = {
  id: number;
  employee_no: string;
  request_date: string;
  request_type: LeaveType;
  start_time: string | null;
  end_time: string | null;
};
type ExistingRow = { id: number; employee_no: string; attendance_date: string };

export type DailyAttendanceSyncSummary = {
  year: number;
  month: number;
  employees: number;
  inserted: number;
  updated: number;
  skippedFuture: number;
  processed: number;
};

const pad = (value: number) => String(value).padStart(2, "0");
const dateKey = (year: number, month: number, day: number) => `${year}-${pad(month)}-${pad(day)}`;

function shiftResult(schedule: ScheduleType | null): { value: AttendanceValue; hours: number } {
  if (schedule === "D" || schedule === "N") return { value: "10.5", hours: 10.5 };
  if (schedule === "1") return { value: "8", hours: 8 };
  if (schedule === "4") return { value: "4", hours: 4 };
  return { value: "OFF", hours: 0 };
}

function leaveDurationHours(start: string | null, end: string | null): number {
  if (!start || !end) return 0;
  const minutes = (value: string) => {
    const [hours, mins] = value.slice(0, 5).split(":").map(Number);
    return hours * 60 + mins;
  };
  const startMinutes = minutes(start);
  let endMinutes = minutes(end);
  if (!Number.isFinite(startMinutes) || !Number.isFinite(endMinutes)) return 0;
  if (endMinutes < startMinutes) endMinutes += 24 * 60;
  const duration = endMinutes - startMinutes;
  const lunchOverlap = Math.max(
    0,
    Math.min(endMinutes, 13 * 60) - Math.max(startMinutes, 12 * 60),
  );
  return Math.max(0, duration - lunchOverlap) / 60;
}

function uplDurationHours(start: string | null, end: string | null): number {
  if (!start || !end) return 0;
  const toMinutes = (value: string) => {
    const [hours, mins] = value.slice(0, 5).split(":").map(Number);
    return hours * 60 + mins;
  };
  const startMinutes = toMinutes(start);
  let endMinutes = toMinutes(end);
  if (!Number.isFinite(startMinutes) || !Number.isFinite(endMinutes)) return 0;
  if (endMinutes < startMinutes) endMinutes += 24 * 60;

  const normalMinutes = Math.max(
    0,
    Math.min(endMinutes, 17 * 60) - Math.max(startMinutes, 8 * 60) -
      Math.max(0, Math.min(endMinutes, 13 * 60) - Math.max(startMinutes, 12 * 60)),
  );
  const overtimeMinutes = Math.max(0, endMinutes - Math.max(startMinutes, 17 * 60 + 45));
  return normalMinutes / 60 + Math.ceil(overtimeMinutes / 30) / 2;
}

export async function syncDailyAttendance(
  year: number,
  month: number,
  now = new Date(),
): Promise<DailyAttendanceSyncSummary> {
  if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new Error("year must be a valid year.");
  if (!Number.isInteger(month) || month < 1 || month > 12) throw new Error("month must be between 1 and 12.");

  const monthStart = `${year}-${pad(month)}-01`;
  const cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const monthDays = new Date(year, month, 0).getDate();
  const [employees, schedules, leaves, existing] = await Promise.all([
    query<EmployeeRow[]>(
      `SELECT u.employee_no
       FROM users u
       INNER JOIN employee_organization eo ON eo.user_id = u.id
       WHERE u.employee_no IS NOT NULL AND u.employee_no <> '' AND u.employee_no <> 'SUPERADMIN'
         AND eo.employment_status = 'Active'
         AND COALESCE(eo.include_in_attendance, 1) = 1
       ORDER BY u.employee_no`,
    ),
    query<ScheduleRow[]>(
      `SELECT employee_no, schedule_date, schedule_type FROM shift_schedules
       WHERE schedule_date >= ? AND schedule_date < DATE_ADD(?, INTERVAL 1 MONTH)
       ORDER BY employee_no, schedule_date, id`,
      [monthStart, monthStart],
    ),
    query<LeaveRow[]>(
      `SELECT id, employee_no, request_date, request_type, start_time, end_time FROM ${LEAVE_REQUEST_TABLE}
       WHERE request_date >= ? AND request_date < DATE_ADD(?, INTERVAL 1 MONTH)
         AND status = 'Approved'
         AND request_type IN ('AL', 'MC', 'UPL', 'A', 'ALPA', 'OT', 'NO_ATTENDANCE')
       ORDER BY employee_no, request_date, id ASC`,
      [monthStart, monthStart],
    ),
    query<ExistingRow[]>(
      `SELECT id, employee_no, attendance_date FROM attendance_daily
       WHERE attendance_date >= ? AND attendance_date < DATE_ADD(?, INTERVAL 1 MONTH)`,
      [monthStart, monthStart],
    ),
  ]);

  const scheduleMap = new Map<string, ScheduleType>();
  for (const row of schedules) scheduleMap.set(`${row.employee_no}|${String(row.schedule_date).slice(0, 10)}`, row.schedule_type);
  const leaveMap = new Map<string, LeaveRow[]>();
  for (const row of leaves) {
    if (row.request_type !== "OT" && row.request_type !== "NO_ATTENDANCE") {
      const key = `${row.employee_no}|${String(row.request_date).slice(0, 10)}`;
      leaveMap.set(key, [...(leaveMap.get(key) ?? []), row]);
    }
  }
  const existingMap = new Map<string, number>();
  for (const row of existing) existingMap.set(`${row.employee_no}|${String(row.attendance_date).slice(0, 10)}`, row.id);

  const values: Array<[string, string, AttendanceValue, number, "SHIFT" | "LEAVE", number | null]> = [];
  let skippedFuture = 0;
  let inserted = 0;
  let updated = 0;
  for (const employee of employees) {
    for (let day = 1; day <= monthDays; day++) {
      if (new Date(year, month - 1, day) > cutoff) {
        skippedFuture++;
        continue;
      }
      const attendanceDate = dateKey(year, month, day);
      const key = `${employee.employee_no}|${attendanceDate}`;
      const dayLeaves = leaveMap.get(key) ?? [];
      const leaveRequestId = dayLeaves[0]?.id ?? null;
      const shift = shiftResult(scheduleMap.get(key) ?? null);
      const leaveHours = dayLeaves.reduce(
        (sum, row) => sum + (row.request_type === "UPL"
          ? uplDurationHours(row.start_time, row.end_time)
          : leaveDurationHours(row.start_time, row.end_time)),
        0,
      );
      const plannedHours = Math.max(0, shift.hours - leaveHours);
      const attendanceValue: AttendanceValue = plannedHours > 0 ? shift.value : "OFF";
      if (existingMap.has(key)) updated++;
      else inserted++;
      values.push([
        employee.employee_no,
        attendanceDate,
        attendanceValue,
        plannedHours,
        leaveRequestId == null ? "SHIFT" : "LEAVE",
        leaveRequestId,
      ]);
    }
  }

  await suppressLogsCenter(async () => {
    for (let index = 0; index < values.length; index += 500) {
      const chunk = values.slice(index, index + 500);
      if (!chunk.length) continue;
      await execute(
        `INSERT INTO attendance_daily
          (employee_no, attendance_date, attendance_value, planned_hours, source, leave_request_id)
         VALUES ${chunk.map(() => "(?, ?, ?, ?, ?, ?)").join(", ")}
         ON DUPLICATE KEY UPDATE
          attendance_value = VALUES(attendance_value), planned_hours = VALUES(planned_hours),
          source = VALUES(source), leave_request_id = VALUES(leave_request_id),
          updated_at = CURRENT_TIMESTAMP`,
        chunk.flat(),
      );
    }
  });

  await recordOrganization(attendanceSyncEvent(year, month, inserted, updated));
  return { year, month, employees: employees.length, inserted, updated, skippedFuture, processed: values.length };
}
