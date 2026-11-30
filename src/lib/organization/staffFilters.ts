import type { OrganizationEmployeeRow } from "./types";

function isTruthyFlag(value: boolean | number | string | null | undefined): boolean {
  return value === true || value === 1 || value === "1";
}

/** Flag defaults to true when the column is missing (pre-migration rows). */
function flagOrDefault(
  value: boolean | number | string | null | undefined,
  fallback = true,
): boolean {
  if (value === undefined || value === null) return fallback;
  return isTruthyFlag(value);
}

/** Same rules as Employee Directory (`isDirectoryEmployee` on employees page). */
export function isDirectoryStaffRow(row: OrganizationEmployeeRow): boolean {
  return (
    row.employee_no !== "SUPERADMIN" &&
    row.position_id != null &&
    row.employment_status === "Active" &&
    flagOrDefault(row.show_in_directory, true)
  );
}

export function isOrgChartStaffRow(row: OrganizationEmployeeRow): boolean {
  return (
    row.employee_no !== "SUPERADMIN" &&
    row.position_id != null &&
    row.employment_status === "Active" &&
    flagOrDefault(row.show_in_org_chart, true)
  );
}

export function isScheduleStaffRow(row: OrganizationEmployeeRow): boolean {
  return (
    row.employee_no !== "SUPERADMIN" &&
    row.employment_status === "Active" &&
    flagOrDefault(row.include_in_schedule, true)
  );
}

export function isAttendanceStaffRow(row: OrganizationEmployeeRow): boolean {
  return (
    row.employee_no !== "SUPERADMIN" &&
    row.employment_status === "Active" &&
    flagOrDefault(row.include_in_attendance, true)
  );
}
